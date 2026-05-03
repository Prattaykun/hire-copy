import React from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuth } from '@/lib/auth';
import { Suspense } from 'react';
import { 
  LayoutDashboard, 
  Building2, 
  Users, 
  Briefcase, 
  FileCheck, 
  MessageSquare, 
  BarChart3, 
  Menu, 
  ChevronLeft, 
  LogOut,
  Settings,
  Contact,
  Calendar,
  TrendingUp
} from 'lucide-react';

interface SidebarProps {
  isCollapsed?: boolean;
  toggleCollapse?: () => void;
}

function SidebarContent({ isCollapsed = false, toggleCollapse }: SidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, activeOrgId, logout, isLoading } = useAuth();
  const [imageError, setImageError] = React.useState(false);

  const isCandidate = user?.role?.toLowerCase() === 'candidate' || !user?.role;
  const isAdmin = user?.role === 'Super Admin' || user?.role === 'Org Admin';
  const isHR = user?.role === 'HR Head' || user?.role === 'HR Manager';
  const canAccessHiringPanel = user?.role === 'Super Admin' || user?.role === 'HR Head' || user?.role === 'HR Manager' || user?.role === 'Hiring Manager';

  let navItems = isCandidate ? [
    { label: 'Dashboard', href: '/', icon: LayoutDashboard },
    { label: 'Find Jobs', href: '/find-jobs', icon: Briefcase },
    { label: 'My Applications', href: '/my-applications', icon: Calendar },
    { label: 'Settings', href: '/candidate-settings', icon: Settings },
  ] : [
    { label: 'Dashboard', href: '/', icon: LayoutDashboard },
    { label: 'Jobs', href: '/jobs', icon: Briefcase },
    { label: 'Candidates', href: '/candidates', icon: Contact },
    { label: 'Assessments', href: '/assessments', icon: FileCheck },
    { label: 'Interviews', href: '/interviews', icon: MessageSquare },
  ];

  // Role-specific employer additions
  if (!isCandidate) {
      navItems.push({ label: 'Interview Panel', href: '/interviews?panel=me', icon: MessageSquare });

      if (user?.role === 'Hiring Manager') {
        navItems.push({ label: 'My Jobs', href: '/jobs?scope=my', icon: Briefcase });
      }

      if (canAccessHiringPanel) {
        navItems.push({ label: 'Hiring Panel', href: '/hiring-panel', icon: Users });
      }

      if (isAdmin || isHR) {
          navItems.push({ label: 'Pipeline', href: '/pipeline', icon: TrendingUp });
          navItems.push({ label: 'Analytics', href: '/analytics', icon: BarChart3 });
          if (user?.role === 'Super Admin' || user?.role === 'HR Head') {
            navItems.push({ label: 'Success Metrics', href: '/success-metrics', icon: BarChart3 });
          }
          if (activeOrgId) {
             navItems.push({ label: 'Team', href: `/organizations/${activeOrgId}/team`, icon: Users });
          }
      }
      
      if (isAdmin) {
          navItems.push({ label: 'Organizations', href: '/organizations', icon: Building2 });
      }

      navItems.push({ label: 'Settings', href: '/settings', icon: Settings });
  }

  return (
    <div 
      className={`
        bg-background border-r border-border h-full flex flex-col transition-all duration-300 ease-in-out
        ${isCollapsed ? 'w-20' : 'w-64'}
      `}
    >
      {/* Header */}
      <div className="h-16 flex items-center justify-between px-4 border-b border-border">
        {!isCollapsed && (
          <span className="font-bold text-lg text-primary tracking-tight truncate">HiringAssistant</span>
        )}
        <button 
          onClick={toggleCollapse}
          className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground transition-colors"
        >
          {isCollapsed ? <Menu size={20} /> : <ChevronLeft size={20} />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-6 px-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          let isActive = pathname === item.href || (pathname !== '/' && pathname.startsWith(item.href));

          if (item.label === 'My Jobs') {
            isActive = pathname === '/jobs' && searchParams.get('scope') === 'my';
          } else if (item.label === 'Interview Panel') {
            isActive = pathname === '/interviews' && searchParams.get('panel') === 'me';
          } else if (item.label === 'Jobs') {
            isActive = pathname === '/jobs' && searchParams.get('scope') !== 'my';
          } else if (item.label === 'Interviews') {
            isActive = pathname === '/interviews' && searchParams.get('panel') !== 'me';
          }
          
          if (item.label === 'Team') {
            isActive = pathname.startsWith('/teams') || /^\/organizations\/[^\/]+\/team/.test(pathname);
          } else if (item.label === 'Organizations') {
            isActive = pathname.startsWith('/organizations') && !/^\/organizations\/[^\/]+\/team/.test(pathname);
          }

          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              title={isCollapsed ? item.label : ''}
              className={`
                flex items-center px-3 py-2.5 rounded-lg transition-all duration-200 font-medium
                ${isActive 
                  ? 'bg-primary/10 text-primary' 
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'}
                ${isCollapsed ? 'justify-center' : ''}
              `}
            >
              <Icon 
                size={22} 
                className={`
                  ${isActive ? 'stroke-[2.5px]' : 'stroke-2'}
                  ${!isCollapsed ? 'mr-3' : ''}
                `} 
              />
              
              {!isCollapsed && (
                <span className="font-medium text-sm truncate">{item.label}</span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer / User Profile */}
      <div className="p-4 border-t border-border">
        <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'space-x-3'}`}>
          {isLoading ? (
             <div className="w-full flex items-center space-x-3 animate-pulse">
                <div className="w-8 h-8 rounded-full bg-muted" />
                {!isCollapsed && (
                   <div className="flex-1 space-y-2">
                     <div className="h-3 bg-muted rounded w-3/4" />
                     <div className="h-2 bg-muted rounded w-1/2" />
                   </div>
                )}
             </div>
          ) : !user ? (
            <Link 
              href="/login"
              className={`flex items-center w-full p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors ${isCollapsed ? 'justify-center' : 'space-x-3'}`}
            >
              <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                <LogOut size={16} className="rotate-180" /> 
              </div>
              {!isCollapsed && (
                <span className="font-medium text-sm">Sign In</span>
              )}
            </Link>
          ) : (
            <>
              <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs ring-2 ring-background shadow-sm overflow-hidden flex-shrink-0">
                {user.avatar_url && !imageError ? (
                    <img 
                      src={user.avatar_url} 
                      alt={user.name} 
                      className="w-full h-full object-cover" 
                      onError={() => setImageError(true)}
                    />
                ) : (
                    user.name?.charAt(0).toUpperCase() || 'U'
                )}
              </div>
              {!isCollapsed && (
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{user.name}</p>
                  <p className="text-xs text-muted-foreground truncate capitalize">{user.role}</p>
                </div>
              )}
              {!isCollapsed && (
                <div className="flex items-center space-x-1">
                    <ThemeToggle />
                    <button 
                        onClick={logout}
                        className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"
                        title="Logout"
                    >
                        <LogOut size={18} />
                    </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  return (
    <Suspense fallback={
      <aside className={`h-screen bg-card border-r border-border transition-all duration-300 flex flex-col justify-between ${props.isCollapsed ? 'w-20' : 'w-64'}`}>
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="w-8 h-8 animate-pulse bg-muted rounded-full" />
        </div>
      </aside>
    }>
      <SidebarContent {...props} />
    </Suspense>
  );
}
