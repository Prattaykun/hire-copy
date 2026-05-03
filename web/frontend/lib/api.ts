import { getCachedData, setCachedData } from './local-cache';

// Types
export interface Job {
  id: string;
  organization_id: string;
  title: string;
  description: string;
  department_id?: string;
  seniority_level?: string;
  skills?: string[];

  // Settings
  salary_min?: number;
  salary_max?: number;
  salary_currency?: string; // Added
  is_salary_visible?: boolean;
  location?: string;
  work_arrangement?: string;
  opening_count?: number;

  screening_questions?: any[];
  requirements?: string; // Added
  status: string;
  pay_period?: string; // Added
  interview_panel?: string[]; // Array of user IDs for interview panel
  organization?: { id: string; name: string; logo_url?: string };

  created_by: string;
  assigned_to?: string;
  hiring_manager_id?: string;
  created_at?: string;
}

export interface Interview {
  id: string;
  candidate_id: string;
  interviewer_id: string;
  meeting_url: string;
  status: string;
  job_id: string;
  scheduled_at?: string;
  jobs?: {
    title: string;
    organization_id: string;
  }
}

export interface Candidate {
  id: string;
  candidate_id?: string;
  job_id?: string;
  first_name: string;
  last_name: string;
  email: string;
  status: string;
  avatar_url?: string;
  ai_score?: string;
  ai_rationale?: string;
  linkedin_url?: string;
  source?: string;
  interview?: Interview;
}

export interface PendingInterviewJob {
  job: Job;
  candidates: Candidate[];
}

export interface Organization {
  id: string;
  name: string;
  domain: string;
  linkedin_url?: string;
  industry?: string;
  logo?: string;
  employees: string; // Size
  settings?: any;
}

export interface Department {
  id: string;
  name: string;
  managerId?: string;
  parent_department_id?: string | null;
  memberCount: number;
  organization_id: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  status?: string; // Derived from is_active in backend or just mock
  avatar_url?: string;
  organization_id?: string;
  meeting_url?: string; // Cal.com or similar
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
export const API_URL = `${BASE_URL}/api`;
const CACHE_KEYS = {
  candidateJobs: 'candidate.jobs',
  candidateApplications: 'candidate.applications',
  candidateJobPrefix: 'candidate.job.',
};

// --- CUSTOM FETCH WRAPPER ---

/** Attempt a silent token refresh using the refresh_token stored in localStorage.
 *  Returns the new access token on success, or null on failure. */
async function tryRefreshToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem('user');
    if (!stored) return null;
    const parsed = JSON.parse(stored);
    if (!parsed.refresh_token) return null;
    const res = await fetch(`${BASE_URL}/api/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: parsed.refresh_token }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const newToken: string | undefined = data.session?.access_token;
    if (!newToken) return null;
    const updatedUser = {
      ...parsed,
      token: newToken,
      refresh_token: data.session?.refresh_token ?? parsed.refresh_token,
    };
    localStorage.setItem('user', JSON.stringify(updatedUser));
    // Also notify the React auth context so in-memory state stays current
    window.dispatchEvent(new CustomEvent('token-refreshed', { detail: updatedUser }));
    return newToken;
  } catch {
    return null;
  }
}

async function customFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  let res = await fetch(input, init);

  // On 401, attempt a silent token refresh and retry the request once
  if (res.status === 401) {
    const newToken = await tryRefreshToken();
    if (newToken) {
      const headers = new Headers((init?.headers as HeadersInit) || {});
      headers.set('Authorization', `Bearer ${newToken}`);
      res = await fetch(input, { ...init, headers });
      return res;
    }
    // Refresh failed — signal auth context to log the user out
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('session-expired'));
    }
    return res;
  }

  // For 400/500, check if the body contains a JWT-specific error
  if (res.status === 400 || res.status === 500) {
    try {
      const body = await res.clone().json();
      const isJwtError =
        body.code === 'PGRST303' ||
        body.message === 'JWT expired' ||
        (typeof body.detail === 'string' &&
          (body.detail.toLowerCase().includes('token is expired') ||
           body.detail.includes('JWT expired')));
      if (isJwtError && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('session-expired'));
      }
    } catch { /* non-JSON body — ignore */ }
  }

  return res;
}

// --- API FUNCTIONS ---

export async function getJobs(
  organizationId?: string,
  status?: string,
  hiringManagerId?: string,
  interviewPanelMemberId?: string
): Promise<Job[]> {
  try {
    let url = `${API_URL}/jobs/`;
    const params = new URLSearchParams();
    if (organizationId) params.append('organization_id', organizationId);
    if (status) params.append('status', status);
    if (hiringManagerId) params.append('hiring_manager_id', hiringManagerId);
    if (interviewPanelMemberId) params.append('interview_panel_member_id', interviewPanelMemberId);

    if (params.toString()) {
      url += `?${params.toString()}`;
    }

    const res = await customFetch(url, { cache: 'no-store' });
    if (!res.ok) {
      console.error(`getJobs failed: ${res.status} ${res.statusText}`);
      return getCachedData<Job[]>(CACHE_KEYS.candidateJobs) || [];
    }
    const jobs = await res.json();
    if (!organizationId && (!status || status === 'Published')) {
      setCachedData(CACHE_KEYS.candidateJobs, jobs);
    }
    return jobs;
  } catch (error) {
    console.error('getJobs network error:', error);
    return getCachedData<Job[]>(CACHE_KEYS.candidateJobs) || [];
  }
}

export async function getJobById(organizationId: string | undefined, id: string): Promise<Job> {
  try {
    const res = await customFetch(`${API_URL}/jobs/${id}`, { cache: 'no-store' });
    if (!res.ok) {
      const cachedJob = getCachedData<Job>(`${CACHE_KEYS.candidateJobPrefix}${id}`);
      if (cachedJob) return cachedJob;
      throw new Error('Failed to fetch job');
    }
    const job = await res.json();
    setCachedData(`${CACHE_KEYS.candidateJobPrefix}${id}`, job);
    return job;
  } catch {
    const cachedJob = getCachedData<Job>(`${CACHE_KEYS.candidateJobPrefix}${id}`);
    if (cachedJob) return cachedJob;
    throw new Error('Failed to fetch job');
  }
}

export interface ApplyResult {
  message: string;
  application_id: string | null;
  has_screening_questions: boolean;
}

export async function applyToJob(jobId: string, token?: string): Promise<ApplyResult> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/candidates/apply`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ job_id: jobId }),
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.detail || 'Failed to submit application');
  }
  return res.json();
}

export async function submitAssessment(appId: string, responses: any[], token?: string): Promise<any> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await customFetch(`${API_URL}/candidates/${appId}/submit-assessment`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ responses }),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(error.detail || 'Failed to submit assessment');
  }
  return res.json();
}

export async function getMyApplications(token?: string): Promise<any[]> {
  const headers: HeadersInit = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/candidates/me/applications`, {
    headers,
    cache: 'no-store'
  });
  if (!res.ok) {
    const errorText = await res.text();
    console.error("Backend error for /candidates/me/applications:", errorText);
    const cachedApplications = getCachedData<any[]>(CACHE_KEYS.candidateApplications);
    if (cachedApplications) return cachedApplications;
    throw new Error(`Failed to fetch applications: ${res.status} ${errorText}`);
  }
  const applications = await res.json();
  setCachedData(CACHE_KEYS.candidateApplications, applications);
  return applications;
}

export async function createJob(job: Partial<Job>, token?: string): Promise<Job> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/jobs/`, {
    method: 'POST',
    headers,
    body: JSON.stringify(job),
  });
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.message || error.detail || 'Failed to create job');
  }
  return res.json();
}

export async function updateJob(id: string, job: Partial<Job>, token?: string): Promise<Job> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/jobs/${id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(job),
  });
  if (!res.ok) {
    let errorDetail = 'Failed to update job';
    try {
      const error = await res.json();
      errorDetail = error?.detail || error?.message || errorDetail;
    } catch {
      // Fall back to the default message when no JSON body is available.
    }
    if (res.status === 401) throw new Error('Session expired');
    throw new Error(errorDetail);
  }
  return res.json();
}

export async function generateJobDescription(title: string, seniority: string, skills: string[]): Promise<string> {
  const res = await customFetch(`${API_URL}/jobs/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, seniority, skills }),
  });
  if (!res.ok) throw new Error('Failed to generate JD');
  const data = await res.json();
  return data.description;
}

export async function sourceCandidates(
  jobId: string,
  options?: { target_accepted_candidates?: number; max_search_rounds?: number; max_results_per_query?: number }
): Promise<any[]> {
  const res = await customFetch(`${API_URL}/candidates/source/${jobId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options || {}),
  });
  if (!res.ok) throw new Error('Failed to source candidates');
  return res.json();
}

export async function getCandidates(jobId: string): Promise<any[]> {
  const res = await customFetch(`${API_URL}/candidates/${jobId}`, { cache: 'no-store' });
  if (!res.ok) return [];
  return res.json();
}

export async function resyncJobEmbeddings(jobId: string): Promise<any> {
  const res = await customFetch(`${API_URL}/jobs/${jobId}/resync-embeddings`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to start resync');
  return res.json();
}

export async function resyncOrgEmbeddings(orgId: string): Promise<any> {
  const res = await customFetch(`${API_URL}/candidates/org/${orgId}/resync-embeddings`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to start org resync');
  return res.json();
}

export async function getCandidatesByOrg(orgId: string): Promise<any[]> {
  const res = await customFetch(`${API_URL}/candidates/org/${orgId}`, { cache: 'no-store' });
  if (!res.ok) return [];
  return res.json();
}

export async function searchCandidates(query: string, orgId: string, jobId?: string, matchThreshold = 0.5, matchCount = 10): Promise<any[]> {
  const res = await customFetch(`${API_URL}/candidates/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, organization_id: orgId, job_id: jobId, match_threshold: matchThreshold, match_count: matchCount }),
  });
  if (!res.ok) throw new Error('Search failed');
  return res.json();
}

export async function searchJobs(query: string, orgId: string, matchThreshold = 0.5, matchCount = 10): Promise<any[]> {
  const res = await customFetch(`${API_URL}/jobs/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, organization_id: orgId, match_threshold: matchThreshold, match_count: matchCount }),
  });
  if (!res.ok) throw new Error('Search failed');
  return res.json();
}

// Analytics
export async function getAnalyticsMetrics(orgId: string) {
  const res = await customFetch(`${API_URL}/analytics/metrics/${orgId}`, { cache: 'no-store' });
  if (!res.ok) return { total_jobs: 0, total_candidates: 0, active_jobs: 0 };
  return res.json();
}

export async function getAnalyticsPipeline(orgId: string) {
  const res = await customFetch(`${API_URL}/analytics/pipeline/${orgId}`, { cache: 'no-store' });
  if (!res.ok) return [];
  return res.json();
}

export async function getAnalyticsSuggestions(orgId: string) {
  const res = await customFetch(`${API_URL}/analytics/suggestions/${orgId}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch AI suggestions');
  return res.json();
}

export async function getSuccessMetrics(orgId: string, token?: string) {
  const headers: HeadersInit = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/analytics/success-metrics/${orgId}`, { cache: 'no-store', headers });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to fetch success metrics');
  }
  return res.json();
}

// Interview & Feedback

export async function getPendingInterviews(orgId: string, token?: string, panelMemberId?: string): Promise<PendingInterviewJob[]> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const url = panelMemberId
    ? `${API_URL}/interviews/pending/${orgId}?panel_member_id=${encodeURIComponent(panelMemberId)}`
    : `${API_URL}/interviews/pending/${orgId}`;
  const res = await customFetch(url, { cache: 'no-store', headers });
  if (!res.ok) return [];
  return res.json();
}

export async function getMyInterviews(token?: string): Promise<Interview[]> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/candidate/me`, { cache: 'no-store', headers });
  if (!res.ok) return [];
  return res.json();
}

export async function getScheduledInterviewsOrg(orgId: string, token?: string, panelMemberId?: string, interviewerId?: string): Promise<any[]> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const params = new URLSearchParams();
  if (panelMemberId) params.append('panel_member_id', panelMemberId);
  if (interviewerId) params.append('interviewer_id', interviewerId);
  const url = params.toString()
    ? `${API_URL}/interviews/scheduled/${orgId}?${params.toString()}`
    : `${API_URL}/interviews/scheduled/${orgId}`;
  const res = await customFetch(url, { cache: 'no-store', headers });
  if (!res.ok) return [];
  return res.json();
}

export async function getCompletedInterviewsOrg(orgId: string, token?: string, panelMemberId?: string): Promise<any[]> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const url = panelMemberId
    ? `${API_URL}/interviews/completed/${orgId}?panel_member_id=${encodeURIComponent(panelMemberId)}`
    : `${API_URL}/interviews/completed/${orgId}`;
  const res = await customFetch(url, { cache: 'no-store', headers });
  if (!res.ok) return [];
  return res.json();
}

export async function getInterviewCandidateDetails(candidateId: string, jobId: string, token?: string): Promise<any> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/details/${candidateId}/${jobId}`, { cache: 'no-store', headers });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to fetch candidate interview details');
  }
  return res.json();
}

export async function getHireApplicationDetails(jobApplicationId: string, token?: string): Promise<any> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/hire/job-application/${jobApplicationId}`, { cache: 'no-store', headers });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to fetch hiring details');
  }
  return res.json();
}

export async function getHiringPanelCandidates(orgId: string, token?: string): Promise<any[]> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/hire/panel/${orgId}`, { cache: 'no-store', headers });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to fetch hiring panel candidates');
  }
  return res.json();
}

export async function updateHiringPanelCandidateStatus(jobApplicationId: string, status: 'Offer Extended' | 'Offer Accepted' | 'Hired', token?: string): Promise<any> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/hire/panel/${jobApplicationId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to update hiring status');
  }
  return res.json();
}

export async function generateHireOfferLetter(jobApplicationId: string, token?: string): Promise<any> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/hire/offer-letter/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ job_application_id: jobApplicationId }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to generate offer letter');
  }
  return res.json();
}

export async function sendHireOfferLetter(jobApplicationId: string, offerMarkdown: string, emailMessage?: string, token?: string): Promise<any> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/hire/offer-letter/send`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ job_application_id: jobApplicationId, offer_markdown: offerMarkdown, email_message: emailMessage }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to send offer letter');
  }
  return res.json();
}

export async function generateOfferLetter(candidateId: string, jobId: string, token?: string): Promise<any> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/offer-letter/generate`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ candidate_id: candidateId, job_id: jobId }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to generate offer letter');
  }
  return res.json();
}

export async function sendOfferLetter(candidateId: string, jobId: string, offerMarkdown: string, emailMessage?: string, token?: string): Promise<any> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/offer-letter/send`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ candidate_id: candidateId, job_id: jobId, offer_markdown: offerMarkdown, email_message: emailMessage }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to send offer letter');
  }
  return res.json();
}

export async function inviteCandidate(candidateId: string, calLink: string, message?: string, token?: string) {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/invite`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ candidate_id: candidateId, cal_link: calLink, message }),
  });
  if (res.status === 409) {
    const data = await res.json().catch(() => ({}));
    const err: any = new Error('ALREADY_INVITED');
    err.existingInterview = data.detail?.interview ?? null;
    throw err;
  }
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData?.detail || 'Failed to invite candidate');
  }
  return res.json();
}

export async function updateInterview(interviewId: string, calLink: string, message?: string, token?: string) {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/${interviewId}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ cal_link: calLink, message, resend_email: true }),
  });
  if (!res.ok) throw new Error('Failed to update interview');
  return res.json();
}

export async function resendInvite(candidateId: string, calLink: string, message?: string, token?: string) {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/resend-invite`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ candidate_id: candidateId, cal_link: calLink, message }),
  });
  if (!res.ok) {
    const errorData = await res.json().catch(() => null);
    throw new Error(errorData?.detail || 'Failed to resend invite');
  }
  return res.json();
}

export async function getCalEventTypes(token?: string) {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/event-types`, {
    method: 'GET',
    headers,
  });
  if (!res.ok) return [];
  return res.json();
}

export async function submitFeedback(data: { candidate_id: string, job_id: string, rating: number, comments: string, decision: string }, token?: string) {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/interviews/feedback`, {
    method: 'POST',
    headers,
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to submit feedback');
  return res.json();
}

// Organization
export async function searchOrganizations(query: string): Promise<Organization[]> {
  const res = await customFetch(`${API_URL}/organizations/search?q=${encodeURIComponent(query)}`);
  if (!res.ok) throw new Error('Failed to search organizations');
  return res.json();
}

export async function createOrganization(data: Partial<Organization>, token?: string): Promise<Organization> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/organizations`, {
    method: 'POST',
    headers,
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to create organization');
  return res.json();
}

export async function joinOrganization(orgId: string, token?: string): Promise<{ message: string, organization_id: string }> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await customFetch(`${API_URL}/organizations/${orgId}/join`, {
    method: 'POST',
    headers,
  });
  if (!res.ok) throw new Error('Failed to join organization');
  return res.json();
}

export async function getOrganization(id: string): Promise<Organization> {
  const res = await customFetch(`${API_URL}/organizations/${id}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch organization');
  return res.json();
}

export async function updateOrganization(id: string, data: Partial<Organization>): Promise<Organization> {
  const res = await customFetch(`${API_URL}/organizations/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to update organization');
  return res.json();
}

export async function uploadOrganizationLogo(id: string, file: File): Promise<{ url: string }> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await customFetch(`${API_URL}/organizations/${id}/logo`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) throw new Error('Failed to upload logo');
  return res.json();
}

export async function uploadOrganizationLogoFromDomain(
  id: string,
  domain: string,
  size: number = 128,
  token?: string
): Promise<{ url: string }> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await customFetch(`${API_URL}/organizations/${id}/logo/from-domain`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ domain, size }),
  });

  if (!res.ok) throw new Error('Failed to fetch and upload logo from domain');
  return res.json();
}

// Departments
export async function getDepartments(orgId: string): Promise<Department[]> {
  const res = await customFetch(`${API_URL}/organizations/${orgId}/departments`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch departments');
  return res.json();
}

export async function createDepartment(orgId: string, department: Partial<Department>): Promise<Department> {
  const res = await customFetch(`${API_URL}/organizations/${orgId}/departments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(department),
  });
  if (!res.ok) throw new Error('Failed to create department');
  return res.json();
}

export async function updateDepartment(orgId: string, deptId: string, data: Partial<Department>): Promise<Department> {
  const res = await customFetch(`${API_URL}/organizations/${orgId}/departments/${deptId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to update department');
  return res.json();
}

export async function deleteDepartment(orgId: string, deptId: string): Promise<void> {
  const res = await customFetch(`${API_URL}/organizations/${orgId}/departments/${deptId}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete department');
}

// Team
export async function getTeam(orgId: string): Promise<User[]> {
  const res = await customFetch(`${API_URL}/organizations/${orgId}/team`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch team');
  return res.json();
}

// Profile
export async function getProfile(token: string): Promise<any> {
  const res = await customFetch(`${API_URL}/auth/profile?token=${encodeURIComponent(token)}`);
  if (!res.ok) throw new Error('Failed to fetch profile');
  return res.json();
}

export async function updateProfile(data: any, token: string): Promise<any> {
  const res = await customFetch(`${API_URL}/auth/profile`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to update profile');
  return res.json();
}

export async function updateCandidateMe(data: any, token: string): Promise<any> {
  const res = await customFetch(`${API_URL}/candidates/me`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to update candidate details');
  return res.json();
}

// Invitations
export async function inviteTeamMember(orgId: string, email: string, role: string, authToken: string): Promise<any> {
  const res = await customFetch(`${API_URL}/organizations/${orgId}/invite`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`
    },
    body: JSON.stringify({ email, role }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to send invitation');
  }
  return res.json();
}

export async function validateInvitation(token: string): Promise<any> {
  const res = await customFetch(`${API_URL}/organizations/invite/validate?token=${encodeURIComponent(token)}`);
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to validate invitation');
  }
  return res.json();
}

export async function acceptInvitation(token: string, authToken: string): Promise<any> {
  const res = await customFetch(`${API_URL}/organizations/invite/accept`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${authToken}`
    },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.detail || 'Failed to accept invitation');
  }
  return res.json();
}

// Screening Questions
export async function generateScreeningQuestions(jobId: string, count = 7, token?: string): Promise<any[]> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await customFetch(`${API_URL}/jobs/${jobId}/generate-screening-questions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ count }),
  });
  if (!res.ok) throw new Error('Failed to generate screening questions');
  const data = await res.json();
  return data.questions || [];
}

export async function generateScreeningQuestionsFromJD(title: string, description: string, count = 7, token?: string): Promise<any[]> {
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await customFetch(`${API_URL}/jobs/generate-screening-questions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ title, description, count }),
  });
  if (!res.ok) throw new Error('Failed to generate screening questions');
  const data = await res.json();
  return data.questions || [];
}

// Pipeline Dashboard
export interface PipelineEntry {
  job: { id: string; title: string; status: string; location?: string; work_arrangement?: string; created_at?: string };
  funnel: Record<string, number>;
  total: number;
}

export async function getOrgPipeline(orgId: string, token?: string): Promise<PipelineEntry[]> {
  const headers: HeadersInit = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await customFetch(`${API_URL}/jobs/pipeline/${orgId}`, { cache: 'no-store', headers });
  if (!res.ok) return [];
  return res.json();
}
