import React from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import Link from 'next/link';
import { Users, Briefcase, BarChart, Clock } from 'lucide-react';

export default function HRHeadDashboard() {
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100 mb-4">Organization Overview</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-6 border-l-4 border-l-blue-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Total Active Jobs</p>
              <h3 className="text-2xl font-bold mt-1 text-foreground">12</h3>
            </div>
            <div className="p-3 bg-blue-100 text-blue-600 rounded-full dark:bg-blue-900/30">
              <Briefcase size={20} />
            </div>
          </div>
          <Link href="/jobs" className="text-blue-600 text-sm font-medium mt-4 inline-block hover:underline">View All Jobs &rarr;</Link>
        </Card>

        <Card className="p-6 border-l-4 border-l-indigo-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Active Candidates</p>
              <h3 className="text-2xl font-bold mt-1 text-foreground">145</h3>
            </div>
            <div className="p-3 bg-indigo-100 text-indigo-600 rounded-full dark:bg-indigo-900/30">
              <Users size={20} />
            </div>
          </div>
          <Link href="/candidates" className="text-indigo-600 text-sm font-medium mt-4 inline-block hover:underline">View Candidates &rarr;</Link>
        </Card>

        <Card className="p-6 border-l-4 border-l-purple-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Avg Time-to-Hire</p>
              <h3 className="text-2xl font-bold mt-1 text-foreground">18 Days</h3>
            </div>
            <div className="p-3 bg-purple-100 text-purple-600 rounded-full dark:bg-purple-900/30">
              <Clock size={20} />
            </div>
          </div>
          <span className="text-purple-600 text-sm font-medium mt-4 inline-block">12% faster than last month</span>
        </Card>

        <Card className="p-6 border-l-4 border-l-green-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground font-medium">Organization</p>
              <h3 className="text-2xl font-bold mt-1 text-foreground">Analytics</h3>
            </div>
            <div className="p-3 bg-green-100 text-green-600 rounded-full dark:bg-green-900/30">
              <BarChart size={20} />
            </div>
          </div>
          <Link href="/analytics" className="text-green-600 text-sm font-medium mt-4 inline-block hover:underline">View Reports &rarr;</Link>
        </Card>
      </div>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
         <Card className="p-6 border border-gray-100 shadow-sm dark:border-gray-800">
            <h3 className="text-lg font-semibold mb-4">Department Performance</h3>
            <div className="text-muted-foreground text-sm py-8 text-center bg-gray-50 dark:bg-gray-800 rounded-lg">
               Detailed charts will be available in the Analytics section.
            </div>
            <Link href="/analytics" className="mt-4 block text-center text-blue-600 font-medium hover:underline">Go to Analytics</Link>
         </Card>
         <Card className="p-6 border border-gray-100 shadow-sm dark:border-gray-800">
            <h3 className="text-lg font-semibold mb-4">Recent Hiring Activity</h3>
            <ul className="space-y-3">
               <li className="flex justify-between items-center text-sm border-b pb-2 dark:border-gray-700">
                  <span className="text-gray-700 dark:text-gray-300">Software Engineer offered</span>
                  <span className="text-muted-foreground">2 hrs ago</span>
               </li>
               <li className="flex justify-between items-center text-sm border-b pb-2 dark:border-gray-700">
                  <span className="text-gray-700 dark:text-gray-300">Product Manager interview scheduled</span>
                  <span className="text-muted-foreground">5 hrs ago</span>
               </li>
               <li className="flex justify-between items-center text-sm">
                  <span className="text-gray-700 dark:text-gray-300">Data Analyst position opened</span>
                  <span className="text-muted-foreground">1 day ago</span>
               </li>
            </ul>
         </Card>
      </div>
    </div>
  );
}
