import React from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import Link from 'next/link';
import { Calendar, UserCheck, MessageSquarePlus } from 'lucide-react';

export default function InterviewerDashboard() {
  return (
    <div className="space-y-6">
      <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100 mb-4">Interviewer Portal</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card className="p-6 border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/20 dark:bg-indigo-900/10 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold dark:text-gray-100 flex items-center gap-2">
                <Calendar className="text-indigo-500" size={20} /> Upcoming Interviews
            </h3>
            <span className="bg-indigo-100 text-indigo-700 text-xs font-bold px-2 py-1 rounded-full dark:bg-indigo-900 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                2 Today
            </span>
          </div>
          <div className="space-y-3">
             <div className="p-4 border dark:border-gray-700 rounded-lg bg-card flex items-center justify-between shadow-sm">
                 <div>
                     <p className="font-semibold text-foreground">Alex Johnson</p>
                     <p className="text-sm text-muted-foreground">Frontend Developer Role</p>
                     <p className="text-xs font-medium text-indigo-600 mt-1">2:00 PM - 3:00 PM</p>
                 </div>
                 <div className="flex flex-col gap-2">
                     <Button size="sm" variant="outline" className="w-full">View Resume</Button>
                     <Button size="sm" className="w-full bg-indigo-600 hover:bg-indigo-700">Join Call</Button>
                 </div>
             </div>
             
             <div className="text-center mt-2">
                 <Link href="/interviews" className="text-indigo-600 text-sm hover:underline font-medium">View full schedule &rarr;</Link>
             </div>
          </div>
        </Card>

        <Card className="p-6 border-green-200 dark:border-green-900/50 bg-green-50/20 dark:bg-green-900/10 shadow-sm">
           <div className="flex items-center gap-2 mb-4">
                <MessageSquarePlus className="text-green-500" size={20} />
                <h3 className="text-lg font-semibold dark:text-gray-100">Pending Feedback</h3>
           </div>
           
           <div className="space-y-3">
               <div className="p-4 border border-green-200 dark:border-green-800/50 rounded-lg bg-card flex items-center justify-between shadow-sm max-w-full overflow-hidden">
                    <div className="min-w-0 pr-4">
                        <p className="font-semibold text-foreground truncate">David Smith</p>
                        <p className="text-sm text-muted-foreground truncate">Product Manager</p>
                        <p className="text-xs text-red-500 font-medium mt-1">Due Today</p>
                    </div>
                    <Button size="sm" className="bg-green-600 hover:bg-green-700 flex-shrink-0">Submit</Button>
               </div>
               <div className="text-center mt-2">
                 <Link href="/interviews" className="text-green-600 text-sm hover:underline font-medium">View all pending &rarr;</Link>
             </div>
           </div>
        </Card>
      </div>

      <div className="mt-8">
        <h3 className="text-lg font-semibold mb-3">Resources</h3>
        <Card className="p-6 text-center text-sm text-muted-foreground flex flex-col items-center justify-center min-h-[150px]">
            <UserCheck className="mb-2 text-gray-400" size={24} />
            <p className="mb-3">Prepare for your interviews with our standardized kits.</p>
            <Button variant="outline">View Interview Guidelines</Button>
        </Card>
      </div>
    </div>
  );
}
