'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { Search } from 'lucide-react';
import SuperAdminDashboard from '@/components/dashboard/SuperAdminDashboard';
import HRHeadDashboard from '@/components/dashboard/HRHeadDashboard';
import HRManagerDashboard from '@/components/dashboard/HRManagerDashboard';
import HiringManagerDashboard from '@/components/dashboard/HiringManagerDashboard';
import InterviewerDashboard from '@/components/dashboard/InterviewerDashboard';

export default function Home() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
      return (
        <div className="p-8 flex items-center justify-center min-h-[50vh]">
          <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        </div>
      );
  }

  const role: string = user?.role || 'candidate';

  let DashboardComponent = null;

  switch (role) {
    case 'Super Admin':
      DashboardComponent = <SuperAdminDashboard />;
      break;
    case 'HR Head':
      DashboardComponent = <HRHeadDashboard />;
      break;
    case 'HR Manager':
      DashboardComponent = <HRManagerDashboard />;
      break;
    case 'Hiring Manager':
      DashboardComponent = <HiringManagerDashboard />;
      break;
    case 'Interviewer':
      DashboardComponent = <InterviewerDashboard />;
      break;
    case 'Candidate':
    case 'candidate':
    default:
      DashboardComponent = (
        <section className="p-6 bg-card border border-border rounded-lg shadow">
          <h2 className="text-xl font-semibold mb-4 text-gray-700 dark:text-gray-300">Welcome back!</h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            Find your next career opportunity and manage your applications.
          </p>
          <div className="flex gap-4">
              <Link href="/find-jobs">
                  <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                      <Search size={18} className="mr-2" />
                      Explore Jobs
                  </Button>
              </Link>
          </div>
        </section>
      );
  }

  return (
    <main className="min-h-screen p-8 bg-gray-50 dark:bg-gray-950">
      <div className="mb-6 flex justify-between items-end">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100">
              {role === 'Candidate' || role === 'candidate' ? 'Candidate Dashboard' : `${role} Dashboard`}
          </h1>
          <p className="text-muted-foreground mt-1">Hello, {user?.name || 'User'}! Welcome to your specialized portal.</p>
        </div>
      </div>

      {DashboardComponent}
    </main>
  );
}
