'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Building2, Plus, ArrowRight } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { API_URL, Organization } from '@/lib/api';

function OrganizationsPageContent() {
  const router = useRouter();
  const { user, activeOrgId, setActiveOrgId } = useAuth();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchMyOrgs() {
      if (!user?.token) return;
      try {
        const res = await fetch(`${API_URL}/organizations/my-orgs`, {
            headers: { 'Authorization': `Bearer ${user.token}` }
        });
        if (res.ok) {
            const data = await res.json();
            setOrganizations(data);
        }
      } catch (e) {
        console.error("Failed to fetch organizations", e);
      } finally {
        setLoading(false);
      }
    }
    fetchMyOrgs();
  }, [user]);

  const handleSelectOrg = (orgId: string) => {
    setActiveOrgId(orgId);
    router.push(`/organizations/${orgId}/settings`);
  };

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto px-4 py-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Organizations</h1>
          <p className="text-muted-foreground mt-1">
            Manage and switch between the organizations you belong to.
          </p>
        </div>
        <Button onClick={() => router.push('/organizations/new')} className="flex items-center gap-2">
          <Plus className="w-4 h-4" />
          Create Organization
        </Button>
      </div>

      {organizations.length === 0 ? (
        <Card className="flex flex-col items-center justify-center py-16 text-center border-dashed border-2">
          <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4">
            <Building2 className="w-8 h-8 text-primary" />
          </div>
          <h3 className="text-xl font-semibold mb-2 dark:text-gray-100">No Organizations Found</h3>
          <p className="text-muted-foreground mb-6 max-w-sm">
            You don't belong to any organizations yet. Create a new one to get started.
          </p>
          <Button onClick={() => router.push('/organizations/new')}>
            Create Organization
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {organizations.map((org) => {
            const isActive = org.id === activeOrgId;
            return (
              <Card 
                key={org.id} 
                className={`relative overflow-hidden transition-all duration-200 hover:shadow-md cursor-pointer
                  ${isActive ? 'ring-2 ring-blue-600 border-transparent shadow-sm' : 'hover:border-blue-300 dark:hover:border-blue-700'}
                `}
                onClick={() => handleSelectOrg(org.id)}
              >
                {isActive && (
                  <div className="absolute top-0 right-0 w-24 h-24 bg-blue-50 rounded-bl-full -z-10 dark:bg-blue-900/20" />
                )}
                
                <CardHeader className="pb-4">
                  <div className="flex justify-between items-start">
                    <div className="w-12 h-12 rounded-lg border bg-card flex items-center justify-center overflow-hidden mb-4 shrink-0 shadow-sm">
                      {org.logo ? (
                        <img src={org.logo} alt={org.name} className="w-full h-full object-cover" />
                      ) : (
                        <Building2 className="w-6 h-6 text-gray-400" />
                      )}
                    </div>
                    {isActive && (
                      <Badge variant="default" className="bg-blue-600 hover:bg-blue-700 capitalize shadow-none">
                        Active
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-xl truncate">{org.name}</CardTitle>
                  <CardDescription className="flex items-center gap-2 mt-1 truncate">
                    {org.industry || 'No Industry Set'} &bull; {org.employees || '?'} Employees
                  </CardDescription>
                </CardHeader>
                
                <CardContent className="pt-0">
                  <div className="flex items-center text-sm font-medium text-primary transition-colors group-hover:text-blue-700 mt-2">
                    Manage Settings
                    <ArrowRight className="w-4 h-4 ml-1 transition-transform group-hover:translate-x-1" />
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

export default function OrganizationsPage() {
  return (
    <Suspense fallback={
      <div className="flex h-[50vh] items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    }>
      <OrganizationsPageContent />
    </Suspense>
  );
}
