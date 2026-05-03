'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { createOrganization, uploadOrganizationLogo, uploadOrganizationLogoFromDomain } from '@/lib/api';

export default function NewOrganizationPage() {
  const router = useRouter();
  const { user, setSession, setActiveOrgId } = useAuth();
  
  const [saving, setSaving] = useState(false);
    const [logoFile, setLogoFile] = useState<File | null>(null);
  const [uploadedLogoPreview, setUploadedLogoPreview] = useState('');
  const [org, setOrg] = useState({
     name: '',
     domain: '',
      linkedin_url: '',
     industry: '',
     employees: ''
  });

    const faviconUrl = org.domain.trim()
     ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(org.domain.trim())}&sz=128`
     : '';

    useEffect(() => {
      if (!logoFile) {
        setUploadedLogoPreview('');
        return;
      }
      const objectUrl = URL.createObjectURL(logoFile);
      setUploadedLogoPreview(objectUrl);
      return () => URL.revokeObjectURL(objectUrl);
    }, [logoFile]);

    const previewLogo = uploadedLogoPreview || faviconUrl || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.token) return;

    setSaving(true);
    try {
      const newOrg = await createOrganization(org, user.token);

      if (logoFile) {
        await uploadOrganizationLogo(newOrg.id, logoFile);
      } else if (org.domain.trim()) {
        await uploadOrganizationLogoFromDomain(newOrg.id, org.domain, 128, user.token);
      }
      
      // The backend adds this org to the user's organization_ids. We need to update user context.
      const updatedUser = { ...user };
      if (!updatedUser.organization_id) {
          updatedUser.organization_id = [];
      }
      if (!updatedUser.organization_id.includes(newOrg.id)) {
          updatedUser.organization_id.push(newOrg.id);
      }
      setSession(updatedUser);
      setActiveOrgId(newOrg.id);
      
      alert('Organization created successfully!');
      router.push(`/organizations/${newOrg.id}/settings`);
    } catch (error) {
      console.error(error);
      alert('Failed to create organization');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-10 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground">Create New Organization</h1>
        <p className="text-muted-foreground mt-2">
          Set up a new workspace for your team. You can manage multiple organizations from your account.
        </p>
      </div>

      <Card className="dark:bg-gray-900 border-border">
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Input
                label="Company Name"
                value={org.name}
                onChange={(e) => setOrg({ ...org, name: e.target.value })}
                required
                placeholder="Acme Corp"
              />
              <Input
                label="Website Domain"
                value={org.domain}
                onChange={(e) => setOrg({ ...org, domain: e.target.value })}
                required
                placeholder="acme.com"
              />
              <Input
                label="LinkedIn URL"
                value={org.linkedin_url}
                onChange={(e) => setOrg({ ...org, linkedin_url: e.target.value })}
                placeholder="https://www.linkedin.com/company/acme"
              />
              <Input
                label="Industry"
                value={org.industry}
                onChange={(e) => setOrg({ ...org, industry: e.target.value })}
                placeholder="Software Development"
              />
              
              <div className="flex flex-col space-y-1">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Company Size</label>
                <select
                  className="w-full px-3 py-2 border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-card dark:text-gray-100"
                  value={org.employees}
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

            <div className="space-y-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between rounded-lg border border-border p-3">
                <div>
                  <p className="text-sm font-medium text-foreground">Auto logo from domain</p>
                  <p className="text-xs text-muted-foreground">
                    If no uploaded logo is provided, we fetch favicon from your domain and store it in uploads.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLogoFile(null)}
                  disabled={!faviconUrl}
                >
                  Use Domain Favicon
                </Button>
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Upload Logo (optional)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                  className="w-full text-sm text-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-card file:px-3 file:py-2 file:text-sm file:font-medium"
                />
              </div>

              {previewLogo && (
                <div className="flex items-center gap-3 rounded-lg border border-border p-3">
                  <img src={previewLogo} alt="Logo preview" className="h-10 w-10 rounded object-cover" />
                  <p className="text-sm text-muted-foreground truncate">{logoFile ? logoFile.name : `favicon from ${org.domain.trim()}`}</p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-border flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={() => router.push('/organizations')}>
                Cancel
              </Button>
              <Button type="submit" isLoading={saving}>
                Create Organization
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
