'use client';

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

interface CallbackUserMetadata {
  name?: string;
  full_name?: string;
  avatar_url?: string;
  picture?: string;
  role?: string;
}

interface CallbackUser {
  id: string;
  email: string;
  user_metadata?: CallbackUserMetadata;
}

interface CallbackProfile {
  role?: string;
  avatar_url?: string;
  organization_id?: string[] | string;
}

interface CallbackPayload {
  user?: CallbackUser;
  profile?: CallbackProfile;
  session?: {
    access_token?: string;
    refresh_token?: string;
  };
  access_token?: string;
}

function InviteAuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSession } = useAuth();
  const [status, setStatus] = useState('Finishing secure sign-in...');

  useEffect(() => {
    const token = searchParams.get('token');

    if (token) {
      localStorage.setItem('inviteToken', token);
    }

    async function handleCallback() {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const hash = window.location.hash;
      const hashParams = new URLSearchParams(hash.substring(1));
      const hashAccessToken = hashParams.get('access_token');

      const completeSession = async (payload: CallbackPayload, accessTokenOverride?: string) => {
        const userData = payload.user;
        const profileData = payload.profile;
        const accessToken = accessTokenOverride || payload.session?.access_token || payload.access_token;
        const refreshToken = payload.session?.refresh_token || hashParams.get('refresh_token') || undefined;

        if (!userData || !accessToken) {
          throw new Error('Missing authentication session');
        }

        const sessionResult = await setSession({
          id: userData.id,
          email: userData.email,
          name: userData.user_metadata?.name || userData.user_metadata?.full_name || userData.email,
          role: profileData?.role || userData.user_metadata?.role || 'candidate',
          avatar_url: profileData?.avatar_url || userData.user_metadata?.avatar_url || userData.user_metadata?.picture,
          organization_id: Array.isArray(profileData?.organization_id) ? profileData?.organization_id : (profileData?.organization_id ? [profileData.organization_id] : undefined),
          token: accessToken,
          refresh_token: refreshToken,
        });

        if (sessionResult.invite.accepted && sessionResult.invite.organizationId) {
          router.push(`/organizations/${sessionResult.invite.organizationId}/team`);
          return;
        }

        const currentInviteToken = localStorage.getItem('inviteToken') || token;
        const inviteError = sessionResult.invite.error || localStorage.getItem('inviteAuthError');

        if (currentInviteToken && inviteError) {
          router.push(`/invite/auth?token=${encodeURIComponent(currentInviteToken)}&mode=login&error=${encodeURIComponent(inviteError)}`);
          return;
        }

        if (currentInviteToken) {
          router.push(`/invite?token=${encodeURIComponent(currentInviteToken)}`);
          return;
        }

        router.push('/');
      };

      try {
        if (code) {
          const response = await fetch(`${API_URL}/api/auth/exchange`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code }),
          });

          if (!response.ok) {
            throw new Error(await response.text());
          }

          const payload: CallbackPayload = await response.json();
          await completeSession(payload);
          return;
        }

        if (hashAccessToken) {
          const response = await fetch(`${API_URL}/api/auth/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ access_token: hashAccessToken }),
          });

          if (!response.ok) {
            throw new Error(await response.text());
          }

          const payload: CallbackPayload = await response.json();
          await completeSession(payload, hashAccessToken.trim());
          return;
        }

        throw new Error('No auth session returned by provider');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Authentication failed';
        setStatus('We could not complete invited-member sign-in. Redirecting back to the invitation page...');
        if (token) {
          localStorage.setItem('inviteAuthError', message);
          router.push(`/invite/auth?token=${encodeURIComponent(token)}&mode=login&error=${encodeURIComponent(message)}`);
          return;
        }
        router.push(`/login?error=${encodeURIComponent('auth_failed')}`);
      }
    }

    handleCallback();
  }, [router, searchParams, setSession]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,_#eff6ff_0%,_#ffffff_100%)] px-4">
      <div className="w-full max-w-md rounded-[28px] border border-slate-200 bg-white p-8 text-center shadow-xl">
        <div className="mx-auto mb-5 h-10 w-10 animate-spin rounded-full border-4 border-slate-300 border-t-slate-900" />
        <h1 className="text-2xl font-semibold text-slate-900">Processing secure access</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">{status}</p>
      </div>
    </div>
  );
}

export default function InviteAuthCallbackPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,_#eff6ff_0%,_#ffffff_100%)] px-4">
        <div className="w-full max-w-md rounded-[28px] border border-slate-200 bg-white p-8 text-center shadow-xl">
          <div className="mx-auto mb-5 h-10 w-10 animate-spin rounded-full border-4 border-slate-300 border-t-slate-900" />
          <h1 className="text-2xl font-semibold text-slate-900">Processing secure access</h1>
        </div>
      </div>
    }>
      <InviteAuthCallbackContent />
    </Suspense>
  );
}