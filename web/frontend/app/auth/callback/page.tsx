'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';

export default function AuthCallbackPage() {
  const router = useRouter();
  const { setSession } = useAuth();
  const [debugLog, setDebugLog] = useState<string[]>([]);
  
  const addLog = (msg: string) => setDebugLog(prev => [...prev, msg]);

  useEffect(() => {
    // Parser for the hash fragment or query params
    const handleCallback = async () => {
        // Check for PKCE code in query params
        const params = new URLSearchParams(window.location.search);
        const code = params.get('code');
        const roleFromUrl = params.get('intended_role');

        // Check for Implicit flow hash
        const hash = window.location.hash;
        const hashParams = new URLSearchParams(hash.substring(1)); // remove #
        const rawAccessToken = hashParams.get('access_token');
        const accessToken = rawAccessToken ? rawAccessToken.trim() : null;
        
        // Intended role is provided by backend-generated OAuth signup URLs only.
        const intendedRole = roleFromUrl;
        
        addLog(`Hash present: ${!!hash}`);
        addLog(`Access Token found: ${!!accessToken}`);
        
        if(accessToken) {
             addLog(`Token length: ${accessToken.length}`);
             if (accessToken.length > 20) {
                 addLog(`Token preview: ${accessToken.substring(0, 10)}...${accessToken.substring(accessToken.length - 10)}`);
             }
             addLog(`Segment count: ${accessToken.split('.').length}`);
        }

        if (code) {
             try {
                // Call backend to exchange code
                const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/auth/exchange`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code }),
                });

                if (response.ok) {
                    const data = await response.json();
                     // Supabase returns session with user
                    const userData = data.user;
                    const profileData = data.profile; // Now available from backend

                     if (userData) {
                        let finalRole = profileData?.role || userData.user_metadata?.role;
                        const token = data.session?.access_token || data.access_token;
                        
                        // Check for intended role
                          if (intendedRole && intendedRole !== finalRole) {
                              // Always update if they don't match, or if it's the default 'candidate'
                              try {
                                  await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/auth/profile`, {
                                      method: 'PUT',
                                      headers: { 
                                          'Content-Type': 'application/json',
                                          'Authorization': `Bearer ${token}`
                                      },
                                      body: JSON.stringify({ 
                                          role: intendedRole,
                                          name: userData.user_metadata?.name || userData.user_metadata?.full_name || userData.email,
                                          avatar_url: userData.user_metadata?.avatar_url || userData.user_metadata?.picture
                                      }),
                                  });
                                  finalRole = intendedRole;
                                  console.log("DEBUG: Applied intended role:", intendedRole);
                              } catch (e) {
                                  console.error("Failed to apply intended role", e);
                              }
                          }

                        const appUser = {
                            id: userData.id,
                            email: userData.email,
                            name: userData.user_metadata?.name || userData.email,
                            role: finalRole || 'candidate',
                            avatar_url: profileData?.avatar_url || userData.user_metadata?.avatar_url,
                            organization_id: profileData?.organization_id,
                            token: token,
                            refresh_token: data.session?.refresh_token,
                        };
                        console.log("DEBUG: Exchange successful, setting session with org:", appUser.organization_id);

                                await setSession(appUser);
                        router.push('/');
                        return;
                     }
                }
                const errText = await response.text();
                console.error('Failed to exchange code', errText);
                addLog(`Exchange failed: ${errText}`);
                setTimeout(() => router.push('/login?error=auth_failed'), 5000);
             } catch (error) {
                 console.error('Error exchanging code:', error);
                 addLog(`Exception: ${String(error)}`);
                 setTimeout(() => router.push('/login?error=auth_failed'), 5000);
             }
             return;
        }

        if (accessToken) {
            console.log('AccessToken found in hash, syncing with backend...');
            try {
                // Call backend to sync user
                const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/auth/sync`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ access_token: accessToken }),
                });

                console.log('Sync response status:', response.status);

                if (response.ok) {
                    const data = await response.json();
                    console.log('Sync successful, user data:', data);
                    const userData = data.user;
                    const profileData = data.profile; // Now available from backend

                    let finalRole = profileData?.role || userData.user_metadata?.role;

                    // Check for intended role
                    if (intendedRole && intendedRole !== finalRole) {
                        try {
                            await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/api/auth/profile`, {
                                method: 'PUT',
                                headers: { 
                                    'Content-Type': 'application/json',
                                    'Authorization': `Bearer ${accessToken}`
                                },
                                body: JSON.stringify({ 
                                    role: intendedRole,
                                    name: userData.user_metadata?.name || userData.user_metadata?.full_name || userData.email,
                                    avatar_url: userData.user_metadata?.avatar_url || userData.user_metadata?.picture
                                }),
                            });
                            finalRole = intendedRole;
                            console.log("DEBUG: Applied intended role (sync):", intendedRole);
                        } catch (e) {
                            console.error("Failed to apply intended role", e);
                        }
                    }

                    const appUser = {
                        id: userData.id,
                        email: userData.email,
                        name: userData.user_metadata?.name || userData.email,
                        role: finalRole || 'candidate',
                        avatar_url: profileData?.avatar_url || userData.user_metadata?.avatar_url,
                        organization_id: profileData?.organization_id,
                        token: accessToken,
                        refresh_token: hashParams.get('refresh_token') || undefined,
                    };
                    await setSession(appUser);
                    console.log('User session set, redirecting to /');
                    router.push('/');
                    router.refresh(); // Ensure the layout updates with the new user state
                } else {
                    const errText = await response.text();
                    console.error('Failed to sync user', errText);
                    addLog(`Sync failed: ${errText}`);
                    // Delay redirect so user can see logs
                    setTimeout(() => router.push('/login?error=auth_failed'), 5000);
                }
            } catch (error) {
                console.error('Error processing callback:', error);
                addLog(`Exception: ${String(error)}`);
                setTimeout(() => router.push('/login?error=auth_failed'), 5000);
            }
        } else {
            console.log('No access token found in hash');
            addLog('No access token found in hash');
             setTimeout(() => router.push('/login?error=no_token'), 3000);
        }
    };

    handleCallback();
    }, [router, setSession]);

  return (
    <div className="flex min-h-screen items-center justify-center">
        <div className="w-full max-w-md p-8 space-y-4 bg-background shadow rounded-lg">
            <div className="text-center">
                <h2 className="text-2xl font-bold">Processing Login...</h2>
                <p className="text-muted-foreground">Please wait while we verify your session.</p>
            </div>
            <div className="space-y-4">
                 <div className="flex justify-center">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                 </div>
                 {/* DEBUG INFO - To be removed later */}
                 <div className="text-xs text-left bg-gray-100 p-2 rounded overflow-auto max-h-60 font-mono">
                    <p className="font-bold border-b mb-1">Debug Info:</p>
                    {debugLog.map((log, i) => (
                        <p key={i}>{log}</p>
                    ))}
                 </div>
            </div>
        </div>
    </div>
  );
}
