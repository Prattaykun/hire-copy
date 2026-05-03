'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { getProfile, updateCandidateMe, updateProfile } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { User, Mail, Save, FileText, CheckCircle2 } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function CandidateSettingsPage() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const router = useRouter();
  
  const [profileData, setProfileData] = useState({
      name: '',
      email: '',
      phone: '',
      linkedin_url: '',
      resume_url: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (!isAuthLoading) {
        if (!user || (user.role && user.role.toLowerCase() !== 'candidate')) {
            router.push('/login');
            return;
        }
        
        // Load initial profile data
        setProfileData({
            name: user.name || '',
            email: user.email || '',
            phone: '', // Typically fetched from detailed profile endpoint
            linkedin_url: '',
            resume_url: '',
        });
        
        // Fetch detailed backend profile if available
        if (user.token) {
            getProfile(user.token)
              .then(data => {
                  if (data) {
                      setProfileData(prev => ({
                          ...prev,
                          ...data
                      }));
                  }
              })
              .catch(console.error)
              .finally(() => setLoading(false));
        } else {
            setLoading(false);
        }
    }
  }, [user, isAuthLoading, router]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      setProfileData({ ...profileData, [e.target.name]: e.target.value });
      setSaveSuccess(false);
  };

  const handleSave = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!user?.token) return;
      
      setSaving(true);
      try {
          const nameParts = profileData.name.split(' ');
          await updateCandidateMe({
              first_name: nameParts[0] || '',
              last_name: nameParts.slice(1).join(' ') || '',
              linkedin_url: profileData.linkedin_url,
              resume_url: profileData.resume_url,
          }, user.token);

          // We also update the basic user table profile just for synchrony on Name
          await updateProfile({ name: profileData.name }, user.token).catch(() => {});
          
          setSaveSuccess(true);
          setTimeout(() => setSaveSuccess(false), 3000);
      } catch (error) {
          console.error('Failed to update profile', error);
          alert('Failed to save profile settings');
      } finally {
          setSaving(false);
      }
  };

  if (loading || isAuthLoading) {
      return (
          <div className="p-8 flex justify-center items-center h-[50vh]">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
      );
  }

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6 space-y-6 animate-in fade-in duration-500">
        <div>
            <h1 className="text-3xl font-bold tracking-tight">Profile Settings</h1>
            <p className="text-muted-foreground mt-1">Manage your personal information and application preferences.</p>
        </div>

        <form onSubmit={handleSave}>
            <Card className="border-border">
                <CardHeader>
                    <CardTitle>Personal Information</CardTitle>
                    <CardDescription>Update your contact info and professional links to stand out to employers.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                            <Label htmlFor="name">Full Name</Label>
                            <div className="relative">
                                <User className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                                <Input 
                                    id="name" 
                                    name="name" 
                                    value={profileData.name} 
                                    onChange={handleChange} 
                                    className="pl-10" 
                                    required 
                                />
                            </div>
                        </div>
                        
                        <div className="space-y-2">
                            <Label htmlFor="email">Email Address</Label>
                            <div className="relative">
                                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                                <Input 
                                    id="email" 
                                    name="email" 
                                    value={profileData.email} 
                                    className="pl-10 bg-muted/50 text-muted-foreground" 
                                    disabled 
                                    readOnly
                                    title="Email cannot be changed."
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="linkedin_url">LinkedIn URL (Optional)</Label>
                            <div className="relative">
                                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold" style={{ fontSize: '14px' }}>in</div>
                                <Input 
                                    id="linkedin_url" 
                                    name="linkedin_url" 
                                    value={profileData.linkedin_url || ''} 
                                    onChange={handleChange} 
                                    placeholder="https://linkedin.com/in/username"
                                    className="pl-10" 
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="resume_url">Resume Link (Optional)</Label>
                            <div className="relative">
                                <FileText className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                                <Input 
                                    id="resume_url" 
                                    name="resume_url" 
                                    value={profileData.resume_url || ''} 
                                    onChange={handleChange} 
                                    placeholder="Link to your portfolio or resume"
                                    className="pl-10" 
                                />
                            </div>
                        </div>
                    </div>
                </CardContent>
                <CardFooter className="flex justify-between border-t border-border bg-muted/20 px-6 py-4">
                    <p className="text-sm text-muted-foreground">Changes apply to all future applications.</p>
                    <div className="flex items-center gap-3">
                        {saveSuccess && (
                            <span className="text-sm text-green-600 flex items-center animate-in fade-in">
                                <CheckCircle2 size={16} className="mr-1" /> Saved!
                            </span>
                        )}
                        <Button type="submit" disabled={saving}>
                            {saving ? (
                                <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2"></div> Saving...</>
                            ) : (
                                <><Save size={16} className="mr-2" /> Save Changes</>
                            )}
                        </Button>
                    </div>
                </CardFooter>
            </Card>
        </form>
    </div>
  );
}
