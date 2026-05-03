'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/lib/auth';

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

function InviteContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token');
  
  const { user, isLoading } = useAuth();
  
  const [validating, setValidating] = useState(true);
  const [inviteData, setInviteData] = useState<InvitationDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!token) {
      setError("No invitation token provided.");
      setValidating(false);
      return;
    }

    async function checkToken() {
      try {
        const { validateInvitation } = await import('@/lib/api');
        const data = await validateInvitation(token!);
        setInviteData(data);
      } catch (error) {
        setError(getErrorMessage(error) || "Invalid or expired invitation.");
      } finally {
        setValidating(false);
      }
    }

    checkToken();
  }, [token]);

  const handleAccept = async () => {
    if (!token) return;
    setAccepting(true);
    try {
      const { acceptInvitation } = await import('@/lib/api');
      const res = await acceptInvitation(token, user?.token || '');
      
      // On success, redirect to the organization dashboard
      router.push(`/organizations/${res.organization_id}`);
    } catch (error) {
      setError(getErrorMessage(error) || "Failed to accept the invitation.");
      setAccepting(false);
    }
  };

  const handleLoginSignup = (mode: 'login' | 'signup') => {
    // Store token before redirecting
    if (token) {
        if (typeof window !== 'undefined') {
            localStorage.setItem('inviteToken', token);
        }
    }
    router.push(`/invite/auth?token=${encodeURIComponent(token || '')}&mode=${mode}`);
  };

  if (validating || isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-gray-500">Validating your invitation...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] p-4">
        <Card className="w-full max-w-md p-6 text-center shadow-lg">
            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
            </div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-2">Invalid Invitation</h2>
            <p className="text-gray-500 dark:text-gray-400 mb-6">{error}</p>
            <Button className="w-full" onClick={() => router.push('/')}>
                Return Home
            </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-[60vh] p-4">
      <Card className="w-full max-w-md p-8 text-center shadow-xl border-border">
          <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 19v-8.93a2 2 0 01.89-1.664l7-4.666a2 2 0 012.22 0l7 4.666A2 2 0 0121 10.07V19M3 19a2 2 0 002 2h14a2 2 0 002-2M3 19l6.75-4.5M21 19l-6.75-4.5M3 10l6.75 4.5M21 10l-6.75 4.5m0 0l-1.14.76a2 2 0 01-2.22 0l-1.14-.76" />
              </svg>
          </div>
          <h2 className="text-2xl font-bold text-foreground mb-2">You&apos;re Invited!</h2>
          <p className="text-muted-foreground mb-6">
            You&apos;ve been invited to join <strong>{inviteData?.organization_name}</strong> as a <strong>{inviteData?.role}</strong>.
          </p>

          {user ? (
            <div className="space-y-4">
              <div className="p-4 bg-muted/50 rounded-lg border border-border">
                <p className="text-sm font-medium">Logged in as {user.email}</p>
                {user.email !== inviteData?.email && (
                    <p className="text-xs text-red-500 mt-1">Warning: This invite was sent to {inviteData?.email}. Ensure you accept with the right account.</p>
                )}
              </div>
              <Button 
                className="w-full bg-blue-600 hover:bg-blue-700 text-white" 
                size="lg"
                onClick={handleAccept}
                disabled={accepting}
              >
                {accepting ? 'Accepting...' : 'Accept Invitation'}
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
               <Button 
                className="w-full bg-blue-600 hover:bg-blue-700 text-white" 
                size="lg"
                onClick={() => handleLoginSignup('signup')}
              >
                Sign Up to Accept
              </Button>
              <Button 
                variant="outline"
                className="w-full" 
                onClick={() => handleLoginSignup('login')}
              >
                Log In
              </Button>
            </div>
          )}
      </Card>
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense fallback={
        <div className="flex flex-col items-center justify-center min-h-[60vh]">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        </div>
    }>
      <InviteContent />
    </Suspense>
  );
}
