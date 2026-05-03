'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { ThemeToggle } from './ThemeToggle';
import { LogOut, User, Menu, X, ChevronDown, Settings } from 'lucide-react';

export function MobileHeader() {
  const { user, logout, isLoading } = useAuth();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  return (
    <header className="md:hidden bg-card border-b border-border h-16 px-4 flex items-center justify-between sticky top-0 z-40">
      {/* Logo */}
      <Link href="/" className="font-bold text-lg text-blue-600 truncate">
        HiringAssistant
      </Link>

      {/* Right Side: Profile / Sign In */}
      <div className="flex items-center" ref={dropdownRef}>
        {isLoading ? (
          <div className="w-8 h-8 rounded-full bg-gray-200 dark:bg-gray-800 animate-pulse" />
        ) : (
          <div className="relative">
            <button 
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors focus:outline-none ring-2 ring-transparent focus:ring-blue-500"
              title={user ? "Profile Menu" : "Sign In Menu"}
            >
              {user && user.avatar_url ? (
                  <div className="w-full h-full rounded-full overflow-hidden">
                     <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
                  </div>
              ) : user ? (
                  <div className="w-full h-full rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center text-blue-600 dark:text-blue-300 font-bold text-xs">
                    {user.name?.charAt(0).toUpperCase() || 'U'}
                  </div>
              ) : (
                  <User size={20} className="text-gray-600 dark:text-gray-300" />
              )}
            </button>

            {/* Dropdown Menu */}
            {isDropdownOpen && (
              <div className="absolute right-0 mt-2 w-48 bg-card rounded-lg shadow-lg border border-border py-1 animation-fade-in-down origin-top-right">
                
                {/* Header (Only if logged in) */}
                {user && (
                    <div className="px-4 py-2 border-b border-border">
                    <p className="text-sm font-medium text-foreground truncate">{user.name}</p>
                    <p className="text-xs text-muted-foreground truncate capitalize">{user.role}</p>
                    </div>
                )}

                {/* Menu Items */}
                <div className="py-1">
                  {user ? (
                      <Link 
                        href="/profile" 
                        className="flex items-center px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
                        onClick={() => setIsDropdownOpen(false)}
                      >
                        <User size={16} className="mr-2" />
                        Profile
                      </Link>
                  ) : (
                    <Link 
                        href="/login" 
                        className="flex items-center px-4 py-2 text-sm text-primary hover:bg-gray-100 dark:hover:bg-gray-800 font-medium"
                        onClick={() => setIsDropdownOpen(false)}
                      >
                        <User size={16} className="mr-2" />
                        Sign In
                      </Link>
                  )}

                  <div className="flex items-center justify-between px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer">
                    <span className="flex items-center">
                       <Settings size={16} className="mr-2" />
                       Theme
                    </span>
                    <ThemeToggle /> 
                  </div>

                  {user && (
                      <button
                        onClick={() => {
                        logout();
                        setIsDropdownOpen(false);
                        }}
                        className="flex w-full items-center px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                    >
                        <LogOut size={16} className="mr-2" />
                        Sign Out
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
