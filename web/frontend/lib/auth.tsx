'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  avatar_url?: string;
  organization_id?: string[];
  cal_key?: string;
  cal_username?: string;
  token?: string;
  refresh_token?: string;
}

interface AuthMetadata {
  name?: string;
  full_name?: string;
  avatar_url?: string;
  picture?: string;
  role?: string;
}

interface AuthApiUser {
  id: string;
  email: string;
  user_metadata?: AuthMetadata;
}

interface AuthApiProfile {
  organization_id?: string[] | string;
  role?: string;
  avatar_url?: string;
}

interface AuthApiSession {
  access_token?: string;
  refresh_token?: string;
}

interface AuthApiResponse {
  user?: AuthApiUser;
  profile?: AuthApiProfile;
  session?: AuthApiSession;
  access_token?: string;
}

interface InviteConsumptionResult {
  attempted: boolean;
  accepted: boolean;
  organizationId?: string;
  newRole?: string;
  error?: string;
}

interface SessionResult {
  user: User;
  invite: InviteConsumptionResult;
}

interface AuthActionOptions {
  redirectTo?: string;
  honorInviteRedirect?: boolean;
}

interface ProviderAuthOptions {
  redirectPath?: string;
}

interface AuthContextType {
  user: User | null;
  activeOrgId: string | null;
  setActiveOrgId: (id: string | null) => void;
  login: (email: string, password: string, options?: AuthActionOptions) => Promise<SessionResult>;
  signupCandidate: (email: string, password: string, name: string, options?: AuthActionOptions) => Promise<SessionResult>;
  signupOrganization: (email: string, password: string, name: string) => Promise<SessionResult>;
  loginWithProvider: (provider: 'google' | 'linkedin', options?: ProviderAuthOptions) => Promise<void>;
  signupWithProvider: (provider: 'google' | 'linkedin', userType: 'candidate' | 'organization') => Promise<void>;
  logout: () => void;
  setSession: (user: User) => Promise<SessionResult>;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    // Check for stored session
    const storedUser = localStorage.getItem('user');
    if (storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser);
        setUser(parsedUser);
        
        const storedActiveOrgId = localStorage.getItem('activeOrgId');
        if (storedActiveOrgId && parsedUser.organization_id?.includes(storedActiveOrgId)) {
            setActiveOrgId(storedActiveOrgId);
        } else if (parsedUser.organization_id && parsedUser.organization_id.length > 0) {
            setActiveOrgId(parsedUser.organization_id[0]);
        }
      } catch (e) {
        console.error("Failed to parse stored user", e);
        localStorage.removeItem('user');
      }
    }
    setIsLoading(false);

    // Listen for session expiry from API calls
    const handleSessionExpiry = async () => {
       console.log('Session expired event received. Attempting token refresh...');
       const storedUser = localStorage.getItem('user');
       if (storedUser) {
         try {
           const parsed = JSON.parse(storedUser);
           if (parsed.refresh_token) {
             const res = await fetch(`${API_URL}/api/auth/refresh`, {
               method: 'POST',
               headers: { 'Content-Type': 'application/json' },
               body: JSON.stringify({ refresh_token: parsed.refresh_token }),
             });
             if (res.ok) {
               const data = await res.json();
               const newToken = data.session?.access_token;
               const newRefreshToken = data.session?.refresh_token;
               if (newToken) {
                 const updatedUser = { ...parsed, token: newToken, refresh_token: newRefreshToken || parsed.refresh_token };
                 setUser(updatedUser);
                 localStorage.setItem('user', JSON.stringify(updatedUser));
                 console.log('Token silently refreshed.');
                 return; // Don't log out — token refreshed successfully
               }
             }
           }
         } catch (e) {
           console.error('Token refresh failed:', e);
         }
       }
       // Refresh failed or no refresh token — log out
       console.log('Could not refresh token. Logging out.');
       setUser(null);
       setActiveOrgId(null);
       localStorage.removeItem('user');
       localStorage.removeItem('activeOrgId');
       router.push('/login');
    };

    window.addEventListener('session-expired', handleSessionExpiry);

    const handleTokenRefreshed = (e: Event) => {
      const updatedUser = (e as CustomEvent).detail;
      if (updatedUser) {
        setUser(updatedUser);
      }
    };
    window.addEventListener('token-refreshed', handleTokenRefreshed);

    return () => {
       window.removeEventListener('session-expired', handleSessionExpiry);
       window.removeEventListener('token-refreshed', handleTokenRefreshed);
    };
  }, [router]);

  const normalizeOrganizationIds = (organizationId?: string[] | string | null) => {
    if (!organizationId) {
      return [];
    }

    if (Array.isArray(organizationId)) {
      return organizationId.filter(Boolean);
    }

    return [organizationId];
  };

  const persistUserSession = (nextUser: User, preferredOrgId?: string | null) => {
    const normalizedOrgIds = normalizeOrganizationIds(nextUser.organization_id);
    const sessionUser = {
      ...nextUser,
      organization_id: normalizedOrgIds,
    };

    setUser(sessionUser);
    localStorage.setItem('user', JSON.stringify(sessionUser));

    const storedActiveOrgId = localStorage.getItem('activeOrgId');
    const nextActiveOrgId =
      preferredOrgId && normalizedOrgIds.includes(preferredOrgId)
        ? preferredOrgId
        : storedActiveOrgId && normalizedOrgIds.includes(storedActiveOrgId)
          ? storedActiveOrgId
          : normalizedOrgIds[0] || null;

    setActiveOrgId(nextActiveOrgId);

    if (nextActiveOrgId) {
      localStorage.setItem('activeOrgId', nextActiveOrgId);
    } else {
      localStorage.removeItem('activeOrgId');
    }

    return sessionUser;
  };

  const fetchLatestProfile = async (accessToken: string, fallbackUser: User) => {
    try {
      const response = await fetch(`${API_URL}/api/auth/profile?token=${encodeURIComponent(accessToken)}`);
      if (!response.ok) {
        return fallbackUser;
      }

      const profile = await response.json();
      return {
        ...fallbackUser,
        email: profile.email || fallbackUser.email,
        name: profile.name || fallbackUser.name,
        role: profile.role || fallbackUser.role,
        avatar_url: profile.avatar_url || fallbackUser.avatar_url,
        organization_id: normalizeOrganizationIds(profile.organization_id),
        cal_key: profile.cal_key || fallbackUser.cal_key,
        cal_username: profile.cal_username || fallbackUser.cal_username,
      };
    } catch (error) {
      console.error('Failed to refresh profile after auth flow:', error);
      return fallbackUser;
    }
  };

  const consumeInviteToken = async (accessToken: string): Promise<InviteConsumptionResult> => {
      const inviteToken = localStorage.getItem('inviteToken');
      if (!inviteToken) {
        return { attempted: false, accepted: false };
      }

      try {
        console.log('Found pending invite token, attempting to accept...');
        const res = await fetch(`${API_URL}/api/organizations/invite/accept`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`
          },
          body: JSON.stringify({ token: inviteToken }),
        });

        if (res.ok) {
          const data = await res.json();
          console.log('Successfully auto-accepted invite', data);
          localStorage.removeItem('inviteToken');
          localStorage.removeItem('inviteAuthError');
          return {
            attempted: true,
            accepted: true,
            organizationId: data.organization_id,
            newRole: data.new_role,
          };
        }

        const errorData = await res.json().catch(async () => ({ detail: await res.text() }));
        const errorMessage = errorData?.detail || 'Failed to accept invitation';
        const shouldClearToken = res.status === 404 || /expired|already consumed|already been/i.test(errorMessage);

        if (shouldClearToken) {
          localStorage.removeItem('inviteToken');
        }

        localStorage.setItem('inviteAuthError', errorMessage);
        console.warn('Failed to auto-accept invite', errorMessage);
        return {
          attempted: true,
          accepted: false,
          error: errorMessage,
        };
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to accept invitation';
        localStorage.setItem('inviteAuthError', errorMessage);
        console.error('Error auto-accepting invite', error);
        return {
          attempted: true,
          accepted: false,
          error: errorMessage,
        };
      }
  };

  const finalizeAuthenticatedSession = async (appUser: User): Promise<SessionResult> => {
    let finalizedUser: User = {
      ...appUser,
      organization_id: normalizeOrganizationIds(appUser.organization_id),
    };

    const invite = appUser.token
      ? await consumeInviteToken(appUser.token)
      : { attempted: false, accepted: false };

    if (appUser.token && invite.accepted) {
      finalizedUser = await fetchLatestProfile(appUser.token, finalizedUser);
    }

    if (invite.accepted) {
      const organizationIds = new Set(normalizeOrganizationIds(finalizedUser.organization_id));
      if (invite.organizationId) {
        organizationIds.add(invite.organizationId);
      }
      finalizedUser = {
        ...finalizedUser,
        role: invite.newRole || finalizedUser.role,
        organization_id: Array.from(organizationIds),
      };
    }

    const persistedUser = persistUserSession(finalizedUser, invite.accepted ? invite.organizationId : null);
    return { user: persistedUser, invite };
  };

  const resolvePostAuthRedirect = (result: SessionResult, options?: AuthActionOptions) => {
    if (options?.redirectTo) {
      return options.redirectTo;
    }

    if (options?.honorInviteRedirect && result.invite.accepted && result.invite.organizationId) {
      return `/organizations/${result.invite.organizationId}/team`;
    }

    return '/';
  };

  const setSession = async (nextUser: User) => {
    return finalizeAuthenticatedSession(nextUser);
  };

  const login = async (email: string, password: string, options?: AuthActionOptions) => {
    console.log('AuthContext: login called', { email });
    setIsLoading(true);
    try {
      console.log('Fetching:', `${API_URL}/api/auth/login`);
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Login failed');
      }

      const data: AuthApiResponse = await response.json();
      console.log("DEBUG: Login Response Data:", data);
      
      const userData = data.user; 
      const profileData = data.profile;

      if (!userData) {
        throw new Error('Login response did not include a user');
      }
      
      const orgId = profileData?.organization_id;
      const role = profileData?.role || userData.user_metadata?.role || 'candidate';
      const avatar = profileData?.avatar_url || userData.user_metadata?.avatar_url;
      
      const appUser: User = {
          id: userData.id,
          email: userData.email,
          name: userData.user_metadata?.name || userData.email,
          role: role,
          avatar_url: avatar,
          organization_id: normalizeOrganizationIds(orgId),
          token: data.session?.access_token,
          refresh_token: data.session?.refresh_token,
      };

        const result = await finalizeAuthenticatedSession(appUser);
        router.push(resolvePostAuthRedirect(result, options));
        return result;
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const completeSignupFromResponse = async (data: AuthApiResponse, fallbackRole: string, options?: AuthActionOptions): Promise<SessionResult> => {
    if (!(data.session?.access_token && data.user)) {
      throw new Error('Incomplete signup response');
    }

    const userData = data.user;
    const syncRes = await fetch(`${API_URL}/api/auth/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_token: data.session.access_token }),
    });

    let orgId = undefined;
    let assignedRole = fallbackRole;
    let avatar = userData.user_metadata?.avatar_url;

    if (syncRes.ok) {
      const syncData = await syncRes.json();
      if (syncData.profile) {
        orgId = syncData.profile.organization_id;
        assignedRole = syncData.profile.role || assignedRole;
        avatar = syncData.profile.avatar_url || avatar;
      }
    }

    const appUser: User = {
      id: userData.id,
      email: userData.email,
      name: userData.user_metadata?.name || userData.email,
      role: assignedRole,
      avatar_url: avatar,
      organization_id: normalizeOrganizationIds(orgId),
      token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    };

    const result = await finalizeAuthenticatedSession(appUser);
    router.push(resolvePostAuthRedirect(result, options));
    return result;
  };

  const signupCandidate = async (email: string, password: string, name: string, options?: AuthActionOptions): Promise<SessionResult> => {
    setIsLoading(true);
    try {
        const response = await fetch(`${API_URL}/api/auth/signup/candidate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password, name }),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'Signup failed');
        }

        const data = await response.json();
        return await completeSignupFromResponse(data, 'Candidate', options);
    } catch (error) {
        console.error("Signup error:", error);
        throw error;
    } finally {
        setIsLoading(false);
    }
  };

  const signupOrganization = async (email: string, password: string, name: string) => {
    setIsLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/auth/signup/organization`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || 'Organization signup failed');
      }

      const data = await response.json();
      return await completeSignupFromResponse(data, 'Super Admin');
    } catch (error) {
      console.error('Organization signup error:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithProvider = async (provider: 'google' | 'linkedin', options?: ProviderAuthOptions) => {
      console.log(`AuthContext: loginWithProvider called for ${provider}`);
      try {
          const redirectUrl = `${window.location.origin}${options?.redirectPath || '/auth/callback'}`;
          const url = `${API_URL}/api/auth/oauth-url?provider=${provider}&redirect_url=${encodeURIComponent(redirectUrl)}`;
          const response = await fetch(url);
          if (!response.ok) throw new Error(`Failed to get ${provider} Auth URL`);
          const data = await response.json();
          window.location.href = data.url;
      } catch (error) {
          console.error(`${provider} login error:`, error);
      }
  };

  const signupWithProvider = async (provider: 'google' | 'linkedin', userType: 'candidate' | 'organization') => {
    try {
      const endpoint = userType === 'organization'
        ? `${API_URL}/api/auth/oauth-url/signup/organization`
        : `${API_URL}/api/auth/oauth-url/signup/candidate`;

      const response = await fetch(`${endpoint}?provider=${provider}&redirect_url=${window.location.origin}/auth/callback`);
      if (!response.ok) {
        throw new Error(`Failed to get ${provider} signup URL`);
      }

      const data = await response.json();
      window.location.href = data.url;
    } catch (error) {
      console.error(`${provider} signup error:`, error);
    }
  };

  const logout = () => {
    setUser(null);
    setActiveOrgId(null);
    localStorage.removeItem('user');
    localStorage.removeItem('activeOrgId');
    localStorage.removeItem('inviteAuthError');
    // Also call backend/supabase logout if needed, but for JWT stateless it's client side clearance mostly
    router.push('/login');
  };

  const handleSetActiveOrgId = (id: string | null) => {
      setActiveOrgId(id);
      if (id) {
          localStorage.setItem('activeOrgId', id);
      } else {
          localStorage.removeItem('activeOrgId');
      }
  }

  return (
    <AuthContext.Provider value={{ user, activeOrgId, setActiveOrgId: handleSetActiveOrgId, login, signupCandidate, signupOrganization, loginWithProvider, signupWithProvider, logout, setSession, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
