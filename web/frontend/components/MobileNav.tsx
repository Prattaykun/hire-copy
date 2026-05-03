'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { 
  LayoutDashboard, 
  Building2, 
  Briefcase, 
  Users, 
  FileCheck, 
  BarChart3,
  Settings
} from 'lucide-react';

export function MobileNav() {
  const pathname = usePathname();

  const { user } = useAuth();
  const isCandidate = user?.role?.toLowerCase() === 'candidate' || !user?.role;
  const canSeeSuccessMetrics = user?.role === 'Super Admin' || user?.role === 'HR Head';

  const navItems = isCandidate ? [
    { label: 'Dash', href: '/', icon: LayoutDashboard },
    { label: 'Find', href: '/find-jobs', icon: Briefcase },
    { label: 'Settings', href: '/candidate-settings', icon: Settings },
  ] : [
    { label: 'Dash', href: '/', icon: LayoutDashboard },
    { label: 'Jobs', href: '/jobs', icon: Briefcase },
    { label: 'Cands', href: '/candidates', icon: Users },
    { label: 'Org', href: '/organization/settings', icon: Building2 },
    ...(canSeeSuccessMetrics ? [{ label: 'Success', href: '/success-metrics', icon: BarChart3 }] : []),
    { label: 'Assess', href: '/assessments', icon: FileCheck },
  ];

  return (
    <div className="bg-card border-t border-border px-4 py-2 flex justify-between items-center shadow-[0_-1px_3px_rgba(0,0,0,0.05)] dark:shadow-[0_-1px_3px_rgba(0,0,0,0.2)]">
      {navItems.map((item) => {
        const Icon = item.icon;
        const isActive = pathname === item.href || (pathname.startsWith(item.href) && item.href !== '/');
        
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`
              flex flex-col items-center justify-center space-y-1 w-full
              ${isActive 
                ? 'text-primary' 
                : 'text-muted-foreground hover:text-foreground dark:hover:text-gray-100'}
            `}
          >
            <Icon size={20} className={isActive ? 'stroke-[2.5px]' : 'stroke-2'} />
            <span className="text-[10px] font-medium">{item.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
