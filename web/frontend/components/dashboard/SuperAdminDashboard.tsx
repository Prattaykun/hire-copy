import React from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import Link from 'next/link';
import { Settings, Users, Activity, BarChart3 } from 'lucide-react';

export default function SuperAdminDashboard() {
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100 mb-4">Platform Administration</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-6 border-l-4 border-l-blue-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Organization</p>
              <h3 className="text-2xl font-bold mt-1 text-foreground">Setup</h3>
            </div>
            <div className="p-3 bg-blue-100 text-blue-600 rounded-full dark:bg-blue-900/30">
              <Settings size={20} />
            </div>
          </div>
          <Link href="/organization/settings" className="text-blue-600 text-sm font-medium mt-4 inline-block hover:underline">Manage Settings &rarr;</Link>
        </Card>

        <Card className="p-6 border-l-4 border-l-indigo-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Platform</p>
              <h3 className="text-2xl font-bold mt-1 text-foreground">Users</h3>
            </div>
            <div className="p-3 bg-indigo-100 text-indigo-600 rounded-full dark:bg-indigo-900/30">
              <Users size={20} />
            </div>
          </div>
          <Link href="/organization/team" className="text-indigo-600 text-sm font-medium mt-4 inline-block hover:underline">Manage Team &rarr;</Link>
        </Card>

        <Card className="p-6 border-l-4 border-l-green-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground font-medium">System Health</p>
              <h3 className="text-2xl font-bold mt-1 text-foreground">Active</h3>
            </div>
            <div className="p-3 bg-green-100 text-green-600 rounded-full dark:bg-green-900/30">
              <Activity size={20} />
            </div>
          </div>
          <span className="text-green-600 text-sm font-medium mt-4 inline-block">All systems operational</span>
        </Card>

        <Card className="p-6 border-l-4 border-l-purple-600">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Platform</p>
              <h3 className="text-2xl font-bold mt-1 text-foreground">Metrics</h3>
            </div>
            <div className="p-3 bg-purple-100 text-purple-600 rounded-full dark:bg-purple-900/30">
              <BarChart3 size={20} />
            </div>
          </div>
          <Link href="/analytics" className="text-purple-600 text-sm font-medium mt-4 inline-block hover:underline">View Analytics &rarr;</Link>
        </Card>
      </div>

      <div className="mt-8">
        <h3 className="text-lg font-semibold mb-3">Quick Actions</h3>
        <div className="flex gap-4">
           <Link href="/organization/team"><Button>Invite Users</Button></Link>
           <Link href="/organization/departments"><Button variant="outline">Manage Departments</Button></Link>
        </div>
      </div>
    </div>
  );
}
