'use client';

import { useState, useEffect } from 'react';
import CreateJobWizard from '@/components/jobs/CreateJobWizard';
import { Button } from '@/components/ui/Button';
import Link from 'next/link';
import { ArrowLeft, Building } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { getOrganization, Organization } from '@/lib/api';

export default function NewJobPage() {
  const { user, activeOrgId } = useAuth();
  const [org, setOrg] = useState<Organization | null>(null);

  useEffect(() => {
    async function fetchOrg() {
      if (activeOrgId) {
        try {
          const data = await getOrganization(activeOrgId);
          setOrg(data);
        } catch (error) {
          console.error('Failed to fetch org:', error);
        }
      }
    }
    fetchOrg();
  }, [activeOrgId]);

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 animate-in fade-in duration-500">
      <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
            <Link href="/jobs">
            <Button variant="ghost" size="sm" className="pl-0 hover:pl-1 transition-all">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Jobs
            </Button>
            </Link>
            <div>
                <h1 className="text-2xl font-bold text-foreground">Create New Job</h1>
                {org && (
                    <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                        <Building size={12} />
                        Posting for <span className="font-medium text-gray-700 dark:text-gray-300">{org.name}</span>
                    </p>
                )}
            </div>
        </div>
      </div>
      
      <div className="bg-card rounded-xl shadow-sm border border-border p-1">
          <CreateJobWizard />
      </div>
    </div>
  );
}

