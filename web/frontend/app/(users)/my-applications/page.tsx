'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { getMyApplications } from '@/lib/api';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Briefcase, Calendar, Clock, Building2, Video, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function CandidateApplicationsPage() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthLoading) {
      if (user?.role?.toLowerCase() === 'candidate' || !user?.role) {
        fetchData();
      } else {
        setLoading(false);
      }
    }
  }, [user, isAuthLoading]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const token = user?.token || undefined;
      const response = await getMyApplications(token);
      notifyStatusChanges(response);
      setData(response);
    } catch (error) {
      console.error('Failed to fetch candidate applications', error);
    } finally {
      setLoading(false);
    }
  };

  const notifyStatusChanges = async (applications: any[]) => {
    if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
      return;
    }

    const previousMapRaw = localStorage.getItem('candidate.application.statuses');
    const previousMap = previousMapRaw ? JSON.parse(previousMapRaw) as Record<string, string> : {};

    const nextMap: Record<string, string> = {};
    const changedStatuses = applications
      .map((app) => {
        const id = String(app.application_id || '');
        const status = String(app.status || 'Applied');
        nextMap[id] = status;
        if (previousMap[id] && previousMap[id] !== status) {
          return {
            title: app.job?.title || 'Your application',
            from: previousMap[id],
            to: status,
          };
        }
        return null;
      })
      .filter(Boolean) as { title: string; from: string; to: string }[];

    localStorage.setItem('candidate.application.statuses', JSON.stringify(nextMap));

    if (!changedStatuses.length) return;

    if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.ready;
      for (const change of changedStatuses.slice(0, 3)) {
        await registration.showNotification('Application update', {
          body: `${change.title}: ${change.from} → ${change.to}`,
          icon: '/pwa-icon.svg',
          badge: '/pwa-icon.svg',
          data: { url: '/my-applications' },
        });
      }
    }
  };

  const shareLink = async (url: string, title: string) => {
    try {
      if (navigator.share) {
        await navigator.share({ title, text: title, url });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
    } catch {}
  };

  if (loading || isAuthLoading) {
    return (
        <div className="p-8 flex justify-center items-center h-[50vh]">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
    );
  }

  if (user && user.role && user.role.toLowerCase() !== 'candidate') {
      return (
          <div className="p-6">
              <h1 className="text-2xl font-bold tracking-tight text-red-500">Access Denied</h1>
              <p className="text-muted-foreground mt-2">You must be logged in as a candidate to view your applications.</p>
          </div>
      );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto p-4 md:p-6 animate-in fade-in duration-500">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Applications</h1>
          <p className="text-muted-foreground pt-1">Track your job applications and upcoming interviews.</p>
        </div>
        <Button variant="outline" onClick={() => router.push('/find-jobs')}>
            Find More Jobs
        </Button>
      </div>

      {data.length === 0 ? (
        <Card className="flex flex-col items-center justify-center p-16 text-center text-muted-foreground border-dashed border-2 mt-8">
            <Briefcase className="h-12 w-12 mb-4 opacity-30" />
            <h3 className="text-lg font-medium text-foreground mb-2">No active applications</h3>
            <p>You haven't applied to any jobs yet. Browse open positions to get started.</p>
            <Button className="mt-6" onClick={() => router.push('/find-jobs')}>
                Explore Jobs
            </Button>
        </Card>
      ) : (
        <div className="grid gap-4 mt-6">
          {data.map((app) => (
            <Card key={app.application_id} className="overflow-hidden hover:shadow-md transition-all duration-200 border-border">
              <CardContent className="p-6">
                {(() => {
                  const normalizedStatus = (app.status || '').toLowerCase();
                  const isInterviewScheduled = normalizedStatus === 'interview scheduled' || app.interview?.status === 'Scheduled';
                  const isInvited = normalizedStatus === 'invited';
                  const scheduleLink = app.schedule_link || app.interview?.meeting_url;

                  return (
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  
                  {/* Job Details */}
                  <div className="space-y-3 flex-1">
                    <div className="flex items-center gap-3 mb-1">
                        <Badge variant="outline" className={
                            normalizedStatus === 'applied' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-none' :
                            isInterviewScheduled ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 border-none' :
                            isInvited ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-none' :
                            normalizedStatus === 'assessment completed' || normalizedStatus === 'assessment pending' ? 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border-none' :
                            normalizedStatus === 'hired' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-none' :
                            normalizedStatus === 'rejected' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-none' :
                            'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300 border-none'
                        }>
                            {isInterviewScheduled ? 'Interview Scheduled' : app.status || 'Applied'}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                            Applied {new Date(app.applied_at).toLocaleDateString()}
                        </span>
                    </div>
                    <div>
                        <h3 className="text-xl font-bold text-foreground">
                            {app.job?.title || 'Unknown Position'}
                        </h3>
                        <div className="flex flex-col text-sm text-muted-foreground mt-2 space-y-1">
                            <span className="flex items-center gap-1.5"><Building2 className="h-4 w-4 opacity-70" /> Hiring Organization</span>
                            <span className="flex items-center gap-1.5"><Clock className="h-4 w-4 opacity-70" /> {app.job?.location || 'Remote'}</span>
                        </div>
                    </div>
                  </div>

                  {/* Interview Status Box */}
                  <div className="lg:min-w-[300px] flex flex-col gap-3">
                    {isInterviewScheduled && app.interview ? (
                        <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <span className="text-sm font-semibold text-primary flex items-center">
                                    <Video className="w-4 h-4 mr-2" /> 
                            Interview Confirmed
                                </span>
                            </div>
                            
                        {app.interview.scheduled_at && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/60 rounded px-3 py-2">
                            <Calendar className="w-4 h-4 shrink-0" />
                            <span>{new Date(app.interview.scheduled_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
                          </div>
                        )}
                        <p className="text-sm text-muted-foreground">Your meeting has been finalized.</p>
                        <Button 
                          onClick={() => window.open(app.interview.meeting_url, '_blank')}
                          className="w-full font-medium shadow-sm"
                        >
                          <Video className="mr-2 h-4 w-4" /> Join Meeting
                        </Button>
                        <Button
                          onClick={() => shareLink(app.interview.meeting_url, `${app.job?.title || 'Interview'} meeting link`)}
                          className="w-full font-medium"
                          variant="outline"
                        >
                          <Share2 className="mr-2 h-4 w-4" /> Share Meeting Link
                        </Button>
                        </div>
                    ) : isInvited && scheduleLink ? (
                      <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-semibold text-primary flex items-center">
                            <Video className="w-4 h-4 mr-2" /> Action Required
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground leading-snug">Please select a time that works best for you using the calendar link below.</p>
                        <Button 
                          onClick={() => window.open(scheduleLink, '_blank')}
                          className="w-full font-medium shadow-sm" 
                          variant="outline"
                        >
                          <Calendar className="mr-2 h-4 w-4" /> Book Time slot
                        </Button>
                        <Button
                          onClick={() => shareLink(scheduleLink, `${app.job?.title || 'Interview'} scheduling link`)}
                          className="w-full font-medium"
                          variant="outline"
                        >
                          <Share2 className="mr-2 h-4 w-4" /> Share Schedule Link
                        </Button>
                      </div>
                    ) : (
                        <div className="bg-muted/50 rounded-lg p-4 text-sm text-muted-foreground border border-border/50 text-center h-full flex flex-col justify-center">
                            <Clock className="w-5 h-5 mx-auto mb-2 opacity-50" />
                        {normalizedStatus === 'applied' || normalizedStatus === 'assessment completed' || normalizedStatus === 'assessment pending'
                          ? 'Application under review. We will contact you if selected for an interview.'
                          : 'Check your email for status updates.'}
                        </div>
                    )}
                  </div>
                </div>
                    );
                  })()}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
