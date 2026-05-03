'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/lib/auth';

type AuthMode = 'login' | 'signup';

interface InvitationDetails {
  organization_name: string;
  organization_id: string;
  email: string;
  role: string;
  status: string;
}

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Unexpected error';
};

function GoogleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

function InviteAuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const modeParam = searchParams.get('mode');
  const mode = modeParam === 'signup' ? 'signup' : 'login';
  const [inviteData, setInviteData] = useState<InvitationDetails | null>(null);
  const [validating, setValidating] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const { user, login, signupCandidate, loginWithProvider, logout, isLoading } = useAuth();

  const inviteError = useMemo(() => {
    return searchParams.get('error') || (typeof window !== 'undefined' ? localStorage.getItem('inviteAuthError') : null);
  }, [searchParams]);

  useEffect(() => {
    if (!token) {
      setError('No invitation token provided.');
      setValidating(false);
      return;
    }

    const inviteToken = token;

    let isMounted = true;

    async function loadInvitation() {
      try {
        const { validateInvitation } = await import('@/lib/api');
        const data = await validateInvitation(inviteToken);
        if (!isMounted) {
          return;
        }
        setInviteData(data);
        setFullName((currentValue) => currentValue || data.email?.split('@')[0] || '');
        localStorage.setItem('inviteToken', inviteToken);
      } catch (inviteValidationError) {
        if (!isMounted) {
          return;
        }
        setError(getErrorMessage(inviteValidationError) || 'Invalid or expired invitation.');
      } finally {
        if (isMounted) {
          setValidating(false);
        }
      }
    }

    loadInvitation();

    return () => {
      isMounted = false;
    };
  }, [token]);

  const switchMode = (nextMode: AuthMode) => {
    if (!token) {
      return;
    }
    router.replace(`/invite/auth?token=${encodeURIComponent(token)}&mode=${nextMode}`);
  };

  const handlePasswordSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!inviteData?.email) {
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      if (mode === 'signup') {
        await signupCandidate(inviteData.email, password, fullName, { honorInviteRedirect: true });
      } else {
        await login(inviteData.email, password, { honorInviteRedirect: true });
      }
    } catch (authError) {
      setError(getErrorMessage(authError) || 'Unable to continue with this invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (!token) {
      return;
    }

    setGoogleLoading(true);
    setError(null);

    try {
      localStorage.setItem('inviteToken', token);
      localStorage.removeItem('inviteAuthError');
      await loginWithProvider('google', {
        redirectPath: `/invite/auth/callback?token=${encodeURIComponent(token)}`,
      });
    } catch (providerError) {
      setGoogleLoading(false);
      setError(getErrorMessage(providerError) || 'Unable to start Google sign-in.');
    }
  };

  if (validating || isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.18),_transparent_40%),linear-gradient(180deg,_#f8fafc_0%,_#eef2ff_100%)] px-4 py-10">
        <div className="flex flex-col items-center gap-4 text-slate-600">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-300 border-t-slate-900" />
          <p>Loading your invitation access...</p>
        </div>
      </div>
    );
  }

  if (error || !inviteData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,_#fff7ed_0%,_#fff_100%)] px-4 py-10">
        <Card className="w-full max-w-lg border-red-200 bg-white/90 shadow-xl">
          <div className="space-y-4">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-red-600">Invitation Error</p>
            <h1 className="text-3xl font-semibold text-slate-900">This invite cannot be used.</h1>
            <p className="text-sm leading-6 text-slate-600">{error || 'The invitation is missing required details.'}</p>
            <div className="flex gap-3 pt-2">
              <Button onClick={() => router.push('/')}>Return Home</Button>
              <Button variant="outline" onClick={() => router.push(token ? `/invite?token=${encodeURIComponent(token)}` : '/invite')}>
                Review Invite
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const signedInAsInvitee = user?.email === inviteData.email;
  const signedInMismatch = Boolean(user && !signedInAsInvitee);

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(15,23,42,0.08),_transparent_28%),radial-gradient(circle_at_bottom_right,_rgba(14,165,233,0.16),_transparent_25%),linear-gradient(180deg,_#f8fafc_0%,_#eff6ff_48%,_#ffffff_100%)] px-4 py-10 text-slate-900">
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-6xl gap-8 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="rounded-[28px] border border-white/60 bg-slate-950 px-8 py-10 text-white shadow-[0_30px_80px_rgba(15,23,42,0.18)] sm:px-10 lg:px-12">
          <p className="text-sm font-semibold uppercase tracking-[0.35em] text-sky-300">Invited Member Access</p>
          <h1 className="mt-6 max-w-xl text-4xl font-semibold leading-tight sm:text-5xl">Join {inviteData.organization_name} </h1>
          {/* <p className="mt-5 max-w-xl text-base leading-7 text-slate-300">
            This secure access page preserves the organization and role assigned in your invitation while you continue with password or Google sign-in.
          </p> */}

          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Organization</p>
              <p className="mt-2 text-xl font-semibold">{inviteData.organization_name}</p>
              <p className="mt-1 text-sm text-slate-300">Organization ID: {inviteData.organization_id}</p>
            </div>
            <div className="rounded-2xl border border-sky-400/20 bg-sky-400/10 p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-sky-200">Invited Role</p>
              <p className="mt-2 text-xl font-semibold text-white">{inviteData.role}</p>
              <p className="mt-1 text-sm text-sky-100">Reserved for {inviteData.email}</p>
            </div>
          </div>

          <div className="mt-10 rounded-2xl border border-white/10 bg-white/5 p-5 text-sm leading-6 text-slate-300">
            Use the invited email exactly as shown. If you continue with Google, select the same Google account as the invitation email or the invitation will remain pending.
          </div>
        </section>

        <section className="flex items-center">
          <Card className="w-full rounded-[28px] border-white/70 bg-white/90 p-0 shadow-[0_24px_60px_rgba(148,163,184,0.28)] backdrop-blur">
            <div className="border-b border-slate-200 px-7 py-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold uppercase tracking-[0.22em] text-sky-700">Secure Entry</p>
                  <h2 className="mt-2 text-2xl font-semibold text-slate-900">{mode === 'signup' ? 'Create your invited account' : 'Sign in with your invited account'}</h2>
                </div>
                <Link href={token ? `/invite?token=${encodeURIComponent(token)}` : '/invite'} className="text-sm font-medium text-sky-700 hover:text-sky-900">
                  Back to invite
                </Link>
              </div>
            </div>

            <div className="space-y-6 px-7 py-7">
              {(inviteError || error) && (
                <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700">
                  {inviteError || error}
                </div>
              )}

              {signedInAsInvitee && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm text-emerald-800">
                  Signed in as {user?.email}. Continue to review or accept the invitation.
                  <div className="mt-3">
                    <Button onClick={() => router.push(`/invite?token=${encodeURIComponent(token || '')}`)}>
                      Continue to Invitation
                    </Button>
                  </div>
                </div>
              )}

              {signedInMismatch && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900">
                  You are signed in as {user?.email}, but this invitation is reserved for {inviteData.email}.
                  <div className="mt-3 flex gap-3">
                    <Button variant="outline" onClick={logout}>Sign out and switch account</Button>
                    <Button onClick={() => router.push(`/invite?token=${encodeURIComponent(token || '')}`)}>View invite</Button>
                  </div>
                </div>
              )}

              {!user && (
                <>
                  <div className="inline-flex rounded-full border border-slate-200 bg-slate-100 p-1">
                    <button
                      type="button"
                      className={`rounded-full px-4 py-2 text-sm font-medium transition ${mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                      onClick={() => switchMode('login')}
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      className={`rounded-full px-4 py-2 text-sm font-medium transition ${mode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                      onClick={() => switchMode('signup')}
                    >
                      Create account
                    </button>
                  </div>

                  <form onSubmit={handlePasswordSubmit} className="space-y-4">
                    {mode === 'signup' && (
                      <Input
                        label="Full Name"
                        value={fullName}
                        onChange={(event) => setFullName(event.target.value)}
                        placeholder="Jane Doe"
                        required
                      />
                    )}

                    <Input
                      label="Invitation Email"
                      type="email"
                      value={inviteData.email}
                      readOnly
                      disabled
                      className="bg-slate-100 text-slate-500"
                    />

                    <Input
                      label="Password"
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={mode === 'signup' ? 'Create a strong password' : 'Enter your password'}
                      minLength={8}
                      required
                    />

                    <Button type="submit" fullWidth isLoading={submitting} size="lg">
                      {mode === 'signup' ? 'Create Account and Join Team' : 'Sign In and Join Team'}
                    </Button>
                  </form>

                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <div className="w-full border-t border-slate-200" />
                    </div>
                    <div className="relative flex justify-center text-xs font-medium uppercase tracking-[0.25em] text-slate-400">
                      <span className="bg-white px-3">or</span>
                    </div>
                  </div>

                  <Button type="button" variant="outline" fullWidth size="lg" isLoading={googleLoading} onClick={handleGoogleLogin}>
                    <GoogleIcon />
                    Continue with Google
                  </Button>
                </>
              )}
            </div>
          </Card>
        </section>
      </div>
    </div>
  );
}

export default function InviteAuthPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <InviteAuthContent />
    </Suspense>
  );
}