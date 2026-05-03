'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { getCandidatesByOrg, getJobs, searchCandidates, resyncOrgEmbeddings, Job, API_URL, Organization } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SearchInput } from '@/components/ui/SearchInput'; // Import SearchInput
import { CandidateCard } from '@/components/candidates/CandidateCard';
import { Pagination } from '@/components/ui/Pagination';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Briefcase, ArrowRight, Loader2 } from 'lucide-react';
import { InviteModal } from '@/components/candidates/InviteModal';
import { FeedbackModal } from '@/components/candidates/FeedbackModal';

export default function CandidatesPage() {
  const { user, activeOrgId, setActiveOrgId, isLoading: isAuthLoading } = useAuth();
  const [candidates, setCandidates] = useState<any[]>([]);
  const [initialCandidates, setInitialCandidates] = useState<any[]>([]); // Store initial load
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSearching, setIsSearching] = useState(false); // New state for search loading
  const [isResyncing, setIsResyncing] = useState(false);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  
  // Modals
  const [selectedCandidate, setSelectedCandidate] = useState<any>(null);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 9;

  useEffect(() => {
    async function fetchMyOrgs() {
      if (!user?.token) return;
      try {
        const res = await fetch(`${API_URL}/organizations/my-orgs`, {
          headers: { 'Authorization': `Bearer ${user.token}` }
        });
        if (!res.ok) return;

        const orgsData = await res.json();
        setOrganizations(orgsData);

        if (orgsData.length > 0) {
          const activeIsValid = activeOrgId && orgsData.some((org: Organization) => org.id === activeOrgId);
          if (!activeIsValid) {
            setActiveOrgId(orgsData[0].id);
          }
        }
      } catch (e) {
        console.error('Failed to fetch organizations', e);
      }
    }

    if (!isAuthLoading) {
      fetchMyOrgs();
    }
  }, [user, activeOrgId, setActiveOrgId, isAuthLoading]);

  const fetchData = useCallback(async () => {
      if (activeOrgId) {
        setIsLoading(true);
        try {
          const [candsData, jobsList] = await Promise.all([
            getCandidatesByOrg(activeOrgId),
            getJobs(activeOrgId)
          ]);
          
          setCandidates(candsData);
          setInitialCandidates(candsData); // Backup
          
          // Create a map of jobs for easy lookup
          const jobsMap: Record<string, Job> = {};
          jobsList.forEach(j => {
            jobsMap[j.id] = j;
          });
          setJobs(jobsMap);
          
        } catch (error) {
          console.error('Failed to fetch data:', error);
        } finally {
          setIsLoading(false);
        }
      } else if (!isAuthLoading) {
        setIsLoading(false);
      }
  }, [activeOrgId, isAuthLoading]);

  useEffect(() => {
    if (!isAuthLoading) {
        fetchData();
    }
  }, [fetchData, isAuthLoading]);

  // Search Logic
  const handleSearch = useCallback(async (query: string) => {
      if (!activeOrgId) return;
      
      if (!query.trim()) {
          // Reset to initial
          setCandidates(initialCandidates);
          return;
      }
      
      setIsSearching(true);
      try {
          const results = await searchCandidates(query, activeOrgId);
          setCandidates(results);
          setCurrentPage(1); // Reset pagination on search
      } catch (e) {
          console.error("Search error", e);
      } finally {
          setIsSearching(false);
      }
  }, [activeOrgId, initialCandidates]);

  // Modal Handlers
  const handleInvite = (candidate: any) => {
      setSelectedCandidate(candidate);
      setIsInviteOpen(true);
  };

  const handleFeedback = (candidate: any) => {
      setSelectedCandidate(candidate);
      setIsFeedbackOpen(true);
  };

  const handleSuccess = () => {
      fetchData(); // Refresh list
  };

  const handleResync = async () => {
    if (!activeOrgId) return;
    setIsResyncing(true);
    try {
      await resyncOrgEmbeddings(activeOrgId);
      alert('Organization vector resync started in background!');
    } catch (e) {
      console.error(e);
      alert('Resync failed');
    } finally {
      setIsResyncing(false);
    }
  };

  // Pagination Logic
  const totalPages = Math.ceil(candidates.length / itemsPerPage);
  const paginatedCandidates = candidates.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  if (isAuthLoading || (isLoading && activeOrgId)) {
      return (
        <div className="p-8 flex items-center justify-center min-h-[50vh]">
          <div className="flex flex-col items-center gap-4">
             <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
             <p className="text-muted-foreground">Loading candidates...</p>
          </div>
        </div>
      );
  }

  if (!activeOrgId) {
      return (
        <div className="p-8 text-center bg-gray-50 dark:bg-gray-900 rounded-lg border border-dashed border-border m-6">
            <h2 className="text-xl font-bold mb-2">Organization Not Found</h2>
            <p className="text-gray-600 dark:text-gray-400">Please log in to an organization to view candidates.</p>
        </div>
      );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-500">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
           <div className="flex items-center gap-3">
               <h1 className="text-3xl font-bold text-foreground">Candidates</h1>
               <div className="text-sm font-medium bg-primary/10 text-blue-700 dark:text-blue-300 px-3 py-1 rounded-full border border-blue-100 dark:border-blue-900/50 whitespace-nowrap">
                   {isSearching ? <Loader2 size={14} className="animate-spin inline mr-1"/> : null}
                   {isSearching ? 'Searching...' : `Total: ${candidates.length}`}
               </div>
           </div>
           <p className="text-muted-foreground mt-1">
             Manage and track all candidates across your organization.
           </p>
        </div>
        <div className="flex items-center justify-end gap-3 mt-4 md:mt-0 flex-nowrap w-full md:w-auto">
             {organizations.length > 0 && (
               <div className="w-[220px] hidden md:block">
                 <Select value={activeOrgId || ''} onValueChange={setActiveOrgId}>
                   <SelectTrigger className="bg-background">
                     <SelectValue placeholder="Select Organization" />
                   </SelectTrigger>
                   <SelectContent>
                     {organizations.map((org) => (
                       <SelectItem key={org.id} value={org.id}>{org.name}</SelectItem>
                     ))}
                   </SelectContent>
                 </Select>
               </div>
             )}
             <Button variant="outline" onClick={handleResync} disabled={isResyncing} className="whitespace-nowrap flex-shrink-0">
                 {isResyncing ? 'Resyncing...' : 'Resync Vectors'}
            </Button>
             <div className="flex-1 md:flex-none min-w-0">
                 <SearchInput onSearch={handleSearch} placeholder="Search candidates (AI)..." className="w-full md:w-[300px]" />
             </div>
        </div>
      </div>

      {organizations.length > 0 && (
        <div className="md:hidden">
          <Select value={activeOrgId || ''} onValueChange={setActiveOrgId}>
            <SelectTrigger className="bg-background">
              <SelectValue placeholder="Select Organization" />
            </SelectTrigger>
            <SelectContent>
              {organizations.map((org) => (
                <SelectItem key={org.id} value={org.id}>{org.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {candidates.length === 0 ? (
          <Card className="text-center py-20 bg-gray-50 dark:bg-gray-900/50 border-dashed border-2">
            <div className="w-16 h-16 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
                <Briefcase size={32} />
            </div>
            <h3 className="text-lg font-medium text-foreground mb-2">No candidates found</h3>
            <p className="text-muted-foreground mb-6 max-w-sm mx-auto">
                Source candidates from your Job Listings to see them here.
            </p>
            <Link href="/jobs">
                <Button variant="outline">Go to Jobs</Button>
            </Link>
          </Card>
      ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {paginatedCandidates.map((c: any) => {
                    const job = jobs[c.job_id];
                    return (
                        <div key={c.id || c.job_application_id || c.candidate_id} className="group relative h-full">
                             {/* Candidate Card Component */}
                             <CandidateCard 
                                candidate={c} 
                                job={job ? { id: job.id, title: job.title } : undefined} 
                                onInvite={handleInvite}
                                onFeedback={handleFeedback}
                             />
                        </div>
                    );
                })}
            </div>
            
            <Pagination 
                currentPage={currentPage}
                totalPages={totalPages}
                onPageChange={setCurrentPage}
            />
          </>
      )}

      {selectedCandidate && (
          <>
            <InviteModal 
                isOpen={isInviteOpen} 
                onClose={() => setIsInviteOpen(false)} 
                candidateId={selectedCandidate.candidate_id || selectedCandidate.id} 
                candidateName={`${selectedCandidate.first_name} ${selectedCandidate.last_name}`}
              jobTitle={jobs[selectedCandidate.job_id]?.title}
                onInviteSuccess={handleSuccess}
                defaultCalLink={user?.cal_username ? `cal.com/${user.cal_username}` : undefined}
                existingInterview={selectedCandidate.interview ?? null}
            />
            <FeedbackModal 
                isOpen={isFeedbackOpen} 
                onClose={() => setIsFeedbackOpen(false)} 
                candidateId={selectedCandidate.candidate_id || selectedCandidate.id} 
                candidateName={`${selectedCandidate.first_name} ${selectedCandidate.last_name}`}
                jobId={selectedCandidate.job_id}
                onFeedbackSuccess={handleSuccess}
            />
          </>
      )}
    </div>
  );
}
