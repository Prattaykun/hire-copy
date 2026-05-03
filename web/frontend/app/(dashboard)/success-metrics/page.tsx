'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { API_URL, getSuccessMetrics, Organization } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, Legend } from 'recharts';
import { Loader2, Target, TrendingUp, Users, Briefcase } from 'lucide-react';

const FALLBACK_COLORS = {
  axisTick: '#94a3b8',
  grid: '#334155',
  tooltipBg: '#0f172a',
  tooltipText: '#e2e8f0',
  tooltipBorder: '#334155',
  pie: ['#60a5fa', '#34d399', '#f59e0b', '#a78bfa', '#f472b6'],
};

function resolveThemeColor(variableName: string, fallback: string) {
  if (typeof window === 'undefined') return fallback;
  const raw = getComputedStyle(document.documentElement).getPropertyValue(variableName).trim();
  if (!raw) return fallback;
  if (raw.startsWith('#') || raw.startsWith('rgb') || raw.startsWith('hsl')) return raw;
  return `hsl(${raw})`;
}

interface ChartDatum {
  name: string;
  value: number;
}

interface MonthlyHireDatum {
  month: string;
  count: number;
}

interface SuccessMetricsResponse {
  north_star?: { time_to_quality_hire_days?: number };
  platform_level?: {
    growth?: {
      monthly_active_organizations?: number;
      weekly_active_users?: number;
      organization_activation_rate_60d?: number;
      user_retention_30_day?: number;
      user_retention_90_day?: number;
      net_revenue_retention?: number | null;
    };
    engagement?: {
      jobs_created_per_org_per_month?: number;
      candidates_sourced_per_job?: number;
      assessment_completion_rate?: number;
      average_session_duration_minutes?: number | null;
    };
  };
  user_level?: {
    hr_manager?: {
      time_to_fill_by_role_type_days?: number;
      sourcing_efficiency?: number;
      pipeline_velocity_days?: number;
      quality_of_hire_score?: number;
    };
    hiring_manager?: {
      interview_to_decision_time_days?: number;
      feedback_submission_rate?: number;
      satisfaction_score?: number;
    };
    candidate?: {
      interview_show_rate?: number;
      offer_acceptance_rate?: number;
    };
  };
  feature_level?: {
    ai_jd_generator?: {
      usage_rate?: number;
      edit_rate?: number | null;
      time_saved_vs_manual_minutes?: number | null;
    };
    ai_scoring?: {
      score_accuracy_proxy?: number;
      false_positive_rate?: number;
      false_negative_rate?: number;
      hiring_manager_override_rate?: number | null;
    };
    sourcing_engine?: {
      profiles_sourced_per_search?: number;
      outreach_response_rate?: number;
      source_to_hire_conversion?: number;
    };
  };
  charts?: {
    funnel?: ChartDatum[];
    source_breakdown?: ChartDatum[];
    monthly_hires?: MonthlyHireDatum[];
  };
}

interface TooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
}

interface RechartsTooltipContentProps {
  active?: boolean;
  payload?: ReadonlyArray<TooltipEntry>;
  label?: string | number;
}

function MetricValue({ value, suffix = '' }: { value: number | string | null | undefined; suffix?: string }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground">N/A</span>;
  if (typeof value === 'number') return <>{value}{suffix}</>;
  return <>{value}</>;
}

export default function SuccessMetricsPage() {
  const { user, activeOrgId, setActiveOrgId, isLoading: isAuthLoading } = useAuth();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<SuccessMetricsResponse | null>(null);
  const [chartTheme, setChartTheme] = useState({
    axisTick: FALLBACK_COLORS.axisTick,
    grid: FALLBACK_COLORS.grid,
    tooltipBg: FALLBACK_COLORS.tooltipBg,
    tooltipText: FALLBACK_COLORS.tooltipText,
    tooltipBorder: FALLBACK_COLORS.tooltipBorder,
    pie: FALLBACK_COLORS.pie,
  });

  const renderTooltip = ({ active, payload, label }: RechartsTooltipContentProps) => {
    if (!active || !payload || payload.length === 0) return null;

    return (
      <div
        className="rounded-md px-3 py-2 text-xs shadow-md"
        style={{
          backgroundColor: chartTheme.tooltipBg,
          color: chartTheme.tooltipText,
          border: `1px solid ${chartTheme.tooltipBorder}`,
        }}
      >
        <div className="mb-1 font-medium">{String(label ?? '')}</div>
        {payload.map((entry: TooltipEntry, index: number) => (
          <div key={`${entry.name}-${index}`} className="flex items-center gap-2">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: entry.color || chartTheme.pie[index % chartTheme.pie.length] }}
            />
            <span>{String(entry.name)}: {entry.value ?? 0}</span>
          </div>
        ))}
      </div>
    );
  };

  const role = (user?.role || '').toLowerCase();
  const canView = role === 'super admin' || role === 'hr head';

  useEffect(() => {
    const updateChartTheme = () => {
      setChartTheme({
        axisTick: resolveThemeColor('--muted-foreground', FALLBACK_COLORS.axisTick),
        grid: resolveThemeColor('--border', FALLBACK_COLORS.grid),
        tooltipBg: resolveThemeColor('--popover', FALLBACK_COLORS.tooltipBg),
        tooltipText: resolveThemeColor('--popover-foreground', FALLBACK_COLORS.tooltipText),
        tooltipBorder: resolveThemeColor('--border', FALLBACK_COLORS.tooltipBorder),
        pie: [
          resolveThemeColor('--chart-1', FALLBACK_COLORS.pie[0]),
          resolveThemeColor('--chart-2', FALLBACK_COLORS.pie[1]),
          resolveThemeColor('--chart-3', FALLBACK_COLORS.pie[2]),
          resolveThemeColor('--chart-4', FALLBACK_COLORS.pie[3]),
          resolveThemeColor('--chart-5', FALLBACK_COLORS.pie[4]),
        ],
      });
    };

    updateChartTheme();
    const observer = new MutationObserver(updateChartTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    async function fetchMyOrgs() {
      if (!user?.token) return;
      try {
        const res = await fetch(`${API_URL}/organizations/my-orgs`, {
          headers: { Authorization: `Bearer ${user.token}` },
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
        console.error('Failed to fetch organizations', e);
      }
    }

    if (!isAuthLoading && canView) {
      fetchMyOrgs();
    }
  }, [user, activeOrgId, setActiveOrgId, isAuthLoading, canView]);

  useEffect(() => {
    async function fetchMetrics() {
      if (!activeOrgId || !user?.token || !canView) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const response = await getSuccessMetrics(activeOrgId, user.token);
        setData(response);
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : 'Failed to load success metrics';
        setError(message);
      } finally {
        setLoading(false);
      }
    }

    fetchMetrics();
  }, [activeOrgId, user, canView]);

  const summaryCards = useMemo(() => {
    if (!data) return [];
    return [
      {
        label: 'TQH (Days)',
        value: data.north_star?.time_to_quality_hire_days,
        icon: Target,
      },
      {
        label: 'Weekly Active Users',
        value: data.platform_level?.growth?.weekly_active_users,
        icon: Users,
      },
      {
        label: 'Jobs / Org / Month',
        value: data.platform_level?.engagement?.jobs_created_per_org_per_month,
        icon: Briefcase,
      },
      {
        label: 'Offer Acceptance Rate',
        value: data.user_level?.candidate?.offer_acceptance_rate,
        suffix: '%',
        icon: TrendingUp,
      },
    ];
  }, [data]);

  if (isAuthLoading || loading) {
    return <div className="p-8 flex justify-center"><Loader2 className="animate-spin text-primary" /></div>;
  }

  if (!canView) {
    return (
      <div className="p-8">
        <h1 className="text-2xl font-bold text-foreground">Success Metrics</h1>
        <p className="text-muted-foreground mt-2">Only Super Admin and HR Head can access this tab.</p>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-7xl mx-auto space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Success Metrics</h1>
          <p className="text-muted-foreground">North Star, platform, user, and feature-level hiring KPIs.</p>
        </div>

        {organizations.length > 0 && (
          <div className="w-full sm:w-[260px]">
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
      </div>

      {error ? (
        <Card className="p-6 text-sm text-destructive">{error}</Card>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {summaryCards.map((card) => {
              const Icon = card.icon;
              return (
                <Card key={card.label} className="p-5 text-foreground">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">{card.label}</p>
                    <Icon size={18} className="text-primary" />
                  </div>
                  <h3 className="text-2xl font-bold text-foreground mt-2">
                    <MetricValue value={card.value} suffix={card.suffix} />
                  </h3>
                </Card>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-6">
              <h3 className="text-lg font-semibold text-foreground mb-4">Hiring Funnel</h3>
              <div className="h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.charts?.funnel || []} layout="vertical" margin={{ top: 8, right: 16, left: 24, bottom: 8 }}>
                    <CartesianGrid stroke={chartTheme.grid} strokeDasharray="3 3" vertical={false} />
                    <XAxis type="number" tick={{ fill: chartTheme.axisTick }} />
                    <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12, fill: chartTheme.axisTick }} />
                    <Tooltip
                      content={renderTooltip}
                    />
                    <Bar dataKey="value" radius={[0, 6, 6, 0]}>
                      {(data?.charts?.funnel || []).map((_: ChartDatum, index: number) => (
                        <Cell key={`funnel-${index}`} fill={chartTheme.pie[index % chartTheme.pie.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-6">
              <h3 className="text-lg font-semibold text-foreground mb-4">Source Distribution</h3>
              <div className="h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data?.charts?.source_breakdown || []} dataKey="value" nameKey="name" outerRadius={100}>
                      {(data?.charts?.source_breakdown || []).map((_: ChartDatum, index: number) => (
                        <Cell key={`source-${index}`} fill={chartTheme.pie[index % chartTheme.pie.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={renderTooltip}
                    />
                    <Legend formatter={(value) => <span style={{ color: chartTheme.axisTick }}>{value}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card className="p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">Monthly Hires Trend</h3>
            <div className="h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data?.charts?.monthly_hires || []}>
                  <CartesianGrid stroke={chartTheme.grid} strokeDasharray="3 3" />
                  <XAxis dataKey="month" tick={{ fill: chartTheme.axisTick }} />
                  <YAxis allowDecimals={false} tick={{ fill: chartTheme.axisTick }} />
                  <Tooltip
                    content={renderTooltip}
                  />
                  <Line type="monotone" dataKey="count" stroke={chartTheme.pie[0]} strokeWidth={3} dot={{ r: 3, fill: chartTheme.pie[0] }} activeDot={{ r: 5, fill: chartTheme.pie[0] }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-6 space-y-3">
              <h3 className="text-lg font-semibold text-foreground">Platform-Level Metrics</h3>
              <p className="text-sm text-muted-foreground">Growth</p>
              <p className="text-sm">Monthly Active Organizations: <strong><MetricValue value={data?.platform_level?.growth?.monthly_active_organizations} /></strong></p>
              <p className="text-sm">Organization Activation (60 days): <strong><MetricValue value={data?.platform_level?.growth?.organization_activation_rate_60d} suffix="%" /></strong></p>
              <p className="text-sm">User Retention 30/90: <strong><MetricValue value={data?.platform_level?.growth?.user_retention_30_day} suffix="%" /></strong> / <strong><MetricValue value={data?.platform_level?.growth?.user_retention_90_day} suffix="%" /></strong></p>
              <p className="text-sm">NRR: <strong><MetricValue value={data?.platform_level?.growth?.net_revenue_retention} /></strong></p>

              <p className="text-sm text-muted-foreground pt-2">Engagement</p>
              <p className="text-sm">Candidates Sourced / Job: <strong><MetricValue value={data?.platform_level?.engagement?.candidates_sourced_per_job} /></strong></p>
              <p className="text-sm">Assessment Completion: <strong><MetricValue value={data?.platform_level?.engagement?.assessment_completion_rate} suffix="%" /></strong></p>
              <p className="text-sm">Avg Session Duration: <strong><MetricValue value={data?.platform_level?.engagement?.average_session_duration_minutes} /></strong></p>
            </Card>

            <Card className="p-6 space-y-3">
              <h3 className="text-lg font-semibold text-foreground">User-Level Metrics</h3>
              <p className="text-sm text-muted-foreground">HR Manager</p>
              <p className="text-sm">Time-to-fill: <strong><MetricValue value={data?.user_level?.hr_manager?.time_to_fill_by_role_type_days} suffix=" days" /></strong></p>
              <p className="text-sm">Sourcing Efficiency: <strong><MetricValue value={data?.user_level?.hr_manager?.sourcing_efficiency} suffix="%" /></strong></p>
              <p className="text-sm">Pipeline Velocity: <strong><MetricValue value={data?.user_level?.hr_manager?.pipeline_velocity_days} suffix=" days" /></strong></p>
              <p className="text-sm">Quality of Hire: <strong><MetricValue value={data?.user_level?.hr_manager?.quality_of_hire_score} /></strong></p>

              <p className="text-sm text-muted-foreground pt-2">Hiring Manager</p>
              <p className="text-sm">Interview-to-decision: <strong><MetricValue value={data?.user_level?.hiring_manager?.interview_to_decision_time_days} suffix=" days" /></strong></p>
              <p className="text-sm">Feedback Submission: <strong><MetricValue value={data?.user_level?.hiring_manager?.feedback_submission_rate} suffix="%" /></strong></p>
              <p className="text-sm">Satisfaction Score: <strong><MetricValue value={data?.user_level?.hiring_manager?.satisfaction_score} /></strong></p>

              <p className="text-sm text-muted-foreground pt-2">Candidate</p>
              <p className="text-sm">Interview Show Rate: <strong><MetricValue value={data?.user_level?.candidate?.interview_show_rate} suffix="%" /></strong></p>
              <p className="text-sm">Offer Acceptance: <strong><MetricValue value={data?.user_level?.candidate?.offer_acceptance_rate} suffix="%" /></strong></p>
            </Card>
          </div>

          <Card className="p-6 space-y-3">
            <h3 className="text-lg font-semibold text-foreground">Feature-Level Metrics</h3>
            <p className="text-sm text-muted-foreground">AI JD Generator</p>
            <p className="text-sm">Usage Rate: <strong><MetricValue value={data?.feature_level?.ai_jd_generator?.usage_rate} suffix="%" /></strong></p>
            <p className="text-sm">Edit Rate: <strong><MetricValue value={data?.feature_level?.ai_jd_generator?.edit_rate} /></strong></p>
            <p className="text-sm">Time Saved vs Manual: <strong><MetricValue value={data?.feature_level?.ai_jd_generator?.time_saved_vs_manual_minutes} /></strong></p>

            <p className="text-sm text-muted-foreground pt-2">AI Scoring</p>
            <p className="text-sm">Score Accuracy (Proxy): <strong><MetricValue value={data?.feature_level?.ai_scoring?.score_accuracy_proxy} /></strong></p>
            <p className="text-sm">False Positive / Negative: <strong><MetricValue value={data?.feature_level?.ai_scoring?.false_positive_rate} suffix="%" /></strong> / <strong><MetricValue value={data?.feature_level?.ai_scoring?.false_negative_rate} suffix="%" /></strong></p>
            <p className="text-sm">Override Rate: <strong><MetricValue value={data?.feature_level?.ai_scoring?.hiring_manager_override_rate} /></strong></p>

            <p className="text-sm text-muted-foreground pt-2">Sourcing Engine</p>
            <p className="text-sm">Profiles Sourced / Search: <strong><MetricValue value={data?.feature_level?.sourcing_engine?.profiles_sourced_per_search} /></strong></p>
            <p className="text-sm">Outreach Response Rate: <strong><MetricValue value={data?.feature_level?.sourcing_engine?.outreach_response_rate} suffix="%" /></strong></p>
            <p className="text-sm">Source-to-hire Conversion: <strong><MetricValue value={data?.feature_level?.sourcing_engine?.source_to_hire_conversion} suffix="%" /></strong></p>
          </Card>
        </>
      )}
    </div>
  );
}
