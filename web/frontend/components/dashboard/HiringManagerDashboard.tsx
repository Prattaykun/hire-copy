'use client';

import React, { useState, useEffect } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import Link from 'next/link';
import { CalendarClock, Target, Briefcase } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { getJobs, getCandidatesByOrg, getScheduledInterviewsOrg, Candidate, Job } from '@/lib/api';

type DashboardCandidate = Candidate & { job_id?: string; job_application_id?: string };
type DashboardInterview = {
  id: string;
  job_id?: string;
  interviewer_id: string;
  scheduled_at?: string;
  status: string;
  candidate?: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
  };
  job_title?: string;
};

export default function HiringManagerDashboard() {
  const { user, activeOrgId } = useAuth();
  const [myJobs, setMyJobs] = useState<Job[]>([]);
  const [candidates, setCandidates] = useState<DashboardCandidate[]>([]);
  const [upcomingInterviews, setUpcomingInterviews] = useState<DashboardInterview[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      if (!activeOrgId || !user?.id) {
        setIsLoading(false);
        return;
      }
      
      try {
        setIsLoading(true);
        
        const [jobsData, orgCandidates, scheduledInterviews] = await Promise.all([
          getJobs(activeOrgId, undefined, user.id),
          getCandidatesByOrg(activeOrgId),
          getScheduledInterviewsOrg(activeOrgId, user.token, undefined, user.id),
        ]);

        setMyJobs(jobsData);

        const myJobIds = new Set(jobsData.map((job) => job.id));
        const filteredCandidates = (orgCandidates || [])
          .filter((candidate: DashboardCandidate) => candidate.job_id && myJobIds.has(candidate.job_id))
          .slice(0, 3);
        setCandidates(filteredCandidates);

        const filteredInterviews = (scheduledInterviews || [])
          .filter((interview: DashboardInterview) => interview.interviewer_id === user.id)
          .slice(0, 3);
        setUpcomingInterviews(filteredInterviews);
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setIsLoading(false);
      }
    }

    fetchData();
  }, [activeOrgId, user?.id]);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100">Hiring Manager Action Center</h2>
        <Link href="/jobs?scope=my"><Button variant="outline">View My Jobs</Button></Link>
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Candidates to Review */}
          <Card className="p-6 border-blue-200 dark:border-blue-900/50 bg-blue-50/30 dark:bg-blue-900/10 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Target className="text-blue-500" />
                <h3 className="text-lg font-semibold dark:text-white">Candidates to Review</h3>
              </div>
              <Link href="/jobs?scope=my"><Button size="sm" variant="ghost">View All</Button></Link>
            </div>
            <div className="space-y-4">
              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground">Loading candidates...</div>
              ) : candidates.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">No candidates to review</div>
              ) : (
                candidates.map((candidate) => {
                  const jobTitle = myJobs.find((job) => job.id === candidate.job_id)?.title || 'Assigned Job';
                  return (
                  <div key={candidate.job_application_id || candidate.id} className="p-4 bg-card border dark:border-gray-700 rounded-lg flex items-center justify-between gap-4">
                    <div>
                      <h4 className="font-semibold text-foreground">
                        {candidate.first_name} {candidate.last_name}
                      </h4>
                      <p className="text-sm text-muted-foreground">
                        {jobTitle} • Status: {candidate.status}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        AI Score: {candidate.ai_score || 'N/A'}
                      </p>
                    </div>
                    <Link href="/jobs?scope=my">
                      <Button size="sm">Review Profile</Button>
                    </Link>
                  </div>
                )})
              )}
            </div>
          </Card>

          {/* My Active Assignments */}
          <Card className="p-6 border-border shadow-sm">
            <div className="flex items-center gap-3 mb-4">
              <Briefcase className="text-muted-foreground" />
              <h3 className="text-lg font-semibold dark:text-white">My Active Assignments</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left text-muted-foreground">
                <thead className="text-xs text-gray-700 uppercase bg-gray-50 dark:bg-gray-800 dark:text-gray-400 rounded-md">
                  <tr>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Openings</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-3 text-center text-muted-foreground">Loading jobs...</td>
                    </tr>
                  ) : myJobs.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-3 text-center text-muted-foreground">No active assignments</td>
                    </tr>
                  ) : (
                    myJobs.slice(0, 3).map((job) => (
                      <tr key={job.id} className="border-b dark:border-gray-700">
                        <td className="px-4 py-3 font-medium text-foreground">{job.title}</td>
                        <td className="px-4 py-3">{job.opening_count || 1}</td>
                        <td className="px-4 py-3 text-right">
                          <span className="text-green-600 font-medium capitalize">{job.status}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* Upcoming Interviews */}
        <div className="space-y-6">
          <Card className="p-6 border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/30 dark:bg-indigo-900/10 shadow-sm h-full">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <CalendarClock className="text-indigo-500" />
                <h3 className="text-lg font-semibold dark:text-white">Upcoming Interviews</h3>
              </div>
              <Link href="/interviews?panel=me"><Button size="sm" variant="ghost">View All</Button></Link>
            </div>
            <div className="space-y-3">
              {isLoading ? (
                <div className="text-center py-8 text-muted-foreground text-sm">Loading interviews...</div>
              ) : upcomingInterviews.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  No upcoming interviews scheduled
                  <div className="mt-4">
                    <Link href="/interviews?panel=me"><Button variant="outline" size="sm">View Schedule</Button></Link>
                  </div>
                </div>
              ) : (
                upcomingInterviews.map((interview) => (
                  <div key={interview.id} className="p-3 bg-card border dark:border-gray-700 rounded text-sm">
                    <p className="font-medium text-foreground">
                      {interview.candidate?.first_name} {interview.candidate?.last_name}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">{interview.job_title || 'Scheduled Interview'}</p>
                    <p className="text-xs text-muted-foreground truncate">{interview.candidate?.email}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {interview.scheduled_at ? new Date(interview.scheduled_at).toLocaleString() : 'Awaiting Booking'}
                    </p>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

// Inline Briefcase component removed - now importing from lucide-react
