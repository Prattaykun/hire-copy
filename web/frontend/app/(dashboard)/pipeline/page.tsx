'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { useRouter } from 'next/navigation';
import { getOrgPipeline, getCandidatesByOrg, PipelineEntry, API_URL, Organization } from '@/lib/api';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Briefcase, Users, TrendingUp, ChevronRight, X } from 'lucide-react';

const STAGES = [
  'Sourced',
  'Applied',
  'Assessment Pending',
  'Assessment Completed',
  'Invited',
  'Interview Scheduled',
  'Interview Completed',
  'Offer Extended',
  'Offer Accepted',
  'Rejected',
];

const STAGE_COLORS: Record<string, string> = {
  'Sourced': 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300',
  'Applied': 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300',
  'Assessment Pending': 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-300',
  'Assessment Completed': 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300',
  'Invited': 'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300',
  'Interview Scheduled': 'bg-indigo-100 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300',
  'Interview Completed': 'bg-cyan-100 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-300',
  'Offer Extended': 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300',
  'Offer Accepted': 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300',
  'Rejected': 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-300',
};

const BAR_COLORS: Record<string, string> = {
  'Sourced': 'bg-gray-400',
  'Applied': 'bg-blue-500',
  'Assessment Pending': 'bg-yellow-500',
  'Assessment Completed': 'bg-amber-500',
  'Invited': 'bg-purple-500',
  'Interview Scheduled': 'bg-indigo-500',
  'Interview Completed': 'bg-cyan-500',
  'Offer Extended': 'bg-orange-500',
  'Offer Accepted': 'bg-green-500',
  'Rejected': 'bg-red-500',
};

interface SidePanelProps {
  jobTitle: string;
  stage: string;
  candidates: any[];
  onClose: () => void;
}

function CandidateSidePanel({ jobTitle, stage, candidates, onClose }: SidePanelProps) {
  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div className="flex-1 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      {/* Panel */}
      <div className="w-full max-w-md bg-background border-l border-border flex flex-col shadow-2xl animate-in slide-in-from-right duration-300">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h3 className="font-semibold text-foreground text-lg">{stage}</h3>
            <p className="text-sm text-muted-foreground truncate mt-0.5">{jobTitle}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-muted text-muted-foreground transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {candidates.length === 0 ? (
            <div className="py-16 text-center text-muted-foreground text-sm">
              No candidates at this stage.
            </div>
          ) : (
            candidates.map((c: any) => (
              <div key={c.id || c.candidate_id} className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card hover:bg-accent transition-colors">
                <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-700 dark:text-blue-300 font-bold text-sm shrink-0">
                  {(c.first_name || 'C').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">
                    {c.first_name} {c.last_name}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">{c.email}</p>
                </div>
                {c.ai_score && (
                  <span className="ml-auto shrink-0 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-xs font-medium">
                    {c.ai_score}%
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default function PipelinePage() {
  const { user, activeOrgId, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();

  const [pipeline, setPipeline] = useState<PipelineEntry[]>([]);
  const [allCandidates, setAllCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [selectedStage, setSelectedStage] = useState<{ jobTitle: string; stage: string; candidates: any[] } | null>(null);

  const isAdmin = user?.role === 'Super Admin' || user?.role === 'Org Admin';
  const isHR = user?.role === 'HR Head' || user?.role === 'HR Manager';

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user || (!isAdmin && !isHR)) {
      router.replace('/');
      return;
    }

    async function fetchMyOrgs() {
      setLoading(true);
      try {
        const res = await fetch(`${API_URL}/organizations/my-orgs`, {
          headers: { 'Authorization': `Bearer ${user?.token}` }
        });
        if (!res.ok) {
          setOrganizations([]);
          setSelectedOrgId(null);
          return;
        }

        const orgsData: Organization[] = await res.json();
        setOrganizations(orgsData);

        if (orgsData.length === 0) {
          setSelectedOrgId(null);
          return;
        }

        const activeInList = activeOrgId && orgsData.some(org => org.id === activeOrgId);
        if (activeInList) {
          setSelectedOrgId(activeOrgId);
        } else {
          setSelectedOrgId(prev => {
            if (prev && orgsData.some(org => org.id === prev)) return prev;
            return orgsData[0].id;
          });
        }
      } catch (e) {
        console.error('Failed to fetch organizations', e);
        setOrganizations([]);
        setSelectedOrgId(null);
      } finally {
        setLoading(false);
      }
    }

    fetchMyOrgs();
  }, [user, isAuthLoading, isAdmin, isHR, router, activeOrgId]);

  useEffect(() => {
    if (!selectedOrgId) {
      setPipeline([]);
      setAllCandidates([]);
      return;
    }

    async function load() {
      setLoading(true);
      try {
        // Since selectedOrgId is truthy here, we know it's a string,
        // but TypeScript might still think it's string | null because of state typing.
        // We'll pass it as a string explicitly.
        const [pipelineData, candidatesData] = await Promise.all([
          getOrgPipeline(selectedOrgId as string, user?.token),
          getCandidatesByOrg(selectedOrgId as string),
        ]);
        setPipeline(pipelineData);
        setAllCandidates(candidatesData);
      } catch (e) {
        console.error('Failed to load pipeline', e);
        setPipeline([]);
        setAllCandidates([]);
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [selectedOrgId, user?.token]);

  const handleStageClick = (entry: PipelineEntry, stage: string) => {
    const count = entry.funnel[stage] || 0;
    if (count === 0) return;
    const filtered = allCandidates.filter(
      (c: any) => c.job_id === entry.job.id && c.status === stage
    );
    setSelectedStage({ jobTitle: entry.job.title, stage, candidates: filtered });
  };

  // Summary stats
  const totalCandidates = pipeline.reduce((s, e) => s + e.total, 0);
  const activeJobs = pipeline.filter(e => e.job.status === 'Published').length;
  const offers = pipeline.reduce((s, e) => s + (e.funnel['Offer Extended'] || 0) + (e.funnel['Offer Accepted'] || 0), 0);

  if (loading || isAuthLoading) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-muted-foreground">Loading pipeline...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8 animate-in fade-in duration-500">
      {/* Page Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground mb-1 flex items-center gap-2">
          <TrendingUp className="w-7 h-7 text-primary" />
          Pipeline Monitor
        </h1>
        <p className="text-muted-foreground text-sm">Track candidate progress across all open roles.</p>
      </div>

      {organizations.length > 0 && (
        <div className="w-full sm:w-[320px]">
          <Select value={selectedOrgId || ''} onValueChange={setSelectedOrgId}>
            <SelectTrigger className="bg-background">
              <SelectValue placeholder="Select Organization" />
            </SelectTrigger>
            <SelectContent>
              {organizations.map(org => (
                <SelectItem key={org.id} value={org.id}>{org.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Active Jobs', value: activeJobs, icon: Briefcase, color: 'text-blue-600' },
          { label: 'Total Candidates', value: totalCandidates, icon: Users, color: 'text-violet-600' },
          { label: 'Offers Out', value: offers, icon: TrendingUp, color: 'text-green-600' },
        ].map(card => (
          <div key={card.label} className="bg-card border border-border rounded-xl p-5 flex items-center gap-4 shadow-sm">
            <div className={`p-3 rounded-xl bg-gray-100 dark:bg-gray-800 ${card.color}`}>
              <card.icon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-2xl font-bold text-foreground">{card.value}</p>
              <p className="text-sm text-muted-foreground">{card.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Pipeline Table */}
      {!selectedOrgId ? (
        <div className="py-20 text-center border-2 border-dashed border-border rounded-xl text-muted-foreground">
          You are not part of any organization yet.
        </div>
      ) : pipeline.length === 0 ? (
        <div className="py-20 text-center border-2 border-dashed border-border rounded-xl text-muted-foreground">
          No jobs or candidates in the pipeline yet.
        </div>
      ) : (
        <div className="space-y-4">
          {pipeline.map(entry => {
            const maxCount = Math.max(...STAGES.map(s => entry.funnel[s] || 0), 1);
            const activeStages = STAGES.filter(s => (entry.funnel[s] || 0) > 0);
            return (
              <div key={entry.job.id} className="bg-card border border-border rounded-xl shadow-sm overflow-hidden">
                {/* Job header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/20 shrink-0">
                      <Briefcase className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-foreground truncate">{entry.job.title}</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {entry.job.location || 'Remote'} · {entry.job.work_arrangement}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${
                      entry.job.status === 'Published'
                        ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-900'
                        : 'bg-gray-50 text-gray-600 border-border dark:bg-gray-800 dark:text-gray-400'
                    }`}>
                      {entry.job.status}
                    </span>
                    <span className="text-sm text-muted-foreground font-medium">{entry.total} total</span>
                  </div>
                </div>

                {/* Funnel bars */}
                <div className="px-5 py-4">
                  {activeStages.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-2">No candidates yet.</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                      {STAGES.filter(s => (entry.funnel[s] || 0) > 0 || activeStages.length < 5).map(stage => {
                        const count = entry.funnel[stage] || 0;
                        const pct = Math.round((count / maxCount) * 100);
                        return (
                          <button
                            key={stage}
                            onClick={() => handleStageClick(entry, stage)}
                            disabled={count === 0}
                            className={`group flex flex-col gap-1.5 p-3 rounded-lg border transition-all text-left
                              ${count > 0
                                ? 'border-border hover:border-blue-400 hover:shadow-sm cursor-pointer'
                                : 'border-dashed border-border opacity-40 cursor-default'}
                            `}
                          >
                            <div className="flex items-center justify-between">
                              <span className={`text-xs font-medium px-1.5 py-0.5 rounded ${STAGE_COLORS[stage] || 'bg-gray-100 text-gray-600'}`}>
                                {count}
                              </span>
                              {count > 0 && <ChevronRight className="w-3 h-3 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />}
                            </div>
                            {/* Mini bar */}
                            <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${BAR_COLORS[stage] || 'bg-gray-400'}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <p className="text-xs text-muted-foreground leading-tight">{stage}</p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Side Panel */}
      {selectedStage && (
        <CandidateSidePanel
          jobTitle={selectedStage.jobTitle}
          stage={selectedStage.stage}
          candidates={selectedStage.candidates}
          onClose={() => setSelectedStage(null)}
        />
      )}
    </div>
  );
}
