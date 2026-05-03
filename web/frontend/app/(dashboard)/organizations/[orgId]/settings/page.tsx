'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { getOrganization, updateOrganization, Organization } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function OrganizationSettings() {
  const params = useParams();
  const orgId = params?.orgId as string;
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'Super Admin';
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [org, setOrg] = useState<Organization | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);

  useEffect(() => {
    async function fetchOrg() {
      if (!orgId) {
        setLoading(false);
        return;
      }
      try {
        const data = await getOrganization(orgId);
        setOrg(data);
      } catch (e) {
        console.error("Failed to fetch org", e);
      } finally {
        setLoading(false);
      }
    }
    fetchOrg();
  }, [orgId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!org) return;

    setSaving(true);
    try {
      if (logoFile) {
          const { url } = await import('@/lib/api').then(m => m.uploadOrganizationLogo(org.id, logoFile));
          org.logo = url;
      }
      
      await updateOrganization(org.id, org);
      alert('Organization settings updated successfully');
    } catch (error) {
       console.error(error);
      alert('Failed to update settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>Loading settings...</div>;
  if (!org) return <div>Organization not found</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Company Profile</h1>
          <p className="text-muted-foreground">Manage your organization details and branding.</p>
        </div>
      </div>

      <Card className="dark:bg-gray-900 border-border">
        <form onSubmit={handleSubmit} className="space-y-6">
          <fieldset disabled={!isSuperAdmin}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Input
              label="Company Name"
              value={org.name}
              onChange={(e) => setOrg({ ...org, name: e.target.value })}
              required
            />
            <Input
              label="Website Domain"
              value={org.domain || ''}
              onChange={(e) => setOrg({ ...org, domain: e.target.value })}
              required
            />
             <Input
              label="LinkedIn URL"
              value={org.linkedin_url || ''}
              onChange={(e) => setOrg({ ...org, linkedin_url: e.target.value })}
              placeholder="https://linkedin.com/company/..."
            />
            <Input
              label="Industry"
              value={org.industry || ''}
              onChange={(e) => setOrg({ ...org, industry: e.target.value })}
            />
            
            <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Logo</label>
                <div className="flex items-center space-x-4">
                    {org.logo && (
                        <div className="w-12 h-12 rounded-lg border overflow-hidden">
                            <img src={org.logo} alt="Logo" className="w-full h-full object-cover" />
                        </div>
                    )}
                    <input 
                        type="file" 
                        accept="image/*"
                        onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                        className="text-sm text-muted-foreground file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 dark:file:bg-blue-900/20 dark:file:text-blue-400"
                    />
                </div>
            </div>

            <div className="flex flex-col space-y-1">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Company Size</label>
              <select
                className="w-full px-3 py-2 border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-card dark:text-gray-100"
                value={org.employees || ''}
                onChange={(e) => setOrg({ ...org, employees: e.target.value })}
              >
                 <option value="" disabled>Select size</option>
                 <option value="1-50">1-50</option>
                 <option value="51-200">51-200</option>
                 <option value="201-500">201-500</option>
                 <option value="501-1000">501-1000</option>
                 <option value="1001-2000">1001-2000</option>
                 <option value="2000+">2000+</option>
              </select>
            </div>
            </div>
          </fieldset>

          {isSuperAdmin && (
            <div className="pt-4 border-t border-border flex justify-end">
              <Button type="submit" isLoading={saving}>
                Save Changes
              </Button>
            </div>
          )}
        </form>
      </Card>
    </div>
  );
}
