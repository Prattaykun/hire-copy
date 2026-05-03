'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/lib/auth';
import { getJobs, Job, getOrganization, Organization, updateJob, API_URL } from '@/lib/api';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Building, Plus, Briefcase, MapPin, Calendar, Users } from 'lucide-react';

function JobsPageContent() {
  const searchParams = useSearchParams();
  const isMyJobsView = searchParams.get('scope') === 'my';
  const { user, activeOrgId, setActiveOrgId, isLoading: isAuthLoading } = useAuth();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [org, setOrg] = useState<Organization | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [isLoading, setIsLoading] = useState(true);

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
          const activeIsValid = activeOrgId && orgsData.some((item: Organization) => item.id === activeOrgId);
          if (!activeIsValid) {
            setActiveOrgId(orgsData[0].id);
          }
        }
      } catch (error) {
        console.error('Failed to fetch organizations:', error);
      }
    }

    if (!isAuthLoading) {
      fetchMyOrgs();
    }
  }, [user, activeOrgId, setActiveOrgId, isAuthLoading]);

  useEffect(() => {
    async function fetchData() {
      if (activeOrgId) {
        setIsLoading(true);
        try {
          const [jobsData, orgData] = await Promise.all([
            getJobs(activeOrgId, undefined, isMyJobsView ? user?.id : undefined),
            getOrganization(activeOrgId)
          ]);
          setJobs(jobsData);
          setOrg(orgData);
        } catch (error) {
          console.error('Failed to fetch data:', error);
        } finally {
          setIsLoading(false);
        }
      } else if (!isAuthLoading && (!user || !activeOrgId)) {
        setIsLoading(false);
      }
    }

    if (!isAuthLoading) {
      fetchData();
    }
  }, [activeOrgId, isAuthLoading, user, isMyJobsView]);

  const handleToggleStatus = async (jobId: string, currentStatus: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const newStatus = currentStatus === 'Published' ? 'Draft' : 'Published';
      await updateJob(jobId, { status: newStatus, organization_id: activeOrgId ?? undefined });
      setJobs(jobs.map(j => j.id === jobId ? { ...j, status: newStatus } : j));
    } catch (error) {
      console.error('Failed to update status', error);
      alert('Failed to update job status');
    }
  };

  const OrgLogo = ({ logo, name, className }: { logo?: string | null, name?: string | null, className?: string }) => {
      const [error, setError] = useState(false);

      if (logo && !error) {
          return (
              <img 
                  src={logo || undefined} 
                  alt={name || 'Organization Logo'} 
                  className={`object-cover ${className}`} 
                  onError={() => setError(true)}
              />
          );
      }

      return (
          <div className={`flex items-center justify-center bg-blue-100 dark:bg-blue-900/50 text-primary font-bold border border-blue-200 dark:border-blue-800 ${className}`}>
              {name ? name.charAt(0).toUpperCase() : <Briefcase size={20} />}
          </div>
      );
  };

  // Explicit Candidate Route Guard
  if (user?.role === 'candidate') {
      import('next/navigation').then((mod) => {
         mod.redirect('/find-jobs');
      });
      return null;
  }

  if (isAuthLoading || (isLoading && activeOrgId)) {
      return (
        <div className="p-8 flex items-center justify-center min-h-[50vh]">
          <div className="flex flex-col items-center gap-4">
             <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
             <p className="text-muted-foreground">Loading workspace...</p>
          </div>
        </div>
      );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
             <OrgLogo logo={org?.logo} name={org?.name} className="w-10 h-10 rounded-lg text-lg" />
             {org?.name ? `${org.name} ${isMyJobsView ? 'My Jobs' : 'Jobs'}` : (isMyJobsView ? 'My Jobs' : 'Jobs Management')}
          </h1>
          <p className="text-muted-foreground mt-1 ml-1">
            {isMyJobsView ? 'Jobs where you are assigned as the Hiring Manager.' : 'Manage your open positions and sourcing pipelines.'}
          </p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto">
          {organizations.length > 0 && (
            <div className="w-full md:w-[250px]">
              <Select value={activeOrgId || ''} onValueChange={setActiveOrgId}>
                <SelectTrigger className="bg-background">
                  <SelectValue placeholder="Select Organization" />
                </SelectTrigger>
                <SelectContent>
                  {organizations.map((item) => (
                    <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {!isMyJobsView && (
            <Link href="/jobs/new">
              <Button className="shadow-lg hover:shadow-xl transition-all bg-blue-600 hover:bg-blue-700 text-white whitespace-nowrap">
                <Plus size={18} className="mr-2" />
                Create New Job
              </Button>
            </Link>
          )}
        </div>
      </div>
      
      {!activeOrgId ? (
        <Card className="text-center py-16 bg-gray-50 dark:bg-gray-900/50 border-dashed border-2">
          <p className="text-muted-foreground mb-4">Please log in and select an organization to view jobs.</p>
        </Card>
      ) : (
        <>
            {jobs.length === 0 ? (
                <Card className="text-center py-20 bg-gray-50 dark:bg-gray-900/50 border-dashed border-2">
                    <div className="w-16 h-16 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
                        <Briefcase size={32} />
                    </div>
                    <h3 className="text-lg font-medium text-foreground mb-2">
                      {isMyJobsView ? 'No assigned jobs yet' : 'No jobs created yet'}
                    </h3>
                    <p className="text-muted-foreground mb-6 max-w-sm mx-auto">
                      {isMyJobsView ? 'You are not assigned as hiring manager to any jobs in this organization.' : 'Get started by creating your first job post to start sourcing candidates.'}
                    </p>
                    {!isMyJobsView && (
                      <Link href="/jobs/new">
                          <Button variant="outline">Create Job</Button>
                      </Link>
                    )}
                </Card>
            ) : (
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {jobs.map((job) => (
                    <Card key={job.id} className="group relative hover:shadow-lg transition-all duration-300 border-border bg-card overflow-hidden flex flex-col">
                     <Link href={`/jobs/${job.id}`} className="absolute inset-0 z-0" aria-label={`View job ${job.title}`}></Link>
                     
                     <div className="p-6 flex flex-col h-full relative z-10 pointer-events-none">
                        <div className="flex justify-between items-start mb-4">
                            <OrgLogo logo={org?.logo} name={org?.name} className="w-10 h-10 rounded-lg shrink-0" />
                            <button 
                                onClick={(e) => handleToggleStatus(job.id, job.status, e)}
                                className={`pointer-events-auto cursor-pointer inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border transition-opacity hover:opacity-80 ${
                                job.status === 'Published' 
                                ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-900' 
                                : 'bg-gray-50 text-gray-700 border-border dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700'
                            }`}>
                                {job.status}
                            </button>
                        </div>
                        
                        <h3 className="text-xl font-bold text-foreground mb-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                            {job.title}
                        </h3>
                        
                        <p className="text-sm text-muted-foreground mb-6 line-clamp-2 flex-grow">
                            {job.description}
                        </p>
                        
                        <div className="space-y-2 pt-4 border-t border-border mt-auto">
                           <div className="flex items-center text-xs text-muted-foreground">
                              <MapPin size={14} className="mr-2 opacity-70" />
                              {job.location || 'Remote'}
                           </div>
                           <div className="flex items-center text-xs text-muted-foreground">
                              <Calendar size={14} className="mr-2 opacity-70" />
                              Created {new Date(job.created_at || '').toLocaleDateString()}
                           </div>
                             <div className="flex items-center text-xs text-muted-foreground">
                              <Users size={14} className="mr-2 opacity-70" />
                              {job.department_id ? 'Has Department' : 'General'}
                           </div>
                        </div>
                     </div>
                    </Card>
                ))}
                </div>
            )}
        </>
      )}
    </div>
  );
}

export default function JobsPage() {
  return (
    <Suspense fallback={
      <div className="flex justify-center items-center py-20 min-h-[50vh]">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    }>
      <JobsPageContent />
    </Suspense>
  );
}
