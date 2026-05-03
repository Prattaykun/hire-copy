'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Card } from '@/components/ui/Card';
import { createJob, generateJobDescription, generateScreeningQuestionsFromJD, getDepartments, getTeam, Department, User, Job } from '@/lib/api';
import ReactMarkdown from 'react-markdown';
import { Sparkles, Plus, Trash2, CheckSquare, Square } from 'lucide-react';

import { useAuth } from '@/lib/auth';

const STEPS = ['Basics', 'AI Generation', 'Job Details', 'Screening', 'Team', 'Review'];

const QUESTION_TYPES = [
  { label: 'Text', value: 'text' },
  { label: 'Yes / No', value: 'yes_no' },
  { label: 'Multiple Choice', value: 'multiple_choice' },
  { label: 'Scale (1–10)', value: 'scale' },
];

export default function CreateJobWizard() {
  const router = useRouter();
  const { user, activeOrgId } = useAuth();

  const [currentStep, setCurrentStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Data State
  const [departments, setDepartments] = useState<Department[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  // Form State
  const [formData, setFormData] = useState<Partial<Job>>({
    title: '',
    department_id: '',
    seniority_level: '',
    skills: [],
    description: '',
    requirements: '',
    salary_min: undefined,
    salary_max: undefined,
    salary_currency: 'USD',
    location: '',
    work_arrangement: 'Onsite',
    opening_count: 1,
    hiring_manager_id: '',
    interview_panel: [],
    screening_questions: [],
    status: 'Draft',
    pay_period: 'Annual',
    organization_id: ''
  });

  const [skillsInput, setSkillsInput] = useState('');
  const [jdContent, setJdContent] = useState('');
  const [generatingQuestions, setGeneratingQuestions] = useState(false);
  const [newQuestion, setNewQuestion] = useState<{ question: string; type: string; required: boolean; options: string[] }>({ question: '', type: 'text', required: true, options: [] });
  const [newOptionInput, setNewOptionInput] = useState('');
  const [showAddQuestion, setShowAddQuestion] = useState(false);

  useEffect(() => {
    if (activeOrgId) {
       setFormData(prev => ({ ...prev, organization_id: activeOrgId }));
       getDepartments(activeOrgId).then(setDepartments).catch(console.error);
       getTeam(activeOrgId).then(setUsers).catch(console.error);
    }
  }, [activeOrgId, user]);

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(prev + 1, STEPS.length - 1));
    }
  };

  const handleBack = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 0));
  };

  const validateStep = (step: number) => {
    setError('');
    switch (step) {
      case 0:
        if (!formData.title || !formData.department_id || !formData.seniority_level) {
          setError('Please fill in all required fields.');
          return false;
        }
        return true;
      case 1:
        return true;
      case 2:
        if (!formData.description) {
          setError('Job description is required.');
          return false;
        }
        return true;
      case 3: // Screening - optional
        return true;
      case 4:
        if (!formData.hiring_manager_id) {
          setError('Hiring Manager is required.');
          return false;
        }
        return true;
      default:
        return true;
    }
  };

  const handleGenerateJD = async () => {
    if (!formData.title || !formData.seniority_level) {
      setError('Title and Seniority needed for AI generation.');
      return;
    }
    setLoading(true);
    try {
      const skillsList = skillsInput.split(',').map(s => s.trim()).filter(s => s);
      const jd = await generateJobDescription(formData.title!, formData.seniority_level!, skillsList);
      setFormData(prev => ({ ...prev, description: jd, skills: skillsList }));
      setJdContent(jd);
    } catch {
      setError('Failed to generate description. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateQuestions = async () => {
    if (!formData.title || !formData.description) {
      setError('Please complete the Job Details step first.');
      return;
    }
    setGeneratingQuestions(true);
    setError('');
    try {
      const questions = await generateScreeningQuestionsFromJD(
        formData.title!,
        formData.description!,
        7,
        user?.token
      );
      setFormData(prev => ({ ...prev, screening_questions: questions }));
    } catch {
      setError('Failed to generate screening questions. Please try again.');
    } finally {
      setGeneratingQuestions(false);
    }
  };

  const handleAddQuestion = () => {
    if (!newQuestion.question.trim()) return;
    const q: any = {
      id: `q${Date.now()}`,
      question: newQuestion.question.trim(),
      type: newQuestion.type,
      required: newQuestion.required,
    };
    if (newQuestion.type === 'multiple_choice') {
      q.options = newQuestion.options.filter(o => o.trim());
    }
    setFormData(prev => ({ ...prev, screening_questions: [...(prev.screening_questions || []), q] }));
    setNewQuestion({ question: '', type: 'text', required: true, options: [] });
    setNewOptionInput('');
    setShowAddQuestion(false);
  };

  const handleRemoveQuestion = (id: string) => {
    setFormData(prev => ({ ...prev, screening_questions: (prev.screening_questions || []).filter((q: any) => q.id !== id) }));
  };

  const togglePanelMember = (userId: string) => {
    const current = formData.interview_panel || [];
    const updated = current.includes(userId)
      ? current.filter(id => id !== userId)
      : [...current, userId];
    setFormData(prev => ({ ...prev, interview_panel: updated }));
  };

  const handleSubmit = async (submitStatus: 'Draft' | 'Published') => {
    setLoading(true);
    try {
      if (!user?.id) {
        setError('User session invalid. Please login again.');
        setLoading(false);
        return;
      }
      await createJob({ ...formData, created_by: user.id, status: submitStatus }, user.token);
      router.push('/jobs');
    } catch {
      setError('Failed to create job.');
    } finally {
      setLoading(false);
    }
  };

  // Render Steps
  const renderStep = () => {
    switch (currentStep) {
      case 0:
        return (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-foreground">Job Basics</h2>
            <Input
              label="Job Title"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              placeholder="e.g. Senior Frontend Engineer"
            />
            <Select
              label="Department"
              value={formData.department_id}
              onChange={(e: any) => setFormData({ ...formData, department_id: e.target.value })}
              options={departments.map(d => ({ label: d.name, value: d.id }))}
            />
            <Select
              label="Seniority Level"
              value={formData.seniority_level}
              onChange={(e: any) => setFormData({ ...formData, seniority_level: e.target.value })}
              options={[
                { label: 'Junior', value: 'Junior' },
                { label: 'Mid-Level', value: 'Mid-Level' },
                { label: 'Senior', value: 'Senior' },
                { label: 'Lead', value: 'Lead' },
                { label: 'Manager', value: 'Manager' },
                { label: 'Director', value: 'Director' },
              ]}
            />
          </div>
        );
      case 1:
        return (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-foreground">AI Job Description</h2>
            <p className="text-sm text-muted-foreground">
              Enter required skills (comma separated) and let AI generate a description for you.
            </p>
            <Input
              label="Skills"
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
              placeholder="React, TypeScript, Node.js, Leadership"
            />
            <Button onClick={handleGenerateJD} disabled={loading}>
              {loading ? 'Generating...' : 'Generate with AI'}
            </Button>
            {formData.description && (
              <div className="mt-4 p-4 bg-gray-50 dark:bg-gray-900 rounded border border-border max-h-60 overflow-y-auto prose max-w-none text-sm dark:prose-invert">
                <ReactMarkdown>{formData.description}</ReactMarkdown>
              </div>
            )}
          </div>
        );
      case 2:
        return (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-foreground">Job Details</h2>
            <div>
              <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Description</label>
              <textarea
                className="w-full p-2 border rounded-md h-64 font-sans text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 
                border-input bg-background dark:bg-gray-950 text-foreground"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Location"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
              />
              <Select
                label="Work Arrangement"
                value={formData.work_arrangement}
                onChange={(e: any) => setFormData({ ...formData, work_arrangement: e.target.value })}
                options={[
                  { label: 'Onsite', value: 'Onsite' },
                  { label: 'Remote', value: 'Remote' },
                  { label: 'Hybrid', value: 'Hybrid' },
                ]}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
               <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Salary Min</label>
                  <input type="number"
                    className="w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 border-input bg-background dark:bg-gray-950 text-foreground"
                    value={formData.salary_min || ''}
                    onChange={(e) => setFormData({ ...formData, salary_min: parseInt(e.target.value) || undefined })}
                  />
               </div>
               <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Salary Max</label>
                  <input type="number"
                    className="w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 border-input bg-background dark:bg-gray-950 text-foreground"
                    value={formData.salary_max || ''}
                    onChange={(e) => setFormData({ ...formData, salary_max: parseInt(e.target.value) || undefined })}
                  />
               </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Select
                label="Currency"
                value={formData.salary_currency || 'USD'}
                onChange={(e: any) => setFormData({ ...formData, salary_currency: e.target.value })}
                options={[
                  { label: 'USD ($)', value: 'USD' },
                  { label: 'INR (₹)', value: 'INR' },
                  { label: 'EUR (€)', value: 'EUR' },
                  { label: 'GBP (£)', value: 'GBP' },
                ]}
              />
              <Select
                label="Pay Period"
                value={formData.pay_period || 'Annual'}
                onChange={(e: any) => setFormData({ ...formData, pay_period: e.target.value })}
                options={[
                  { label: 'Annual', value: 'Annual' },
                  { label: 'Monthly', value: 'Monthly' },
                  { label: 'Hourly', value: 'Hourly' },
                ]}
              />
            </div>
          </div>
        );
      case 3:
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-foreground">Screening Questions</h2>
              <span className="text-xs text-muted-foreground">Optional</span>
            </div>
            <p className="text-sm text-muted-foreground">
              Add questions candidates must answer when applying. Use AI to generate them based on the job description.
            </p>

            <Button
              onClick={handleGenerateQuestions}
              disabled={generatingQuestions || !formData.description}
              className="flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white"
            >
              <Sparkles className="w-4 h-4" />
              {generatingQuestions ? 'Generating...' : 'Generate with AI'}
            </Button>

            {/* Questions List */}
            {(formData.screening_questions || []).length > 0 && (
              <div className="space-y-2">
                {(formData.screening_questions || []).map((q: any, i: number) => (
                  <div key={q.id || i} className="flex items-start gap-3 p-3 border border-border rounded-lg bg-card">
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
                      {q.type === 'multiple_choice' && Array.isArray(q.options) && q.options.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {q.options.map((opt: string, oi: number) => (
                            <span key={oi} className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-border">
                              {opt}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => handleRemoveQuestion(q.id)}
                      className="text-gray-400 hover:text-red-500 transition-colors mt-0.5"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add Question Manually */}
            {showAddQuestion ? (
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
                    onChange={(e) => setNewQuestion(prev => ({ ...prev, type: e.target.value, options: [] }))}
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
                    <Button variant="outline" onClick={() => { setShowAddQuestion(false); setNewOptionInput(''); setNewQuestion({ question: '', type: 'text', required: true, options: [] }); }}>Cancel</Button>
                    <Button
                      onClick={handleAddQuestion}
                      disabled={!newQuestion.question.trim() || (newQuestion.type === 'multiple_choice' && newQuestion.options.length < 2)}
                    >
                      Add
                    </Button>
                  </div>
                </div>

                {/* MCQ Option Builder */}
                {newQuestion.type === 'multiple_choice' && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-medium text-muted-foreground">Answer choices <span className="text-red-500">*</span> (min 2)</p>
                    {newQuestion.options.map((opt, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <span className="flex-1 text-sm px-2 py-1 rounded border border-border bg-background text-foreground">{opt}</span>
                        <button
                          onClick={() => setNewQuestion(prev => ({ ...prev, options: prev.options.filter((_, idx) => idx !== i) }))}
                          className="text-gray-400 hover:text-red-500 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        className="flex-1 px-2 py-1 text-sm border rounded-md border-input bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Option text…"
                        value={newOptionInput}
                        onChange={(e) => setNewOptionInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newOptionInput.trim()) {
                            e.preventDefault();
                            setNewQuestion(prev => ({ ...prev, options: [...prev.options, newOptionInput.trim()] }));
                            setNewOptionInput('');
                          }
                        }}
                      />
                      <button
                        onClick={() => {
                          if (!newOptionInput.trim()) return;
                          setNewQuestion(prev => ({ ...prev, options: [...prev.options, newOptionInput.trim()] }));
                          setNewOptionInput('');
                        }}
                        className="px-3 py-1 text-xs rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Button
                variant="outline"
                onClick={() => setShowAddQuestion(true)}
                className="flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Question Manually
              </Button>
            )}
          </div>
        );
      case 4:
        return (
          <div className="space-y-6">
            <h2 className="text-xl font-semibold text-foreground">Hiring Team</h2>
            <Select
              label="Hiring Manager *"
              value={formData.hiring_manager_id}
              onChange={(e: any) => setFormData({ ...formData, hiring_manager_id: e.target.value })}
              options={users.map(u => ({ label: `${u.name} (${u.role})`, value: u.id }))}
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Interview Panel <span className="text-muted-foreground font-normal">(optional)</span>
              </label>
              <div className="border border-border rounded-lg divide-y divide-border max-h-56 overflow-y-auto">
                {users.map(u => {
                  const selected = (formData.interview_panel || []).includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => togglePanelMember(u.id)}
                      className={`w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-accent transition-colors ${selected ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}
                    >
                      {selected ? <CheckSquare className="w-4 h-4 text-blue-500 shrink-0" /> : <Square className="w-4 h-4 text-gray-400 shrink-0" />}
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{u.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{u.role} · {u.email}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              {(formData.interview_panel || []).length > 0 && (
                <p className="text-xs text-muted-foreground mt-1">
                  {(formData.interview_panel || []).length} panel member{(formData.interview_panel || []).length !== 1 ? 's' : ''} selected
                </p>
              )}
            </div>

            <div className="p-4 bg-primary/10 rounded text-sm text-blue-700 dark:text-blue-300">
              The Hiring Manager will receive notifications and can manage candidates. Panel members will be notified for interviews.
            </div>
          </div>
        );
      case 5:
        return (
          <div className="space-y-4">
            <h2 className="text-xl font-semibold text-foreground">Review & Publish</h2>
            <Card className="p-6 space-y-4 dark:bg-gray-800 dark:border-gray-700">
              <div className="flex justify-between border-b dark:border-gray-700 pb-2">
                <span className="font-bold text-foreground">Title:</span>
                <span className="text-gray-700 dark:text-gray-300">{formData.title}</span>
              </div>
              <div className="flex justify-between border-b dark:border-gray-700 pb-2">
                <span className="font-bold text-foreground">Department:</span>
                <span className="text-gray-700 dark:text-gray-300">{departments.find(d => d.id === formData.department_id)?.name || formData.department_id}</span>
              </div>
              <div className="flex justify-between border-b dark:border-gray-700 pb-2">
                <span className="font-bold text-foreground">Hiring Manager:</span>
                <span className="text-gray-700 dark:text-gray-300">{users.find(u => u.id === formData.hiring_manager_id)?.name || formData.hiring_manager_id}</span>
              </div>
              {(formData.interview_panel || []).length > 0 && (
                <div className="flex justify-between border-b dark:border-gray-700 pb-2">
                  <span className="font-bold text-foreground">Interview Panel:</span>
                  <span className="text-gray-700 dark:text-gray-300 text-right">
                    {(formData.interview_panel || []).map(id => users.find(u => u.id === id)?.name || id).join(', ')}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-b dark:border-gray-700 pb-2">
                <span className="font-bold text-foreground">Location:</span>
                <span className="text-gray-700 dark:text-gray-300">{formData.location} ({formData.work_arrangement})</span>
              </div>
              <div className="flex justify-between border-b dark:border-gray-700 pb-2">
                <span className="font-bold text-foreground">Salary:</span>
                <span className="text-gray-700 dark:text-gray-300">
                  {formData.salary_min} – {formData.salary_max} {formData.salary_currency} ({formData.pay_period})
                </span>
              </div>
              {(formData.screening_questions || []).length > 0 && (
                <div className="flex justify-between border-b dark:border-gray-700 pb-2">
                  <span className="font-bold text-foreground">Screening Questions:</span>
                  <span className="text-gray-700 dark:text-gray-300">{(formData.screening_questions || []).length} question{(formData.screening_questions || []).length !== 1 ? 's' : ''}</span>
                </div>
              )}
              <div className="flex flex-col pt-2">
                <span className="font-bold text-foreground mb-1">Description:</span>
                <div className="text-sm font-sans text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-900 p-2 rounded max-h-96 overflow-y-auto prose max-w-none dark:prose-invert">
                  <ReactMarkdown>{formData.description || 'No description provided'}</ReactMarkdown>
                </div>
              </div>
            </Card>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-6 bg-card shadow-lg rounded-xl dark:border dark:border-gray-800">
      {/* Progress Bar */}
      <div className="flex justify-between mb-8 relative">
        <div className="absolute top-1/2 left-0 w-full h-1 bg-gray-200 dark:bg-gray-700 -z-10" />
        {STEPS.map((step, index) => (
          <div key={step} className="flex flex-col items-center bg-card px-2">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                index <= currentStep ? 'bg-blue-600 text-white' : 'bg-gray-300 dark:bg-gray-700 text-gray-600 dark:text-gray-400'
              }`}
            >
              {index + 1}
            </div>
            <span className="text-xs mt-1 text-gray-600 dark:text-gray-400 font-medium">{step}</span>
          </div>
        ))}
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 px-4 py-3 rounded mb-4">
          {error}
        </div>
      )}

      {/* Content */}
      <div className="min-h-[400px] mb-6">
        {renderStep()}
      </div>

      {/* Navigation */}
      <div className="flex justify-between pt-4 border-t dark:border-gray-800">
        <Button
          variant="outline"
          onClick={handleBack}
          disabled={currentStep === 0}
          className="dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-800"
        >
          Back
        </Button>
        <div className="flex gap-2">
          {currentStep === STEPS.length - 1 ? (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => handleSubmit('Draft')} disabled={loading}>
                {loading ? 'Saving...' : 'Save as Draft'}
              </Button>
              <Button onClick={() => handleSubmit('Published')} disabled={loading} className="bg-green-600 hover:bg-green-700 text-white">
                {loading ? 'Publishing...' : 'Publish Job'}
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              {/* Allow skipping AI generation (step 1) and Screening (step 3) */}
              {(currentStep === 1 || currentStep === 3) && (
                <Button variant="ghost" onClick={handleNext} className="dark:text-gray-400 dark:hover:text-white">Skip</Button>
              )}
              <Button onClick={handleNext}>Next</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

