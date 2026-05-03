import React from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import Link from 'next/link';
import { Briefcase, FileSearch, UserPlus, CheckCircle } from 'lucide-react';

export default function HRManagerDashboard() {
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100 mb-4">Recruitment Pipeline</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link href="/jobs" className="block">
            <Card className="p-6 border border-border hover:border-blue-500 hover:ring-1 hover:ring-blue-500 transition cursor-pointer h-full">
            <div className="flex flex-col items-center justify-center text-center h-full space-y-3 py-4">
                <div className="p-4 bg-blue-50 text-blue-600 rounded-full dark:bg-blue-900/20">
                    <Briefcase size={28} />
                </div>
                <h3 className="font-semibold text-foreground">Manage Jobs</h3>
                <p className="text-sm text-muted-foreground">View and edit active roles</p>
            </div>
            </Card>
        </Link>
        <Link href="/candidates" className="block">
            <Card className="p-6 border border-border hover:border-indigo-500 hover:ring-1 hover:ring-indigo-500 transition cursor-pointer h-full">
            <div className="flex flex-col items-center justify-center text-center h-full space-y-3 py-4">
                <div className="p-4 bg-indigo-50 text-indigo-600 rounded-full dark:bg-indigo-900/20">
                    <UserPlus size={28} />
                </div>
                <h3 className="font-semibold text-foreground">Candidate Funnel</h3>
                <p className="text-sm text-muted-foreground">Review applicants and source</p>
            </div>
            </Card>
        </Link>
        <Link href="/assessments" className="block">
            <Card className="p-6 border border-border hover:border-purple-500 hover:ring-1 hover:ring-purple-500 transition cursor-pointer h-full">
            <div className="flex flex-col items-center justify-center text-center h-full space-y-3 py-4">
                <div className="p-4 bg-purple-50 text-purple-600 rounded-full dark:bg-purple-900/20">
                    <FileSearch size={28} />
                </div>
                <h3 className="font-semibold text-foreground">Assessments</h3>
                <p className="text-sm text-muted-foreground">Setup required tests</p>
            </div>
            </Card>
        </Link>
        <Link href="/jobs/new" className="block">
            <Card className="p-6 border border-border hover:border-green-500 hover:ring-1 hover:ring-green-500 transition cursor-pointer h-full bg-green-50/50 dark:bg-green-900/10">
            <div className="flex flex-col items-center justify-center text-center h-full space-y-3 py-4">
                <div className="p-4 bg-green-100 text-green-600 rounded-full dark:bg-green-900/30">
                    <CheckCircle size={28} />
                </div>
                <h3 className="font-semibold text-foreground">Create New Job</h3>
                <p className="text-sm text-muted-foreground">Launch a new hiring pipeline</p>
            </div>
            </Card>
        </Link>
      </div>
      
      <div className="mt-8">
        <h3 className="text-lg font-semibold mb-4 text-gray-800 dark:text-gray-100">Recent Sourced Candidates</h3>
        <Card className="p-6">
            <p className="text-sm text-muted-foreground italic text-center py-6">Candidate pipeline data will appear here as they apply or get sourced.</p>
        </Card>
      </div>
    </div>
  );
}
