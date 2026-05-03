'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

export default function SignupPage() {
  return (
    <div className="w-full">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-bold text-foreground mb-2">Choose Signup Type</h1>
        <p className="text-gray-600 dark:text-gray-400">Create an account as a candidate or as an organization owner.</p>
      </div>

      <Card>
        <div className="p-6 md:p-8 space-y-4">
          <div className="rounded-lg border border-border p-4">
            <h3 className="text-lg font-semibold text-foreground">Candidate Signup</h3>
            <p className="text-sm text-muted-foreground mt-1">Apply for jobs and manage your applications.</p>
            <Link href="/signup/candidate" className="block mt-4">
              <Button fullWidth variant="outline">Sign up as Candidate</Button>
            </Link>
          </div>

          <div className="rounded-lg border border-border p-4">
            <h3 className="text-lg font-semibold text-foreground">Organization Signup</h3>
            <p className="text-sm text-muted-foreground mt-1">Creates an organization account as <strong>Super Admin</strong>.</p>
            <Link href="/signup/organization" className="block mt-4">
              <Button fullWidth>Sign up as Organization</Button>
            </Link>
          </div>

          <p className="text-xs text-muted-foreground">
            HR Head, HR Manager, Hiring Manager, and Interviewer accounts are created through team invitations by Super Admin.
          </p>

          <p className="text-center text-sm text-gray-600 dark:text-gray-400 pt-2">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-blue-600 hover:text-blue-500 dark:text-blue-400 dark:hover:text-blue-300">
              Sign in
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}
