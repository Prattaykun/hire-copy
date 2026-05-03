'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { getTeam, inviteTeamMember, User } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useParams } from 'next/navigation';

const getErrorMessage = (error: unknown) => {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Failed to send invite';
};

export default function TeamPage() {
  const params = useParams();
  const orgId = params?.orgId as string;
  const [team, setTeam] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [isInviting, setIsInviting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('Interviewer');
  const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  const { user } = useAuth();
  const canInvite = user?.role === 'Super Admin';

  useEffect(() => {
    async function loadTeam() {
      if (!orgId) return;
      try {
        const data = await getTeam(orgId);
        setTeam(data);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    }

    loadTeam();
  }, [orgId]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !canInvite) return;
    
    setIsSubmitting(true);
    setMessage(null);
    
    try {
      await inviteTeamMember(orgId, inviteEmail, inviteRole, user?.token || '');
      setMessage({ type: 'success', text: `Invitation sent to ${inviteEmail}` });
      setInviteEmail('');
      
      // Auto-hide success message after 3s
      setTimeout(() => {
          setMessage(null);
          setIsInviting(false);
      }, 3000);
      
    } catch (error) {
      setMessage({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getRoleBadgeVariant = (role: string) => {
     switch(role) {
        case 'Org Admin': 
        case 'Admin': return 'default';
        case 'HR Head': 
        case 'HR Manager': 
        case 'HR': return 'secondary';
        case 'Hiring Manager': return 'outline';
        default: return 'outline';
     }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Team Members</h1>
          <p className="text-muted-foreground">View and manage users in your organization.</p>
        </div>
        <Button onClick={() => setIsInviting(!isInviting)} disabled={!canInvite}>
            {isInviting ? 'Cancel' : 'Invite Member'}
        </Button>
      </div>

      {!canInvite && (
        <Card className="border-dashed bg-muted/30 text-sm text-muted-foreground">
          Only Super Admin can invite new team members.
        </Card>
      )}

      {isInviting && canInvite && (
        <Card className="p-4 mb-6 relative overflow-hidden">
            <h3 className="text-lg font-medium mb-4">Invite New Member</h3>
            
            {message && (
                <div className={`mb-4 px-4 py-3 rounded-md border text-sm ${message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700 dark:bg-green-900/30 dark:border-green-800 dark:text-green-400' : 'bg-red-50 border-red-200 text-red-700 dark:bg-red-900/30 dark:border-red-800 dark:text-red-400'}`}>
                    {message.text}
                </div>
            )}

            <form onSubmit={handleInvite} className="flex flex-col sm:flex-row gap-4 items-start sm:items-end">
                <div className="flex-1 w-full">
                    <Input 
                        label="Email Address" 
                        type="email" 
                        value={inviteEmail} 
                        onChange={(e) => setInviteEmail(e.target.value)} 
                        required 
                        disabled={isSubmitting}
                        placeholder="colleague@company.com"
                    />
                </div>
                <div className="w-full sm:w-48">
                    <div className="flex flex-col space-y-1">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Role</label>
                        <select 
                            className="w-full px-3 py-2 border border-input bg-background rounded-lg focus:outline-none focus:ring-2 focus:ring-ring text-foreground"
                            value={inviteRole}
                            onChange={(e) => setInviteRole(e.target.value)}
                            disabled={isSubmitting}
                        >
                            <option value="Super Admin">Super Admin</option>
                            <option value="HR Head">HR Head</option>
                            <option value="HR Manager">HR Manager</option>
                            <option value="Hiring Manager">Hiring Manager</option>
                            <option value="Interviewer">Interviewer</option>
                        </select>
                    </div>
                </div>
                <Button type="submit" disabled={isSubmitting || !inviteEmail.trim()} className="w-full sm:w-auto">
                    {isSubmitting ? (
                        <div className="flex items-center">
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin mr-2" />
                            Sending...
                        </div>
                    ) : 'Send Invite'}
                </Button>
            </form>
        </Card>
      )}

      {loading ? (
        <div>Loading...</div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {team.map((user) => (
              <TableRow key={user.id}>
                <TableCell className="font-medium">{user.name}</TableCell>
                <TableCell>{user.email}</TableCell>
                <TableCell>
                   <Badge variant={getRoleBadgeVariant(user.role)}>{user.role}</Badge>
                </TableCell>
                <TableCell>
                   <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium 
                      ${user.status === 'Active' ? 'text-green-700 bg-green-50' : 'text-yellow-700 bg-yellow-50'}`}>
                      {user.status || 'Active'}
                   </span>
                </TableCell>
                <TableCell>
                  <button className="text-muted-foreground hover:text-foreground mr-2">Edit</button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
