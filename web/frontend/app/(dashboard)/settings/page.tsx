'use client';

import React, { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { getProfile, updateProfile } from '@/lib/api';

export default function UserSettingsPage() {
  const { user, setSession } = useAuth();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    role: '',
    cal_key: '',
    cal_username: '',
  });

  useEffect(() => {
     if (user) {
         // Fetch latest profile here if needed, or use session data
         // Assuming session data is mostly up-to-date, but better to fetch afresh
         const fetchProfile = async () => {
             try {
                const data = await getProfile(user.token as string);
                setFormData({
                    name: data.name || '',
                    role: data.role || '',
                    cal_key: data.cal_key || '',
                    cal_username: data.cal_username || '',
                });
             } catch (e) {
                 console.error("Failed to load full profile", e);
             }
         }
         fetchProfile();
     }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.token) return;

    setLoading(true);
    try {
      const updatedProfile = await updateProfile({
          cal_key: formData.cal_key,
          cal_username: formData.cal_username,
      }, user.token as string);
      
      // Update local session
      setSession({
          ...user,
          cal_key: updatedProfile.cal_key,
          cal_username: updatedProfile.cal_username,
      } as any);
      
      alert('Settings updated successfully');
    } catch (error) {
       console.error(error);
       alert('Failed to update settings');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Personal Settings</h1>
          <p className="text-muted-foreground">Manage your profile and integrations.</p>
        </div>
      </div>

      <Card className="dark:bg-gray-900 border-border">
        <form onSubmit={handleSubmit} className="space-y-6">
            <h3 className="text-lg font-medium text-foreground mb-4 border-b pb-2">Profile Information</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Input
                    label="Full Name"
                    value={formData.name}
                    disabled
                    onChange={() => {}} // Disabled for now, handled by auth/DB sync
                />
                <Input
                    label="Current Role"
                    value={formData.role}
                    disabled
                    onChange={() => {}} 
                />
            </div>

            <h3 className="text-lg font-medium text-foreground mb-4 mt-8 border-b pb-2">Cal.com Integration</h3>
            <p className="text-sm text-muted-foreground mb-4">
               Connect your Cal.com account to easily schedule interviews with candidates. You can find your API key in your Cal.com settings under Security.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Input
                    label="Cal.com API Key"
                    type="password"
                    value={formData.cal_key}
                    onChange={(e) => setFormData({ ...formData, cal_key: e.target.value })}
                    placeholder="cal_..."
                />
                <Input
                    label="Cal.com Username"
                    value={formData.cal_username}
                    onChange={(e) => setFormData({ ...formData, cal_username: e.target.value })}
                    placeholder="john-doe"
                />
            </div>

            <div className="pt-4 border-t border-border flex justify-end">
                <Button type="submit" isLoading={loading}>
                Save Changes
                </Button>
            </div>
        </form>
      </Card>
    </div>
  );
}
