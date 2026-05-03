'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { SearchInput } from '@/components/ui/SearchInput';
import { CandidateCard } from '@/components/candidates/CandidateCard';
import {
  getJobById, sourceCandidates, getCandidates, searchCandidates, getDepartments,
  updateJob, resyncJobEmbeddings, getTeam, generateScreeningQuestions,
  Department, User,
} from '@/lib/api';
import { Pagination } from '@/components/ui/Pagination';
import ReactMarkdown from 'react-markdown';
import { Building, MapPin, Clock, ArrowLeft, Sparkles, Trash2, Plus, CheckSquare, Square, Save, Users, Pencil } from 'lucide-react';
import Link from 'next/link';

type Tab = 'overview' | 'screening' | 'team' | 'candidates';

const QUESTION_TYPES = [
  { label: 'Text', value: 'text' },
  { label: 'Yes / No', value: 'yes_no' },
  { label: 'Multiple Choice', value: 'multiple_choice' },
  { label: 'Scale (1–10)', value: 'scale' },
];

export default function JobDashboard() {
  const params = useParams();
  const jobId = params.id as string;
  const { user } = useAuth();

  const [job, setJob] = useState<any>(null);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [teamMembers, setTeamMembers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourcing, setSourcing] = useState(false);
  const [sourceTargetLimit, setSourceTargetLimit] = useState(10);
  const [isResyncing, setIsResyncing] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('overview');

  // Screening state
  const [questions, setQuestions] = useState<any[]>([]);
  const [generatingQs, setGeneratingQs] = useState(false);
  const [savingQs, setSavingQs] = useState(false);
  const [qsDirty, setQsDirty] = useState(false);
  const [newQuestion, setNewQuestion] = useState({ question: '', type: 'text', required: true });
  const [showAddQuestion, setShowAddQuestion] = useState(false);

  // Overview edit state
  const [editingOverview, setEditingOverview] = useState(false);
  const [savingOverview, setSavingOverview] = useState(false);
  const [overviewDraft, setOverviewDraft] = useState<any>({});

  // Team state
  const [editingTeam, setEditingTeam] = useState(false);
  const [savingTeam, setSavingTeam] = useState(false);
  const [selectedHM, setSelectedHM] = useState('');
  const [selectedPanel, setSelectedPanel] = useState<string[]>([]);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 9;

  useEffect(() => {
    async function fetchData() {
      try {
        const foundJob = await getJobById(undefined, jobId);
        setJob(foundJob);
        setQuestions(foundJob?.screening_questions || []);
        setSelectedHM(foundJob?.hiring_manager_id || '');
        setSelectedPanel(foundJob?.interview_panel || []);

        if (foundJob?.organization_id) {
          try {
            const [depts, team] = await Promise.all([
              getDepartments(foundJob.organization_id),
              getTeam(foundJob.organization_id),
            ]);
            setDepartments(depts);
            setTeamMembers(team);
          } catch (e) {
            console.error('Failed to fetch org data', e);
          }
        }

        const cands = await getCandidates(jobId);
        setCandidates(cands);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [jobId]);

  const loadCandidates = useCallback(() => {
    getCandidates(jobId).then(setCandidates).catch(console.error);
  }, [jobId]);

  const handleSearch = useCallback((q: string) => {
    if (!q.trim()) {
      loadCandidates();
    } else {
      if (!job?.organization_id) return;
      searchCandidates(q, job.organization_id, jobId).then(setCandidates);
    }
  }, [job?.organization_id, loadCandidates, jobId]);

  const handleSource = async () => {
    setSourcing(true);
    try {
      await sourceCandidates(jobId, {
        target_accepted_candidates: sourceTargetLimit,
      });
      loadCandidates();
    } catch {
      alert('Sourcing failed');
    } finally {
      setSourcing(false);
    }
  };

  const getDepartmentName = (id?: string) => {
    if (!id) return 'General';
    const dept = departments.find(d => d.id === id);
    return dept ? dept.name : 'Unknown Dept';
  };

  const getUserName = (id?: string) => {
    if (!id) return '—';
    const u = teamMembers.find(m => m.id === id);
    return u ? u.name : id;
  };

  const handleTogglePublish = async () => {
    try {
      const newStatus = job.status === 'Published' ? 'Draft' : 'Published';
      await updateJob(job.id, { status: newStatus }, user?.token);
      setJob({ ...job, status: newStatus });
    } catch (e: any) {
      if (e.message === 'Session expired') return;
      alert('Failed to update job status');
    }
  };

  const handleResync = async () => {
    setIsResyncing(true);
    try {
      await resyncJobEmbeddings(jobId);
      alert('Vector resync started in background!');
    } catch {
      alert('Resync failed');
    } finally {
      setIsResyncing(false);
    }
  };

  // ── Overview helpers ───────────────────────────────────────────────
  const handleStartEditOverview = () => {
    setOverviewDraft({
      title: job.title || '',
      description: job.description || '',
      location: job.location || '',
      work_arrangement: job.work_arrangement || '',
      department_id: job.department_id || '',
      salary_min: job.salary_min ?? '',
      salary_max: job.salary_max ?? '',
      salary_currency: job.salary_currency || '',
      pay_period: job.pay_period || '',
      opening_count: job.opening_count ?? '',
      hiring_manager_id: job.hiring_manager_id || '',
      interview_panel: job.interview_panel || [],
    });
    setEditingOverview(true);
  };

  const handleSaveOverview = async () => {
    setSavingOverview(true);
    try {
      const updated = await updateJob(jobId, {
        title: overviewDraft.title,
        description: overviewDraft.description,
        location: overviewDraft.location,
        work_arrangement: overviewDraft.work_arrangement,
        department_id: overviewDraft.department_id || null,
        salary_min: overviewDraft.salary_min !== '' ? Number(overviewDraft.salary_min) : undefined,
        salary_max: overviewDraft.salary_max !== '' ? Number(overviewDraft.salary_max) : undefined,
        salary_currency: overviewDraft.salary_currency,
        pay_period: overviewDraft.pay_period,
        opening_count: overviewDraft.opening_count !== '' ? Number(overviewDraft.opening_count) : undefined,
        hiring_manager_id: overviewDraft.hiring_manager_id || null,
        interview_panel: overviewDraft.interview_panel || [],
      }, user?.token);
      setJob(updated);
      setEditingOverview(false);
    } catch {
      alert('Failed to save job details.');
    } finally {
      setSavingOverview(false);
    }
  };

  // ── Screening helpers ──────────────────────────────────────────────
  const handleGenerateQuestions = async () => {
    setGeneratingQs(true);
    try {
      const generated = await generateScreeningQuestions(jobId, 7, user?.token);
      setQuestions(generated);
      setQsDirty(true);
    } catch {
      alert('Failed to generate questions. Please try again.');
    } finally {
      setGeneratingQs(false);
    }
  };

  const handleAddQuestion = () => {
    if (!newQuestion.question.trim()) return;
    const q = { id: `q${Date.now()}`, ...newQuestion };
    setQuestions(prev => [...prev, q]);
    setNewQuestion({ question: '', type: 'text', required: true });
    setShowAddQuestion(false);
    setQsDirty(true);
  };

  const handleRemoveQuestion = (id: string) => {
    setQuestions(prev => prev.filter((q: any) => q.id !== id));
    setQsDirty(true);
  };

  const handleSaveQuestions = async () => {
    setSavingQs(true);
    try {
      const updated = await updateJob(jobId, { screening_questions: questions }, user?.token);
      setJob(updated);
      setQsDirty(false);
    } catch {
      alert('Failed to save screening questions.');
    } finally {
      setSavingQs(false);
    }
  };

  // ── Team helpers ───────────────────────────────────────────────────
  const togglePanel = (id: string) => {
    setSelectedPanel(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleSaveTeam = async () => {
    setSavingTeam(true);
    try {
      const updated = await updateJob(jobId, { hiring_manager_id: selectedHM as any, interview_panel: selectedPanel }, user?.token);
      setJob(updated);
      setEditingTeam(false);
    } catch {
      alert('Failed to save team.');
    } finally {
      setSavingTeam(false);
    }
  };

  // Pagination
  const totalPages = Math.ceil(candidates.length / itemsPerPage);
  const paginatedCandidates = candidates.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  if (loading || !job) {
    return (
      <div className="p-8 flex items-center justify-center min-h-[50vh]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-muted-foreground">Loading job details...</p>
        </div>
      </div>
    );
  }

  const normalizedRole = (user?.role || '').toLowerCase();
  const canEditJob = ['super admin', 'hr head', 'hr manager'].includes(normalizedRole);

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'screening', label: 'Screening', badge: questions.length || undefined },
    { id: 'team', label: 'Team' },
    { id: 'candidates', label: 'Candidates', badge: candidates.length },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-500">
      {/* Header */}
      <div>
        <Link href="/jobs" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground dark:hover:text-gray-200 mb-4 transition-colors">
          <ArrowLeft size={16} className="mr-1" /> Back to Jobs
        </Link>
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-foreground mb-2">{job.title}</h1>
            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1"><Building size={14} /> {getDepartmentName(job.department_id)}</span>
              <span className="flex items-center gap-1"><MapPin size={14} /> {job.location || 'Remote'}</span>
              <span className="flex items-center gap-1"><Clock size={14} /> {job.work_arrangement}</span>
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${
                job.status === 'Published'
                  ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-900'
                  : 'bg-gray-50 text-gray-700 border-border dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700'
              }`}>
                {job.status}
              </span>
            </div>
          </div>
          {canEditJob && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={handleResync} disabled={isResyncing}>
                {isResyncing ? 'Resyncing...' : 'Resync Vectors'}
              </Button>
              <Button
                variant={job.status === 'Published' ? 'default' : 'secondary'}
                onClick={handleTogglePublish}
              >
                {job.status === 'Published' ? 'Unpublish' : 'Publish'}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border mb-6 gap-1">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`px-4 py-2 font-medium text-sm transition-colors relative flex items-center gap-1.5 ${
              activeTab === tab.id
                ? 'text-primary'
                : 'text-muted-foreground hover:text-gray-700 dark:hover:text-gray-200'
            }`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
            {tab.badge !== undefined && (
              <span className="px-1.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-xs">{tab.badge}</span>
            )}
            {activeTab === tab.id && (
              <span className="absolute bottom-0 left-0 w-full h-0.5 bg-blue-600 dark:bg-blue-400 rounded-t-full" />
            )}
          </button>
        ))}
      </div>

      {/* ── Overview Tab ────────────────────────────────────────── */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-2 space-y-6">
            <section className="bg-card p-6 rounded-xl shadow-sm border border-border">
              <h3 className="font-bold text-lg mb-4 text-foreground">Description</h3>
              {editingOverview ? (
                <textarea
                  className="w-full p-3 border rounded-lg text-sm border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[260px] resize-y"
                  value={overviewDraft.description}
                  onChange={(e) => setOverviewDraft((p: any) => ({ ...p, description: e.target.value }))}
                  placeholder="Job description..."
                />
              ) : (
                <div className="prose prose-sm max-w-none dark:prose-invert">
                  <ReactMarkdown>{job.description}</ReactMarkdown>
                </div>
              )}
            </section>
          </div>
          <div className="space-y-6">
            {editingOverview && (
              <section className="bg-card p-6 rounded-xl shadow-sm border border-border space-y-3">
                <h3 className="font-bold text-lg mb-1 text-foreground">Job Info</h3>
                <div className="space-y-2 text-sm">
                  <label className="block text-muted-foreground text-xs font-medium uppercase tracking-wide">Title</label>
                  <input
                    type="text"
                    className="w-full px-3 py-2 border rounded-md text-sm border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500"
                    value={overviewDraft.title}
                    onChange={(e) => setOverviewDraft((p: any) => ({ ...p, title: e.target.value }))}
                  />
                </div>
                <div className="space-y-2 text-sm">
                  <label className="block text-muted-foreground text-xs font-medium uppercase tracking-wide">Department</label>
                  <select
                    className="w-full px-3 py-2 border rounded-md text-sm border-input bg-background text-foreground"
                    value={overviewDraft.department_id}
                    onChange={(e) => setOverviewDraft((p: any) => ({ ...p, department_id: e.target.value }))}
                  >
                    <option value="">— None —</option>
                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div className="space-y-2 text-sm">
                  <label className="block text-muted-foreground text-xs font-medium uppercase tracking-wide">Location</label>
                  <input
                    type="text"
                    className="w-full px-3 py-2 border rounded-md text-sm border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500"
                    value={overviewDraft.location}
                    onChange={(e) => setOverviewDraft((p: any) => ({ ...p, location: e.target.value }))}
                    placeholder="e.g. Remote, New York, NY"
                  />
                </div>
                <div className="space-y-2 text-sm">
                  <label className="block text-muted-foreground text-xs font-medium uppercase tracking-wide">Work Arrangement</label>
                  <select
                    className="w-full px-3 py-2 border rounded-md text-sm border-input bg-background text-foreground"
                    value={overviewDraft.work_arrangement}
                    onChange={(e) => setOverviewDraft((p: any) => ({ ...p, work_arrangement: e.target.value }))}
                  >
                    <option value="">— Select —</option>
                    <option value="Remote">Remote</option>
                    <option value="On-site">On-site</option>
                    <option value="Hybrid">Hybrid</option>
                  </select>
                </div>
              </section>
            )}
            <section className="bg-card p-6 rounded-xl shadow-sm border border-border">
              <h3 className="font-bold text-lg mb-4 text-foreground">Details</h3>
              {editingOverview ? (
                <div className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-muted-foreground text-xs font-medium uppercase tracking-wide mb-1">Min Salary</label>
                      <input
                        type="number"
                        className="w-full px-3 py-2 border rounded-md text-sm border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500"
                        value={overviewDraft.salary_min}
                        onChange={(e) => setOverviewDraft((p: any) => ({ ...p, salary_min: e.target.value }))}
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="block text-muted-foreground text-xs font-medium uppercase tracking-wide mb-1">Max Salary</label>
                      <input
                        type="number"
                        className="w-full px-3 py-2 border rounded-md text-sm border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500"
                        value={overviewDraft.salary_max}
                        onChange={(e) => setOverviewDraft((p: any) => ({ ...p, salary_max: e.target.value }))}
                        placeholder="0"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-muted-foreground text-xs font-medium uppercase tracking-wide mb-1">Currency</label>
                    <select
                      className="w-full px-3 py-2 border rounded-md text-sm border-input bg-background text-foreground"
                      value={overviewDraft.salary_currency}
                      onChange={(e) => setOverviewDraft((p: any) => ({ ...p, salary_currency: e.target.value }))}
                    >
                      <option value="">— Select —</option>
                      {['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'INR', 'SGD'].map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-muted-foreground text-xs font-medium uppercase tracking-wide mb-1">Pay Period</label>
                    <select
                      className="w-full px-3 py-2 border rounded-md text-sm border-input bg-background text-foreground"
                      value={overviewDraft.pay_period}
                      onChange={(e) => setOverviewDraft((p: any) => ({ ...p, pay_period: e.target.value }))}
                    >
                      <option value="">— Select —</option>
                      <option value="Annual">Annual</option>
                      <option value="Monthly">Monthly</option>
                      <option value="Hourly">Hourly</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-muted-foreground text-xs font-medium uppercase tracking-wide mb-1">Openings</label>
                    <input
                      type="number"
                      className="w-full px-3 py-2 border rounded-md text-sm border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500"
                      value={overviewDraft.opening_count}
                      onChange={(e) => setOverviewDraft((p: any) => ({ ...p, opening_count: e.target.value }))}
                      min="1"
                    />
                  </div>
                  <div>
                    <label className="block text-muted-foreground text-xs font-medium uppercase tracking-wide mb-1">Hiring Manager</label>
                    <select
                      className="w-full px-3 py-2 border rounded-md text-sm border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500"
                      value={overviewDraft.hiring_manager_id}
                      onChange={(e) => setOverviewDraft((p: any) => ({ ...p, hiring_manager_id: e.target.value }))}
                    >
                      <option value="">— Select Hiring Manager —</option>
                      {teamMembers.map(u => (
                        <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-muted-foreground text-xs font-medium uppercase tracking-wide mb-1">Interview Panel</label>
                    <div className="border border-border rounded-md max-h-48 overflow-y-auto divide-y divide-border bg-background">
                      {teamMembers.map(u => {
                        const isSelected = overviewDraft.interview_panel.includes(u.id);
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => setOverviewDraft((p: any) => ({
                              ...p,
                              interview_panel: isSelected
                                ? p.interview_panel.filter((id: string) => id !== u.id)
                                : [...p.interview_panel, u.id]
                            }))}
                            className={`w-full flex items-center gap-3 px-3 py-2 text-left hover:bg-accent transition-colors ${isSelected ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}
                          >
                            {isSelected ? <CheckSquare className="w-4 h-4 text-blue-500 shrink-0" /> : <Square className="w-4 h-4 text-gray-400 shrink-0" />}
                            <div className="min-w-0 text-left">
                              <p className="text-sm font-medium text-foreground truncate">{u.name}</p>
                              <p className="text-xs text-muted-foreground truncate">{u.role}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
              <div className="space-y-4 text-sm">
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Salary Range</span>
                  <span className="text-foreground font-medium">{job.salary_min?.toLocaleString()} – {job.salary_max?.toLocaleString()}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Currency</span>
                  <span className="text-foreground font-medium">{job.salary_currency}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-border">
                  <span className="text-muted-foreground">Period</span>
                  <span className="text-foreground font-medium">{job.pay_period}</span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-muted-foreground">Openings</span>
                  <span className="text-foreground font-medium">{job.opening_count}</span>
                </div>
              </div>
              )}
            </section>

            <section className="bg-card p-6 rounded-xl shadow-sm border border-border">
              <h3 className="font-bold text-lg mb-4 text-foreground">Hiring Team</h3>
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                    {editingOverview ? 
                      getUserName(overviewDraft.hiring_manager_id).charAt(0).toUpperCase() :
                      getUserName(job.hiring_manager_id).charAt(0).toUpperCase()
                    }
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {editingOverview ? getUserName(overviewDraft.hiring_manager_id) : getUserName(job.hiring_manager_id)}
                    </p>
                    <p className="text-xs text-muted-foreground">Hiring Manager</p>
                  </div>
                </div>
                {((editingOverview ? overviewDraft.interview_panel : job.interview_panel) || []).length > 0 && (
                  <div className="pt-2 border-t border-border">
                    <p className="text-xs text-muted-foreground mb-2">Interview Panel</p>
                    <div className="flex flex-wrap gap-1">
                      {((editingOverview ? overviewDraft.interview_panel : job.interview_panel) || []).map((id: string) => (
                        <span key={id} className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-xs">
                          {getUserName(id)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Edit controls */}
            {canEditJob && (
              <div className="flex justify-end gap-2">
                {editingOverview ? (
                  <>
                    <Button variant="outline" onClick={() => setEditingOverview(false)} disabled={savingOverview}>
                      Cancel
                    </Button>
                    <Button onClick={handleSaveOverview} disabled={savingOverview} className="flex items-center gap-2">
                      <Save className="w-4 h-4" />
                      {savingOverview ? 'Saving...' : 'Save Changes'}
                    </Button>
                  </>
                ) : (
                  <Button variant="outline" onClick={handleStartEditOverview} className="flex items-center gap-2">
                    <Pencil className="w-4 h-4" />
                    Edit Details
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* ── Screening Tab ────────────────────────────────────────── */}
      {activeTab === 'screening' && (
        <div className="max-w-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-foreground">Screening Questions</h3>
              <p className="text-sm text-muted-foreground mt-0.5">Candidates answer these when applying for the role.</p>
            </div>
            {canEditJob && (
              <div className="flex gap-2">
                <Button
                  onClick={handleGenerateQuestions}
                  disabled={generatingQs}
                  className="flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white"
                >
                  <Sparkles className="w-4 h-4" />
                  {generatingQs ? 'Generating...' : 'Generate with AI'}
                </Button>
                {qsDirty && (
                  <Button onClick={handleSaveQuestions} disabled={savingQs} className="flex items-center gap-2">
                    <Save className="w-4 h-4" />
                    {savingQs ? 'Saving...' : 'Save'}
                  </Button>
                )}
              </div>
            )}
          </div>

          {questions.length === 0 && !showAddQuestion && (
            <div className="py-12 text-center border-2 border-dashed border-border rounded-xl">
              <p className="text-muted-foreground text-sm">No screening questions yet.</p>
              <p className="text-xs text-gray-400 mt-1">Generate with AI or add manually.</p>
            </div>
          )}

          {questions.length > 0 && (
            <div className="space-y-2">
              {questions.map((q: any, i: number) => (
                <div key={q.id || i} className="flex items-start gap-3 p-4 border border-border rounded-lg bg-card">
                  <span className="text-xs text-muted-foreground font-mono w-5 shrink-0 mt-0.5">{i + 1}.</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">{q.question}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                        {QUESTION_TYPES.find(t => t.value === q.type)?.label || q.type}
                      </span>
                      {q.required && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-300">
                          Required
                        </span>
                      )}
                    </div>
                  </div>
                  {canEditJob && (
                    <button
                      onClick={() => handleRemoveQuestion(q.id)}
                      className="text-gray-400 hover:text-red-500 transition-colors mt-0.5 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Manual add form */}
          {canEditJob && showAddQuestion ? (
            <div className="border border-border rounded-lg p-4 space-y-3 bg-gray-50 dark:bg-gray-900">
              <textarea
                className="w-full p-2 border rounded-md text-sm border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500"
                rows={2}
                placeholder="Question text..."
                value={newQuestion.question}
                onChange={(e) => setNewQuestion(prev => ({ ...prev, question: e.target.value }))}
              />
              <div className="flex items-center gap-3">
                <select
                  className="px-3 py-1.5 border rounded-md text-sm border-input bg-background text-foreground"
                  value={newQuestion.type}
                  onChange={(e) => setNewQuestion(prev => ({ ...prev, type: e.target.value }))}
                >
                  {QUESTION_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
                <button
                  onClick={() => setNewQuestion(prev => ({ ...prev, required: !prev.required }))}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                >
                  {newQuestion.required ? <CheckSquare className="w-4 h-4 text-blue-500" /> : <Square className="w-4 h-4" />}
                  Required
                </button>
                <div className="flex gap-2 ml-auto">
                  <Button variant="outline" onClick={() => setShowAddQuestion(false)}>Cancel</Button>
                  <Button onClick={handleAddQuestion} disabled={!newQuestion.question.trim()}>Add</Button>
                </div>
              </div>
            </div>
          ) : canEditJob ? (
            <Button
              variant="outline"
              onClick={() => setShowAddQuestion(true)}
              className="flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Add Question Manually
            </Button>
          ) : null}
        </div>
      )}

      {/* ── Team Tab ─────────────────────────────────────────────── */}
      {activeTab === 'team' && (
        <div className="max-w-xl space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-foreground">Hiring Team</h3>
            {canEditJob && editingTeam ? (
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => { setEditingTeam(false); setSelectedHM(job.hiring_manager_id || ''); setSelectedPanel(job.interview_panel || []); }}>
                  Cancel
                </Button>
                <Button onClick={handleSaveTeam} disabled={savingTeam} className="flex items-center gap-2">
                  <Save className="w-4 h-4" />
                  {savingTeam ? 'Saving...' : 'Save Team'}
                </Button>
              </div>
            ) : canEditJob ? (
              <Button variant="outline" onClick={() => setEditingTeam(true)}>Edit Team</Button>
            ) : null}
          </div>

          {/* Hiring Manager */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Hiring Manager</h4>
            {editingTeam ? (
              <select
                className="w-full px-3 py-2 border rounded-md text-sm border-input bg-background text-foreground"
                value={selectedHM}
                onChange={(e) => setSelectedHM(e.target.value)}
              >
                <option value="">— Select Hiring Manager —</option>
                {teamMembers.map(u => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role})</option>
                ))}
              </select>
            ) : (
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-primary font-bold text-sm shrink-0">
                  {getUserName(job.hiring_manager_id).charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">{getUserName(job.hiring_manager_id)}</p>
                  <p className="text-xs text-muted-foreground">{teamMembers.find(m => m.id === job.hiring_manager_id)?.email || ''}</p>
                </div>
              </div>
            )}
          </div>

          {/* Interview Panel */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Interview Panel</h4>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Users className="w-3 h-3" />
                {(editingTeam ? selectedPanel : (job.interview_panel || [])).length} members
              </span>
            </div>

            {editingTeam ? (
              <div className="border border-border rounded-lg divide-y divide-border max-h-64 overflow-y-auto">
                {teamMembers.map(u => {
                  const sel = selectedPanel.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => togglePanel(u.id)}
                      className={`w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-accent transition-colors ${sel ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}
                    >
                      {sel ? <CheckSquare className="w-4 h-4 text-blue-500 shrink-0" /> : <Square className="w-4 h-4 text-gray-400 shrink-0" />}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{u.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{u.role} · {u.email}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                {(job.interview_panel || []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">No panel members assigned yet.</p>
                ) : (
                  <div className="space-y-2">
                    {(job.interview_panel || []).map((id: string) => {
                      const member = teamMembers.find(m => m.id === id);
                      return (
                        <div key={id} className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-xs font-bold text-gray-600 dark:text-gray-300 shrink-0">
                            {getUserName(id).charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-foreground">{getUserName(id)}</p>
                            <p className="text-xs text-muted-foreground">{member?.role || ''}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ── Candidates Tab ────────────────────────────────────────── */}
      {activeTab === 'candidates' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row justify-between items-center bg-primary/10 p-4 rounded-xl border border-blue-100 dark:border-blue-900/50 gap-4">
            <div>
              <h3 className="font-bold text-foreground flex items-center gap-2">
                <Sparkles size={18} className="text-primary" />
                AI Sourcing Agent
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                Our agents are ready to find matching candidates on LinkedIn and GitHub.
              </p>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <SearchInput
                onSearch={handleSearch}
                placeholder="Search candidates..."
                className="w-full sm:w-[250px] bg-card"
              />
              <input
                type="number"
                min={1}
                max={50}
                value={sourceTargetLimit}
                onChange={(e) => {
                  const nextValue = Number(e.target.value);
                  if (Number.isNaN(nextValue)) return;
                  setSourceTargetLimit(Math.min(50, Math.max(1, nextValue)));
                }}
                className="w-20 px-2 py-2 border rounded-md text-sm border-input bg-card text-foreground"
                aria-label="Accepted candidates target"
                title="Accepted candidates target"
              />
              <Button onClick={handleSource} disabled={sourcing} isLoading={sourcing} className="w-full sm:w-auto font-semibold whitespace-nowrap">
                {!sourcing && <Sparkles size={16} className="mr-2" />}
                {sourcing ? 'Sourcing...' : 'Find New Candidates'}
              </Button>
            </div>
          </div>

          <div>
            {candidates.length === 0 ? (
              <div className="text-center py-20 bg-gray-50 dark:bg-gray-900/50 rounded-xl border-dashed border-2 border-border">
                <p className="text-muted-foreground mb-2">No candidates found yet.</p>
                <p className="text-sm text-gray-400 dark:text-muted-foreground">Click "Find New Candidates" to start sourcing.</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {paginatedCandidates.map((c: any) => (
                    <CandidateCard key={c.id || c.job_application_id || c.candidate_id} candidate={c} />
                  ))}
                </div>
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={setCurrentPage}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
