'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/Table';
import { getDepartments, createDepartment, deleteDepartment, Department } from '@/lib/api';

import { useAuth } from '@/lib/auth';
import { useParams } from 'next/navigation';

export default function DepartmentsPage() {
  const params = useParams();
  const orgId = params?.orgId as string;
  const { user } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [newDeptName, setNewDeptName] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const fetchDepartments = async () => {
    if (!orgId) return;
    try {
      const data = await getDepartments(orgId);
      setDepartments(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDepartments();
  }, [orgId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim() || !orgId) return;

    setIsCreating(true);
    try {
      await createDepartment(orgId, { name: newDeptName, memberCount: 0 });
      setNewDeptName('');
      await fetchDepartments();
    } catch (err) {
      console.error(err);
      alert('Failed to create department');
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!orgId) return;
    if (!confirm('Are you sure you want to delete this department?')) return;
    try {
      await deleteDepartment(orgId, id);
      await fetchDepartments();
    } catch (err) {
      console.error(err);
      alert('Failed to delete department');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Departments</h1>
          <p className="text-muted-foreground">Manage your organization's internal structure.</p>
        </div>
      </div>

      <Card className="p-6">
        <form onSubmit={handleCreate} className="flex gap-4 items-end mb-6">
          <div className="flex-1">
            <Input
              label="New Department Name"
              value={newDeptName}
              onChange={(e) => setNewDeptName(e.target.value)}
              placeholder="e.g. Engineering, Marketing"
            />
          </div>
          <Button type="submit" isLoading={isCreating} disabled={!newDeptName.trim()}>
            Add Department
          </Button>
        </form>

        {loading ? (
          <div>Loading departments...</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Members</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {departments.length === 0 ? (
                  <TableRow key="empty">
                      <td colSpan={4} className="px-6 py-4 text-center text-sm text-muted-foreground">No departments found.</td>
                  </TableRow>
              ) : (
                  departments.map((dept) => (
                  <TableRow key={dept.id}>
                      <TableCell className="font-medium">{dept.name}</TableCell>
                      <TableCell>{dept.memberCount || 0} Members</TableCell>
                      <TableCell>{dept.managerId || 'Unassigned'}</TableCell>
                      <TableCell>
                      <button 
                          onClick={() => handleDelete(dept.id)}
                          className="text-red-600 hover:text-red-900 text-sm font-medium"
                      >
                          Delete
                      </button>
                      </TableCell>
                  </TableRow>
                  ))
              )}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}
