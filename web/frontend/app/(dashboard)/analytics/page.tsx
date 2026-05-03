'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { getAnalyticsMetrics, getAnalyticsPipeline, getAnalyticsSuggestions, API_URL, Organization } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/Dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Loader2, TrendingUp, Users, Briefcase, Sparkles } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';

export default function AnalyticsPage() {
  const { user, activeOrgId, setActiveOrgId, isLoading: isAuthLoading } = useAuth();
  const [metrics, setMetrics] = useState<any>(null);
  const [pipeline, setPipeline] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [organizations, setOrganizations] = useState<Organization[]>([]);

  // AI Suggestions State
  const [aiSuggestion, setAiSuggestion] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

  // Fetch Organizations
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
            if (orgsData.length > 0) {
              const activeIsValid = activeOrgId && orgsData.some((org: Organization) => org.id === activeOrgId);
              if (!activeIsValid) {
                setActiveOrgId(orgsData[0].id);
              }
            }
        }
      } catch (e) {
        console.error("Failed to fetch organizations", e);
      }
    }
    if (!isAuthLoading) fetchMyOrgs();
  }, [user, activeOrgId, setActiveOrgId, isAuthLoading]);

  // Fetch Analytics Data
  useEffect(() => {
    async function fetchData() {
      if (activeOrgId) {
        setIsLoading(true);
        try {
          const [metricsData, pipelineData] = await Promise.all([
            getAnalyticsMetrics(activeOrgId),
            getAnalyticsPipeline(activeOrgId)
          ]);
          setMetrics(metricsData);
          setPipeline(pipelineData);
        } catch (error) {
          console.error("Failed to fetch analytics:", error);
        } finally {
          setIsLoading(false);
        }
      }
    }
    
    if (activeOrgId) {
        fetchData();
    } else {
      setIsLoading(false);
    }
    }, [activeOrgId]);

  const handleGetSuggestions = async () => {
    if (!activeOrgId) return;
    setIsAiLoading(true);
    setIsAiModalOpen(true);
    try {
      const response = await getAnalyticsSuggestions(activeOrgId);
        setAiSuggestion(response.suggestion);
    } catch (err) {
        setAiSuggestion("Failed to generate AI suggestions. Please verify your GEMINI_API_KEY or GROQ_API_KEY in the backend .env.");
        console.error("AI Insights Error:", err);
    } finally {
        setIsAiLoading(false);
    }
  };

  if (isLoading || isAuthLoading) {
    return <div className="p-8 flex justify-center"><Loader2 className="animate-spin text-blue-600" /></div>;
  }

  // Colors for charts
  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d', '#ffc658'];

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Analytics & Reporting</h1>
          <p className="text-muted-foreground">
            Real-time insights into your recruitment pipeline and performance.
          </p>
        </div>
        
        {organizations.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
             <div className="w-full sm:w-[250px]">
               <Select value={activeOrgId || ''} onValueChange={setActiveOrgId}>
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
             <Button onClick={handleGetSuggestions} className="gap-2 shrink-0 bg-blue-600 hover:bg-blue-700 text-white">
                 <Sparkles className="h-4 w-4" />
                 Get AI Suggestions
             </Button>
          </div>
        )}
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="p-6 border-l-4 border-l-blue-500 hover:shadow-md transition-shadow">
           <div className="flex items-center justify-between">
              <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Jobs</p>
                  <h3 className="text-3xl font-bold text-foreground mt-1">{metrics?.total_jobs || 0}</h3>
                  <p className="text-xs text-green-600 mt-1 flex items-center">
                    <TrendingUp size={12} className="mr-1" />
                    {metrics?.active_jobs || 0} active
                  </p>
              </div>
              <div className="p-3 bg-primary/10 rounded-full text-primary">
                  <Briefcase size={24} />
              </div>
           </div>
        </Card>

        <Card className="p-6 border-l-4 border-l-green-500 hover:shadow-md transition-shadow">
           <div className="flex items-center justify-between">
              <div>
                  <p className="text-sm font-medium text-muted-foreground">Total Candidates</p>
                  <h3 className="text-3xl font-bold text-foreground mt-1">{metrics?.total_candidates || 0}</h3>
                  <p className="text-xs text-muted-foreground mt-1">Across all jobs</p>
              </div>
               <div className="p-3 bg-green-50 dark:bg-green-900/20 rounded-full text-green-600 dark:text-green-400">
                  <Users size={24} />
              </div>
           </div>
        </Card>

        <Card className="p-6 border-l-4 border-l-purple-500 hover:shadow-md transition-shadow">
           <div className="flex items-center justify-between">
              <div>
                  <p className="text-sm font-medium text-muted-foreground">Avg Time to Hire</p>
                  <h3 className="text-3xl font-bold text-foreground mt-1">{metrics?.avg_time_to_hire || '--'}</h3>
                   <p className="text-xs text-purple-600 mt-1">Target: 14 days</p>
              </div>
               <div className="p-3 bg-purple-50 dark:bg-purple-900/20 rounded-full text-purple-600 dark:text-purple-400">
                  <TrendingUp size={24} />
              </div>
           </div>
        </Card>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Pipeline Funnel Chart */}
        <Card className="p-6">
            <h3 className="text-lg font-bold text-foreground mb-6">Hiring Pipeline Funnel</h3>
            <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        data={pipeline}
                        layout="vertical"
                        margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
                    >
                        <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} />
                        <XAxis type="number" hide />
                        <YAxis dataKey="name" type="category" width={80} tick={{fontSize: 12}} />
                        <Tooltip 
                            contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                            cursor={{fill: 'transparent'}}
                        />
                        <Bar dataKey="value" fill="#3b82f6" radius={[0, 4, 4, 0]} barSize={20} label={{ position: 'right', fill: '#666', fontSize: 12 }} />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </Card>

        {/* Candidate Distribution (Pie Chart) */}
        <Card className="p-6">
             <h3 className="text-lg font-bold text-foreground mb-6">Candidate Status Distribution</h3>
             <div className="h-[300px] w-full flex justify-center">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={pipeline.filter(p => p.value > 0)}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                        >
                            {pipeline.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Pie>
                        <Tooltip />
                        <Legend verticalAlign="bottom" height={36}/>
                    </PieChart>
                </ResponsiveContainer>
             </div>
        </Card>
      </div>
      
      {/* AI Suggestions Modal */}
      <Dialog open={isAiModalOpen} onOpenChange={setIsAiModalOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-blue-500" />
                AI Recruitment Insights
            </DialogTitle>
            <DialogDescription>
                Generated by AI based on your current organization's hiring pipeline and metrics.
            </DialogDescription>
          </DialogHeader>
          
          <div className="mt-4 text-sm text-foreground space-y-4">
              {isAiLoading ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-4 text-muted-foreground">
                      <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
                      <p>Analyzing pipeline metrics and drafting actionable insights...</p>
                  </div>
              ) : (
                  <div className="w-full max-w-none">
                      <ReactMarkdown 
                          remarkPlugins={[remarkGfm]}
                          rehypePlugins={[rehypeRaw]}
                          components={{
                              table: ({node, ...props}) => (
                                <div className="w-full overflow-auto my-6 border rounded-lg">
                                  <table className="w-full border-collapse text-sm text-left" {...props} />
                                </div>
                              ),
                              thead: ({node, ...props}) => <thead className="bg-muted text-muted-foreground" {...props} />,
                              th: ({node, ...props}) => <th className="border-b border-border p-3 font-medium text-foreground whitespace-nowrap" {...props} />,
                              td: ({node, ...props}) => <td className="p-3 border-b border-border text-foreground" {...props} />,
                              tr: ({node, ...props}) => <tr className="hover:bg-muted/50 transition-colors" {...props} />,
                              p: ({node, ...props}) => <p className="mb-4 leading-relaxed text-foreground/90" {...props} />,
                              ul: ({node, ...props}) => <ul className="list-disc pl-5 mb-4 space-y-2 text-foreground/90" {...props} />,
                              ol: ({node, ...props}) => <ol className="list-decimal pl-5 mb-4 space-y-2 text-foreground/90" {...props} />,
                              li: ({node, ...props}) => <li className="" {...props} />,
                              h1: ({node, ...props}) => <h1 className="text-2xl font-bold mt-6 mb-4 text-blue-600 dark:text-blue-400" {...props} />,
                              h2: ({node, ...props}) => <h2 className="text-xl font-bold mt-6 mb-3 text-blue-600 dark:text-blue-400" {...props} />,
                              h3: ({node, ...props}) => <h3 className="text-lg font-bold mt-5 mb-2 text-blue-600 dark:text-blue-400" {...props} />,
                              strong: ({node, ...props}) => <strong className="font-semibold text-foreground" {...props} />,
                          }}
                      >
                          {aiSuggestion || "*No insights generated.*"}
                      </ReactMarkdown>
                  </div>
              )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
