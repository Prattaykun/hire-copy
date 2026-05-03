'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { API_URL, getHiringPanelCandidates, updateHiringPanelCandidateStatus, Organization } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/Select';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

const ALLOWED_ROLES = ['Super Admin', 'HR Head', 'HR Manager', 'Hiring Manager'] as const;
const STATUS_OPTIONS = ['Offer Extended', 'Offer Accepted', 'Hired'] as const;

type HiringStatus = typeof STATUS_OPTIONS[number];

export default function HiringPanelPage() {
  const { user, activeOrgId, isLoading: authLoading } = useAuth();
  const router = useRouter();

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [loadingOrgs, setLoadingOrgs] = useState(true);
  const [loadingRows, setLoadingRows] = useState(false);
  const [rows, setRows] = useState<any[]>([]);
  const [statusDrafts, setStatusDrafts] = useState<Record<string, HiringStatus>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasAccess = useMemo(() => ALLOWED_ROLES.includes((user?.role || '') as any), [user?.role]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !hasAccess) {
      router.replace('/');
    }
  }, [authLoading, user, hasAccess, router]);

  useEffect(() => {
    async function fetchMyOrgs() {
      if (!user?.token || !hasAccess) return;
      setLoadingOrgs(true);
      setError(null);
      try {
        const res = await fetch(`${API_URL}/organizations/my-orgs`, {
          headers: { Authorization: `Bearer ${user.token}` },
        });
        if (!res.ok) throw new Error('Failed to fetch organizations');

        const orgs = (await res.json()) as Organization[];
        setOrganizations(orgs);

        if (orgs.length === 0) {
          setSelectedOrgId('');
          return;
        }

        const nextOrgId = activeOrgId && orgs.some((org) => org.id === activeOrgId)
          ? activeOrgId
          : orgs[0].id;

        setSelectedOrgId(nextOrgId);
      } catch (e: any) {
        setError(e.message || 'Failed to load organizations');
        setOrganizations([]);
        setSelectedOrgId('');
      } finally {
        setLoadingOrgs(false);
      }
    }

    fetchMyOrgs();
  }, [user?.token, activeOrgId, hasAccess]);

  useEffect(() => {
    async function loadRows() {
      if (!selectedOrgId || !user?.token || !hasAccess) return;
      setLoadingRows(true);
      setError(null);
      try {
        const data = await getHiringPanelCandidates(selectedOrgId, user.token);
        setRows(data || []);
        const nextDrafts: Record<string, HiringStatus> = {};
        (data || []).forEach((row: any) => {
          if (STATUS_OPTIONS.includes(row.status)) {
            nextDrafts[row.id] = row.status as HiringStatus;
          }
        });
        setStatusDrafts(nextDrafts);
      } catch (e: any) {
        setError(e.message || 'Failed to load hiring panel candidates');
        setRows([]);
      } finally {
        setLoadingRows(false);
      }
    }

    loadRows();
  }, [selectedOrgId, user?.token, hasAccess]);

  const handleStatusUpdate = async (applicationId: string) => {
    const nextStatus = statusDrafts[applicationId];
    if (!nextStatus || !user?.token) return;

    setSavingId(applicationId);
    setError(null);
    try {
      await updateHiringPanelCandidateStatus(applicationId, nextStatus, user.token);
      setRows((prev) => prev.map((row) => (
        row.id === applicationId
          ? {
              ...row,
              status: nextStatus,
              hired_at: nextStatus === 'Hired' ? new Date().toISOString() : null,
            }
          : row
      )));
    } catch (e: any) {
      setError(e.message || 'Failed to update status');
    } finally {
      setSavingId(null);
    }
  };

  if (authLoading || loadingOrgs) {
    return <div className="p-8 flex justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  }

  if (!hasAccess) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Hiring Panel</h1>
        <p className="text-muted-foreground">Manage candidates in offer-stage statuses for your organization.</p>
      </div>

      {organizations.length > 0 && (
        <div className="w-full sm:w-[340px]">
          <Select value={selectedOrgId} onValueChange={setSelectedOrgId}>
            <SelectTrigger>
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

      {error && (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md p-3">{error}</div>
      )}

      {loadingRows ? (
        <div className="p-8 flex justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>
      ) : !selectedOrgId ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">You are not part of any organization yet.</CardContent>
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">No offer-stage candidates found for this organization.</CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {rows.map((row) => {
            const candidateName = `${row?.candidate?.first_name || ''} ${row?.candidate?.last_name || ''}`.trim() || 'Candidate';
            const selectedStatus = statusDrafts[row.id] || (row.status as HiringStatus) || 'Offer Extended';

            return (
              <Card key={row.id}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div>
                      <CardTitle>{candidateName}</CardTitle>
                      <CardDescription>
                        {row?.candidate?.email || 'N/A'} · {row?.job?.title || 'Unknown Job'}
                      </CardDescription>
                    </div>
                    <Badge variant={row.status === 'Hired' ? 'default' : 'secondary'}>{row.status}</Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="text-sm text-muted-foreground">Source: {row.source || 'N/A'} · AI Score: {row.ai_score || 'N/A'}</div>
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
                    <div className="space-y-1">
                      <div className="text-sm font-medium">Update Status</div>
                      <Select
                        value={selectedStatus}
                        onValueChange={(value: string) => setStatusDrafts((prev) => ({ ...prev, [row.id]: value as HiringStatus }))}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select Status" />
                        </SelectTrigger>
                        <SelectContent>
                          {STATUS_OPTIONS.map((status) => (
                            <SelectItem key={status} value={status}>{status}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <Button
                      onClick={() => handleStatusUpdate(row.id)}
                      disabled={savingId === row.id || selectedStatus === row.status}
                    >
                      {savingId === row.id ? 'Updating...' : 'Update'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
