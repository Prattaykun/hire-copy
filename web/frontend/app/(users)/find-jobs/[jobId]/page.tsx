'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getJobById, Job, applyToJob } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { MapPin, Building, Calendar, DollarSign, Clock, ArrowLeft, Send, Share2 } from 'lucide-react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';

export default function CandidateJobDetailsPage() {
  const { jobId } = useParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();
  
  const [job, setJob] = useState<Job | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(false);
  const [shareLabel, setShareLabel] = useState('Share');

  useEffect(() => {
    if (jobId) {
      fetchJobDetails(jobId as string);
    }
  }, [jobId]);

  const fetchJobDetails = async (id: string) => {
    try {
      setLoading(true);
      const data = await getJobById(undefined, id);
      setJob(data);
    } catch (err: any) {
      console.error(err);
      setError('Failed to load job details. The job may no longer be available.');
    } finally {
      setLoading(false);
    }
  };

  const handleApply = async () => {
    if (!user) {
        router.push('/login?returnUrl=/find-jobs/' + jobId);
        return;
    }
    
    setApplying(true);
    try {
        const result = await applyToJob(jobId as string, user.token);
        setApplied(true);
        setApplying(false);

        if (result.has_screening_questions && result.application_id) {
            // Redirect to screening exam
            setTimeout(() => {
                router.push(`/find-jobs/${jobId}/assessment?app_id=${result.application_id}`);
            }, 800);
        } else {
            setTimeout(() => {
                router.push('/my-applications');
            }, 1500);
        }
    } catch (e: any) {
        console.error("Application failed", e);
        setError(e.message || "Failed to submit application. You may have already applied.");
        setApplying(false);
    }
  };

  const handleShare = async () => {
    if (!job) return;
    const shareUrl = window.location.href;
    const payload = {
      title: job.title,
      text: `${job.title} at ${job.organization?.name || 'Hiring Assistant'}`,
      url: shareUrl,
    };

    try {
      if (navigator.share) {
        await navigator.share(payload);
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setShareLabel('Link Copied');
        window.setTimeout(() => setShareLabel('Share'), 1500);
      }
    } catch {}
  };

  if (loading || isAuthLoading) {
    return (
      <div className="p-8 flex justify-center items-center min-h-[50vh]">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="p-8 max-w-4xl mx-auto text-center mt-20">
        <h2 className="text-2xl font-bold mb-4">{error || 'Job Not Found'}</h2>
        <Button onClick={() => router.push('/find-jobs')} variant="outline">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Jobs
        </Button>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-8 animate-in fade-in duration-500">
      <div className="flex items-center gap-2 mb-6">
          <Button variant="ghost" size="sm" onClick={() => router.push('/find-jobs')} className="text-muted-foreground hover:text-foreground">
             <ArrowLeft className="mr-2 h-4 w-4" /> Back to all jobs
          </Button>
      </div>

      <Card className="p-8 border-border bg-card">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 mb-8">
            <div className="flex gap-6">
                <div className="flex items-center justify-center w-16 h-16 bg-primary/10 text-primary rounded-xl shrink-0 overflow-hidden text-2xl font-bold">
                    {job.organization?.logo_url ? (
                        <img src={job.organization.logo_url} alt={job.organization?.name || 'Company'} className="w-full h-full object-cover" />
                    ) : (
                        <Building size={32} />
                    )}
                </div>
                <div>
                    <h1 className="text-3xl font-bold text-foreground line-clamp-2">{job.title}</h1>
                    <div className="text-lg font-medium text-blue-600 dark:text-blue-400 mt-1">
                        {job.organization?.name || 'Unknown Organization'}
                    </div>
                    <div className="flex flex-wrap items-center gap-4 mt-3 text-muted-foreground text-sm">
                        <span className="flex items-center"><MapPin size={16} className="mr-1.5 opacity-70" /> {job.location || 'Remote'}</span>
                        <span className="flex items-center"><Clock size={16} className="mr-1.5 opacity-70" /> Full-time</span>
                        {job.salary_min && (
                            <span className="flex items-center">
                                <DollarSign size={16} className="mr-1 opacity-70" />
                                {job.salary_min.toLocaleString()} {job.salary_max ? `- ${job.salary_max.toLocaleString()}` : '+'} {job.salary_currency || 'USD'} {job.pay_period === 'Monthly' ? '/mo' : '/yr'}
                            </span>
                        )}
                    </div>
                </div>
            </div>
            <div className="shrink-0 flex flex-col gap-3 w-full md:w-auto mt-4 md:mt-0">
               <Button variant="outline" className="w-full md:w-48" onClick={handleShare}>
                 <Share2 className="mr-2 h-4 w-4" /> {shareLabel}
               </Button>
               {applied ? (
                   <Button className="w-full md:w-48 bg-green-600 hover:bg-green-700 text-white" disabled>
                       <Send className="mr-2 h-4 w-4" /> {job.screening_questions?.length ? 'Starting Assessment...' : 'Application Sent'}
                   </Button>
               ) : (
                   <Button className="w-full md:w-48 shadow-sm" onClick={handleApply} disabled={applying}>
                       {applying ? 'Submitting...' : 'Apply Now'}
                   </Button>
               )}
               <p className="text-xs text-center text-muted-foreground">
                   {new Date(job.created_at || Date.now()).toLocaleDateString() === new Date().toLocaleDateString() ? 'Posted today' : `Posted on ${new Date(job.created_at || '').toLocaleDateString()}`}
               </p>
            </div>
        </div>

        {/* Skills */}
        {job.skills && job.skills.length > 0 && (
            <div className="mb-8 pt-6 border-t border-border">
                <h3 className="text-lg font-semibold mb-3">Required Skills</h3>
                <div className="flex flex-wrap gap-2">
                    {job.skills.map(skill => (
                        <Badge key={skill} variant="secondary" className="px-3 py-1 font-medium">{skill}</Badge>
                    ))}
                </div>
            </div>
        )}

        <div className="space-y-6 pt-6 border-t border-border">
            <h3 className="text-lg font-semibold">About the Role</h3>
            <div className="prose dark:prose-invert max-w-none text-muted-foreground leading-relaxed">
                <ReactMarkdown>{job.description || "No description provided."}</ReactMarkdown>
            </div>
        </div>

      </Card>
    </div>
  );
}
