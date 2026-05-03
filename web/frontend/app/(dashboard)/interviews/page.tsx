'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { getPendingInterviews, getCalEventTypes, inviteCandidate, updateInterview, resendInvite, getCompletedInterviewsOrg, getInterviewCandidateDetails, submitFeedback, PendingInterviewJob, Candidate, Organization, API_URL } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Label } from '@/components/ui/Label';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Calendar, Clock, Video, Building2, ChevronLeft, Search, Filter, PhoneCall, RefreshCw, Star, FileText } from 'lucide-react';

function InterviewsPageContent() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isInterviewPanelView = searchParams.get('panel') === 'me';
  
  // State 1: Organizations
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);

  // State 2: Jobs/Interviews
  const [data, setData] = useState<PendingInterviewJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  // Scheduled Calls State
  const [scheduledCalls, setScheduledCalls] = useState<any[]>([]);
  const [completedCalls, setCompletedCalls] = useState<any[]>([]);
  const [loadingScheduled, setLoadingScheduled] = useState(false);
  const [loadingCompleted, setLoadingCompleted] = useState(false);
  const [activeTab, setActiveTab] = useState<'pending' | 'scheduled' | 'completed'>('pending');

  // Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  
  // Modal State
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [eventTypes, setEventTypes] = useState<any[]>([]);
  const [selectedCalEvent, setSelectedCalEvent] = useState('');
  const [inviteMessage, setInviteMessage] = useState('');
  const [isCustomLink, setIsCustomLink] = useState(false);
  // true when editing an existing invite (not creating new)
  const [isEditInvite, setIsEditInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  // Candidate detail modal state
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<any>(null);

  // Feedback in detail modal
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackDecision, setFeedbackDecision] = useState('Hire');
  const [feedbackComments, setFeedbackComments] = useState('');
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  const canAdvanceToHire = useMemo(() => {
    const role = (user?.role || '').toLowerCase();
    return role === 'hiring manager'.toLowerCase() || role === 'hr head'.toLowerCase() || role === 'hr lead'.toLowerCase() || role === 'super admin'.toLowerCase();
  }, [user?.role]);

  const filteredData = useMemo(() => {
    return data.map(jobData => {
       const filteredCandidates = jobData.candidates.filter(c => {
           const searchLower = searchQuery.toLowerCase();
           const matchesSearch = c.first_name.toLowerCase().includes(searchLower) || 
                                 c.last_name.toLowerCase().includes(searchLower) ||
                                 c.email.toLowerCase().includes(searchLower);
           
           const statusText = c.status.replace(/_/g, ' ');
           const matchesStatus = statusFilter === 'All' || statusText === statusFilter || c.status === statusFilter;
           return matchesSearch && matchesStatus;
       });
       return { ...jobData, candidates: filteredCandidates };
    }).filter(jobData => jobData.candidates.length > 0);
  }, [data, searchQuery, statusFilter]);

  const offerExtendedCount = useMemo(() => {
    return (completedCalls || []).filter((item: any) => (item?.status || '').toLowerCase() === 'offer extended').length;
  }, [completedCalls]);

  // 1. Fetch Orgs on mount
  useEffect(() => {
    async function fetchMyOrgs() {
      if (!user?.token) return;
      try {
        const res = await fetch(`${API_URL}/organizations/my-orgs`, {
            headers: { 'Authorization': `Bearer ${user.token}` }
        });
        if (res.ok) {
            const orgsData = await res.json();
            setOrganizations(orgsData);
        }
      } catch (e) {
        console.error("Failed to fetch organizations", e);
      } finally {
        setLoadingOrgs(false);
      }
    }
    fetchMyOrgs();
  }, [user]);

  // 2. Fetch Jobs when Org is selected
  useEffect(() => {
    if (selectedOrg) {
        fetchJobsData(selectedOrg.id);
    }
  }, [selectedOrg, isInterviewPanelView, user?.id]);

  const fetchJobsData = async (orgId: string) => {
    setLoadingJobs(true);
    setLoadingScheduled(true);
    setLoadingCompleted(true);
    try {
      const token = user?.token || undefined;
        const panelMemberId = isInterviewPanelView ? user?.id : undefined;
      const [pendingRes, scheduledRes, completedRes] = await Promise.all([
          getPendingInterviews(orgId, token, panelMemberId),
          import('@/lib/api').then(m => m.getScheduledInterviewsOrg(orgId, token, panelMemberId)),
          getCompletedInterviewsOrg(orgId, token, panelMemberId)
      ]);
      setData(pendingRes);
      setScheduledCalls(scheduledRes);
      setCompletedCalls(completedRes);
    } catch (error) {
      console.error('Failed to fetch interviews', error);
    } finally {
      setLoadingJobs(false);
      setLoadingScheduled(false);
      setLoadingCompleted(false);
    }
  };

  const handleOpenInvite = async (candidate: Candidate, editMode = false) => {
    setSelectedCandidate(candidate);
    setIsEditInvite(editMode);
    setIsInviteModalOpen(true);
    setInviteError(null);
    // Pre-populate cal link with existing interview url when editing
    const existingUrl = (candidate as any).interview?.meeting_url || '';
    setInviteMessage(`Hi ${candidate.first_name},\n\nWe would love to schedule a follow-up interview with you for this role.`);

    try {
      const token = user?.token || undefined;
      const data = await getCalEventTypes(token);
      let types: any[] = [];
      let username = user?.cal_username || '';
      if (data && !Array.isArray(data) && data.event_types) {
        types = data.event_types;
        if (data.username && data.username !== 'undefined') username = data.username;
      } else if (Array.isArray(data)) {
        types = data;
      }
      setEventTypes(types);
      // When editing, keep the existing URL; otherwise default to first event type
      if (editMode && existingUrl && !existingUrl.includes('undefined')) {
        setSelectedCalEvent(existingUrl);
      } else if (types.length > 0 && username && username !== 'undefined') {
        setSelectedCalEvent(`https://cal.com/${username}/${types[0].slug}`);
      } else if (username && username !== 'undefined') {
        setSelectedCalEvent(`https://cal.com/${username}`);
      } else {
        setSelectedCalEvent('');
      }
    } catch (e) {
      console.error(e);
      if (editMode && existingUrl && !existingUrl.includes('undefined')) setSelectedCalEvent(existingUrl);
      else setSelectedCalEvent('');
    }
  };

  const isValidCalLink = (link: string) => {
    return link && !link.includes('undefined') && link.startsWith('https://');
  };

  const handleSendInvite = async () => {
    if (!selectedCandidate) return;
    if (!isValidCalLink(selectedCalEvent)) {
      setInviteError('Please enter a valid Cal.com link. Make sure your calendar is properly configured.');
      return;
    }
    setInviteError(null);
    try {
      const token = user?.token || undefined;
      if (isEditInvite) {
        const interviewId = (selectedCandidate as any).interview?.id;
        if (interviewId) {
          await updateInterview(interviewId, selectedCalEvent, inviteMessage, token);
        }
      } else {
        await inviteCandidate(selectedCandidate.id, selectedCalEvent, inviteMessage, token);
      }
      setIsInviteModalOpen(false);
      if (selectedOrg) fetchJobsData(selectedOrg.id);
    } catch (error: any) {
      if (error.message === 'ALREADY_INVITED') {
        // Flip to edit mode and keep the dialog open
        setIsEditInvite(true);
        if (error.existingInterview?.meeting_url && isValidCalLink(error.existingInterview.meeting_url)) {
          setSelectedCalEvent(error.existingInterview.meeting_url);
        }
      } else {
        setInviteError(error.message || 'Failed to send invite. Please try again.');
        console.error('Failed to send invite', error);
      }
    }
  };

  const handleResend = async (candidate: Candidate) => {
    try {
        const token = user?.token || undefined;
        // The interview object from backend pending response contains meeting_url
        const calLink = candidate.interview?.meeting_url;
        if (!calLink || !isValidCalLink(calLink)) {
             alert("No valid calendar link found. Please update the interview details.");
             return;
        }
        await resendInvite(candidate.id, calLink, "Reminder: We are waiting to schedule a time to chat!", token);
        alert(`Invitation resent successfully to ${candidate.first_name}`);
    } catch (error: any) {
        alert(error.message || "Failed to resend invite");
        console.error("Failed to resend invite:", error);
    }
  };

  const handleOpenDetails = async (candidateId: string, jobId: string) => {
    setIsDetailOpen(true);
    setDetailLoading(true);
    setDetailError(null);
    setSelectedDetail(null);
    setFeedbackRating(0);
    setFeedbackDecision('Hire');
    setFeedbackComments('');
    try {
      const token = user?.token || undefined;
      const detail = await getInterviewCandidateDetails(candidateId, jobId, token);
      setSelectedDetail(detail);
    } catch (error: any) {
      setDetailError(error.message || 'Failed to load candidate details');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmitModalFeedback = async () => {
    if (!selectedDetail?.candidate?.id || !selectedDetail?.job?.id || feedbackRating === 0) return;
    setSubmittingFeedback(true);
    try {
      const token = user?.token || undefined;
      await submitFeedback(
        {
          candidate_id: selectedDetail.candidate.id,
          job_id: selectedDetail.job.id,
          rating: feedbackRating,
          comments: feedbackComments,
          decision: feedbackDecision,
        },
        token
      );
      await handleOpenDetails(selectedDetail.candidate.id, selectedDetail.job.id);
      if (selectedOrg) fetchJobsData(selectedOrg.id);
    } catch (e: any) {
      alert(e.message || 'Failed to submit feedback');
    } finally {
      setSubmittingFeedback(false);
    }
  };

  const goToHire = (jobApplicationId?: string) => {
    if (!jobApplicationId || !canAdvanceToHire) return;
    setIsDetailOpen(false);
    router.push(`/hire/job_applications/${jobApplicationId}`);
  };

  if (loadingOrgs) {
    return <div className="p-8 flex justify-center items-center h-full"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  }

  // VIEW 1: Organization Selection
  if (!selectedOrg) {
      return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                <h1 className="text-2xl font-bold tracking-tight">Select Organization</h1>
                <p className="text-muted-foreground pt-1">
                  {isInterviewPanelView
                    ? 'Choose an organization to view interviews where you are on the interview panel.'
                    : 'Choose an organization to manage its interview pipeline.'}
                </p>
                </div>
            </div>

            {organizations.length === 0 ? (
                <Card className="flex flex-col items-center justify-center p-12 text-center text-muted-foreground border-dashed border-2 bg-muted/20">
                    <Building2 className="h-10 w-10 mb-4 opacity-50" />
                    <p>You do not belong to any organizations yet.</p>
                </Card>
            ) : (
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {organizations.map((org) => (
                        <Card 
                            key={org.id} 
                            className="overflow-hidden hover:shadow-md transition-shadow cursor-pointer flex flex-col"
                            onClick={() => setSelectedOrg(org)}
                        >
                            <CardContent className="p-6 flex flex-col items-center text-center flex-1">
                                <div className="w-16 h-16 rounded-lg bg-primary/10 flex items-center justify-center mb-4 text-primary shrink-0 overflow-hidden">
                                {org.logo ? (
                                    <img src={org.logo} alt={org.name} className="w-full h-full object-cover" />
                                ) : (
                                    <Building2 className="h-8 w-8" />
                                )}
                                </div>
                                <h3 className="font-semibold text-lg line-clamp-1">{org.name}</h3>
                                {org.industry && (
                                <Badge variant="secondary" className="mt-2 text-xs font-normal">
                                    {org.industry}
                                </Badge>
                                )}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>
      );
  }

  // VIEW 2: Jobs & Candidates for Selected Org
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 relative">
        <Button variant="ghost" size="sm" onClick={() => setSelectedOrg(null)} className="w-fit text-muted-foreground -ml-2 hover:bg-transparent hover:text-foreground">
            <ChevronLeft className="h-4 w-4 mr-1" />
            Back to Organizations
        </Button>
        <div className="flex justify-between items-end flex-wrap gap-4">
            <div>
            <h1 className="text-2xl font-bold tracking-tight">{isInterviewPanelView ? 'Interview Panel' : 'Interview Scheduling'}</h1>
            <p className="text-muted-foreground pt-1">
              {isInterviewPanelView
                ? <>Viewing panel-assigned jobs for <strong>{selectedOrg.name}</strong></>
                : <>Viewing pipeline for <strong>{selectedOrg.name}</strong></>}
            </p>
            </div>
            
            <div className="flex bg-muted p-1 rounded-lg">
                <button 
                  onClick={() => setActiveTab('pending')}
                  className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'pending' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  Pending Interviews
                </button>
                <button 
                  onClick={() => setActiveTab('scheduled')}
                  className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'scheduled' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  Scheduled Calls
                </button>
                <button 
                  onClick={() => setActiveTab('completed')}
                  className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === 'completed' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  Completed
                  {offerExtendedCount > 0 && (
                    <span className="ml-2 inline-flex items-center rounded-full bg-orange-100 dark:bg-orange-900/30 px-2 py-0.5 text-[11px] font-semibold text-orange-700 dark:text-orange-300">
                      Offer Extended: {offerExtendedCount}
                    </span>
                  )}
                </button>
            </div>
        </div>
      </div>

      {activeTab === 'pending' && (
      <>
      <div className="flex flex-col sm:flex-row gap-4 mb-2">
            <div className="relative flex-1">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                    type="search"
                    placeholder="Search by candidate name or email..."
                    className="pl-9 bg-background/50"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                />
            </div>
            <div className="w-full sm:w-[200px]">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="bg-background/50">
                        <Filter className="h-4 w-4 mr-2 opacity-70" />
                        <SelectValue placeholder="Filter Status" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="All">All Statuses</SelectItem>
                        <SelectItem value="Sourced">Sourced</SelectItem>
                        <SelectItem value="Applied">Applied</SelectItem>
                        <SelectItem value="Invited">Invited</SelectItem>
                        <SelectItem value="Assessment Completed">Assessment Completed</SelectItem>
                    </SelectContent>
                </Select>
            </div>
      </div>

      {loadingJobs ? (
          <div className="p-12 flex justify-center items-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>
      ) : filteredData.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center text-muted-foreground border-dashed border-2 bg-muted/20">
            <Calendar className="h-10 w-10 mb-4 opacity-50" />
            <p>No candidates found matching your filter criteria.</p>
        </Card>
      ) : (
        <div className="space-y-8">
          {filteredData.map(({ job, candidates }) => (
            <Card key={job.id} className="overflow-hidden shadow-sm">
              <CardHeader className="bg-muted/30 border-b p-4">
                <div className="flex justify-between items-center">
                  <div>
                    <CardTitle className="text-lg">{job.title}</CardTitle>
                    <CardDescription className="flex items-center gap-2 mt-1">
                      <Badge variant="outline">{job.status}</Badge>
                      <span>{job.location}</span>
                    </CardDescription>
                  </div>
                  <Badge variant="secondary" className="px-3 py-1 text-sm font-medium">
                    {candidates.length} Candidate{candidates.length !== 1 && 's'}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0">
                <div className="divide-y divide-border">
                  {candidates.map(candidate => (
                    <div key={candidate.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-muted/10 transition-colors">
                      <div className="flex items-start gap-4">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center font-semibold text-primary overflow-hidden shrink-0">
                           {candidate.avatar_url ? (
                              <img src={candidate.avatar_url} alt={candidate.first_name} className="h-full w-full object-cover" />
                           ) : candidate.first_name[0]}
                        </div>
                        <div>
                          <p className="font-semibold text-foreground">{candidate.first_name} {candidate.last_name}</p>
                          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground mt-1">
                            <span>{candidate.email}</span>
                            <span>•</span>
                            <Badge variant={candidate.status === 'Sourced' ? 'outline' : 'secondary'} className="capitalize border-transparent bg-muted/80">{candidate.status.replace(/_/g, ' ')}</Badge>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 w-full md:w-auto mt-2 md:mt-0 shadow-sm border rounded-md px-1 py-1 bg-background/50">
                        {candidate.interview ? (
                            candidate.interview.status === 'Scheduled' ? (
                                <div className="flex items-center gap-2">
                                    <div className="flex flex-col px-3 py-1">
                                        <div className="flex items-center gap-1.5 text-xs text-green-600 dark:text-green-400 font-semibold">
                                            <Video className="h-4 w-4" /> Meeting Confirmed
                                        </div>
                                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                                            <Calendar className="h-3.5 w-3.5" />
                                            {candidate.interview.scheduled_at
                                                ? new Date(candidate.interview.scheduled_at).toLocaleString()
                                                : 'Time TBD'}
                                        </div>
                                    </div>
                                    <Button
                                        size="sm"
                                        onClick={() => window.open(candidate.interview!.meeting_url, '_blank')}
                                        className="gap-1.5 bg-green-600 hover:bg-green-700 text-white"
                                    >
                                        <Video className="h-4 w-4" /> Join
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleOpenInvite(candidate, true)}
                                        className="px-2"
                                        title="Edit invite"
                                    >
                                        Edit
                                    </Button>
                                </div>
                            ) : (
                                <div className="flex items-center gap-2">
                                    <div className="flex items-center gap-2 text-sm p-2 bg-green-500/10 text-green-600 dark:text-green-400 font-medium px-4 rounded">
                                        <Video className="h-4 w-4" />
                                        Link Sent
                                    </div>
                                    <Button 
                                        variant="outline" 
                                        size="sm" 
                                        onClick={() => handleResend(candidate)} 
                                        title="Resend Email Invitation"
                                        className="px-2"
                                    >
                                        <RefreshCw className="h-4 w-4 text-muted-foreground mr-1" />
                                        <span className="text-xs">Resend</span>
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => handleOpenInvite(candidate, true)}
                                        className="px-2 text-xs"
                                        title="Edit cal link"
                                    >
                                        Edit
                                    </Button>
                                </div>
                            )
                        ) : (
                            <Button 
                                onClick={() => handleOpenInvite(candidate)}
                                size="sm" 
                                className="w-full md:w-auto min-w-[120px]"
                            >
                                <Calendar className="mr-2 h-4 w-4" />
                                Schedule Let's Chat
                            </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      </>
      )}

      {activeTab === 'scheduled' && (
      <>
      {loadingScheduled ? (
          <div className="p-12 flex justify-center items-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>
      ) : scheduledCalls.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center text-muted-foreground border-dashed border-2 bg-muted/20">
            <PhoneCall className="h-10 w-10 mb-4 opacity-50" />
            <p>No scheduled calls found for this organization.</p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {scheduledCalls.map(call => (
                <Card key={call.id} className="overflow-hidden hover:shadow-md transition-shadow flex flex-col cursor-pointer" onClick={() => handleOpenDetails(call.candidate?.id, call.job_id)}>
                    <CardHeader className="bg-muted/30 pb-4 border-b">
                        <div className="flex justify-between items-start">
                           <div>
                                <CardTitle className="text-base font-semibold text-foreground line-clamp-1">
                                    {call.candidate?.first_name} {call.candidate?.last_name}
                                </CardTitle>
                                <CardDescription className="line-clamp-1 mt-1 font-medium">{call.job_title}</CardDescription>
                           </div>
                           <Badge variant={call.status === 'Scheduled' ? 'default' : 'secondary'}>{call.status}</Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="p-4 flex flex-col gap-3 flex-1">
                        <div className="flex items-center text-sm text-muted-foreground gap-2">
                           <Calendar className="h-4 w-4" />
                           {call.scheduled_at ? new Date(call.scheduled_at).toLocaleString() : 'Awaiting Booking'}
                        </div>
                        {call.status === 'Scheduled' ? (
                            <div className="mt-auto pt-2">
                                <Button className="w-full gap-2" onClick={(e) => { e.stopPropagation(); window.open(call.meeting_url, '_blank'); }}>
                                    <Video className="h-4 w-4" /> Join Meeting
                                </Button>
                            </div>
                        ) : (
                            <div className="mt-auto pt-2">
                                <Button variant="outline" className="w-full gap-2" disabled>
                                    <Clock className="h-4 w-4" /> Awaiting Booking
                                </Button>
                            </div>
                        )}
                    </CardContent>
                </Card>
            ))}
        </div>
      )}
      </>
      )}

      {activeTab === 'completed' && (
      <>
      {loadingCompleted ? (
        <div className="p-12 flex justify-center items-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>
      ) : completedCalls.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-12 text-center text-muted-foreground border-dashed border-2 bg-muted/20">
            <FileText className="h-10 w-10 mb-4 opacity-50" />
            <p>No completed interviews yet.</p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {completedCalls.map((item: any) => (
              <Card key={item.application_id} className="overflow-hidden hover:shadow-md transition-shadow flex flex-col cursor-pointer" onClick={() => handleOpenDetails(item.candidate?.id, item.job?.id)}>
                <CardHeader className="bg-muted/30 pb-4 border-b">
                  <div className="flex justify-between items-start">
                    <div>
                      <CardTitle className="text-base font-semibold text-foreground line-clamp-1">
                        {item.candidate?.first_name} {item.candidate?.last_name}
                      </CardTitle>
                      <CardDescription className="line-clamp-1 mt-1 font-medium">{item.job?.title}</CardDescription>
                    </div>
                    <Badge variant={item.status === 'Offer Extended' ? 'default' : 'secondary'}>{item.status}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="p-4 flex flex-col gap-3 flex-1">
                  <div className="text-sm text-muted-foreground">AI Score: {item.ai_score || 'N/A'}</div>
                  <div className="text-sm text-muted-foreground">Feedback entries: {(item.feedbacks || []).length}</div>
                  <div className="mt-auto pt-2 space-y-2">
                    <Button variant="outline" className="w-full">Open Candidate Review</Button>
                    {canAdvanceToHire && (
                      <Button className="w-full" onClick={(e) => { e.stopPropagation(); goToHire(item.application_id); }}>
                        Hire
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
        </div>
      )}
      </>
      )}

      {/* Candidate Detail Modal */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="sm:max-w-[760px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Candidate Interview Review</DialogTitle>
            <DialogDescription>
              View candidate profile, AI assessment, interview links, and feedback history.
            </DialogDescription>
          </DialogHeader>

          {detailLoading ? (
            <div className="py-10 flex justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>
          ) : detailError ? (
            <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md p-3">{detailError}</div>
          ) : selectedDetail ? (
            <div className="space-y-6 py-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">Candidate</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1 text-sm">
                    <div className="font-medium">{selectedDetail.candidate?.first_name} {selectedDetail.candidate?.last_name}</div>
                    <div className="text-muted-foreground">{selectedDetail.candidate?.email}</div>
                    {selectedDetail.candidate?.linkedin_url && (
                      <a className="text-primary hover:underline" href={selectedDetail.candidate.linkedin_url} target="_blank" rel="noreferrer">LinkedIn Profile</a>
                    )}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">Application</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1 text-sm">
                    <div><span className="text-muted-foreground">Status:</span> {selectedDetail.application?.status}</div>
                    <div><span className="text-muted-foreground">AI Score:</span> {selectedDetail.application?.ai_score || 'N/A'}</div>
                    <div className="flex flex-col gap-2 pt-1">
                      {selectedDetail.application?.schedule_link && (
                        <a className="text-primary hover:underline" href={selectedDetail.application.schedule_link} target="_blank" rel="noreferrer">Schedule Link</a>
                      )}
                      {selectedDetail.interview?.meeting_url && (
                        <a className="text-primary hover:underline" href={selectedDetail.interview.meeting_url} target="_blank" rel="noreferrer">Meeting Link</a>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">AI Rationale</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{selectedDetail.application?.ai_rationale || 'No AI rationale available yet.'}</p>
                </CardContent>
              </Card>

              {(selectedDetail.application?.status === 'Interview Scheduled' || selectedDetail.interview?.status === 'Scheduled') && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">Mark Interview Completed & Submit Feedback</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Rating</Label>
                      <div className="flex gap-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <button key={s} type="button" onClick={() => setFeedbackRating(s)} className={`p-1 rounded-full ${s <= feedbackRating ? 'text-yellow-500' : 'text-gray-300'}`}>
                            <Star size={20} fill={s <= feedbackRating ? 'currentColor' : 'none'} />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Decision</Label>
                      <Select value={feedbackDecision} onValueChange={setFeedbackDecision}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Strong Hire">Strong Hire</SelectItem>
                          <SelectItem value="Hire">Hire</SelectItem>
                          <SelectItem value="No Hire">No Hire</SelectItem>
                          <SelectItem value="Strong No Hire">Strong No Hire</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Comments</Label>
                      <Textarea value={feedbackComments} onChange={(e) => setFeedbackComments(e.target.value)} rows={4} placeholder="Interview feedback and observations" />
                    </div>
                    <Button onClick={handleSubmitModalFeedback} disabled={submittingFeedback || feedbackRating === 0}>
                      {submittingFeedback ? 'Submitting...' : 'Submit Feedback & Mark Completed'}
                    </Button>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Feedback History</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(selectedDetail.feedbacks || []).length === 0 ? (
                    <p className="text-sm text-muted-foreground">No feedback submitted yet.</p>
                  ) : (
                    (selectedDetail.feedbacks || []).map((f: any) => (
                      <div key={f.id} className="border rounded-md p-3 text-sm">
                        <div className="font-medium">{f.decision || 'Decision N/A'} • Rating: {f.rating || 'N/A'}</div>
                        <div className="text-muted-foreground whitespace-pre-wrap mt-1">{f.comments || 'No comments'}</div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              {canAdvanceToHire && (selectedDetail.application?.status === 'Interview Completed' || selectedDetail.application?.status === 'Offer Extended' || selectedDetail.application?.status === 'Offer Accepted') && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">Next Step</CardTitle>
                    <CardDescription>Proceed to the dedicated hire workspace for offer drafting and sending.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Button onClick={() => goToHire(selectedDetail.application?.id)}>
                      Next: Hire
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDetailOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Invite Modal */}
      <Dialog open={isInviteModalOpen} onOpenChange={setIsInviteModalOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>{isEditInvite ? 'Edit Interview Invite' : 'Schedule Interview'}</DialogTitle>
            <DialogDescription>
              {isEditInvite
                ? `Update the calendar link for ${selectedCandidate?.first_name}. A new email will be sent.`
                : `Send a calendar booking link to ${selectedCandidate?.first_name}.`}
            </DialogDescription>
          </DialogHeader>
          {inviteError && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 text-red-800 dark:text-red-200 px-3 py-2 rounded-md text-sm">
              {inviteError}
            </div>
          )}
          <div className="grid gap-4 py-4">
            <div className="space-y-4">
              <div className="space-y-2">
                  <div className="flex justify-between">
                    <Label>Cal.com Availability Link</Label>
                    {eventTypes.length > 0 && (
                        <button type="button" onClick={() => setIsCustomLink(!isCustomLink)} className="text-xs text-primary hover:underline">
                            {isCustomLink ? "Choose exist event type" : "Use custom link instead"}
                        </button>
                    )}
                  </div>
                  
                  {eventTypes.length > 0 && !isCustomLink ? (
                    <Select value={selectedCalEvent} onValueChange={setSelectedCalEvent}>
                        <SelectTrigger>
                            <SelectValue placeholder="Select Event Type" />
                        </SelectTrigger>
                        <SelectContent>
                            {eventTypes.map((type, idx) => {
                                const username = user?.cal_username && user.cal_username !== 'undefined' ? user.cal_username : 'username';
                                return (
                                    <SelectItem key={idx} value={`https://cal.com/${username}/${type.slug}`}>
                                        {type.title} ({type.length}m)
                                    </SelectItem>
                                );
                            })}
                        </SelectContent>
                    </Select>
                  ) : (
                    <div className="relative flex-1">
                        <Clock className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input 
                        type="url"
                        value={selectedCalEvent}
                        onChange={e => setSelectedCalEvent(e.target.value)}
                        placeholder="https://cal.com/username/event-slug"
                        className="pl-9"
                        />
                    </div>
                  )}
              </div>
            </div>
            <div className="space-y-2 mt-4">
              <Label>Message Note</Label>
              <Textarea 
                value={inviteMessage}
                onChange={e => setInviteMessage(e.target.value)}
                rows={4} 
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsInviteModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSendInvite} disabled={!isValidCalLink(selectedCalEvent)}>
              {isEditInvite ? 'Update & Resend' : 'Send Invitation'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function InterviewsPage() {
  return (
    <Suspense fallback={
      <div className="p-8 flex items-center justify-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    }>
      <InterviewsPageContent />
    </Suspense>
  );
}
