'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export function SessionExpiredModal() {
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const handleSessionExpired = () => {
      setIsOpen(true);
    };

    window.addEventListener('session-expired', handleSessionExpired);

    return () => {
      window.removeEventListener('session-expired', handleSessionExpired);
    };
  }, []);

  const handleLogin = () => {
    setIsOpen(false);
    // Clear local storage to ensure fresh login
    localStorage.removeItem('user');
    router.push('/login');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-md animate-in fade-in zoom-in duration-300">
      <div className="bg-card border border-border rounded-xl shadow-2xl p-8 max-w-md w-full text-center space-y-6 relative overflow-hidden">
        {/* Cool decorative elements */}
        <div className="absolute -top-10 -right-10 w-32 h-32 bg-primary/20 rounded-full blur-3xl rounded-bl-3xl"></div>
        <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-secondary/20 rounded-full blur-3xl rounded-tr-3xl"></div>
        
        <div className="relative z-10">
          <div className="mx-auto w-16 h-16 bg-red-100/10 rounded-full flex items-center justify-center mb-4 ring-1 ring-red-500/20">
             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8 text-red-500">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z" />
            </svg>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-foreground">Session Expired</h2>
          <p className="text-muted-foreground">
            Your session has timed out due to inactivity. Please log in again to continue your work.
          </p>
        </div>

        <button
          onClick={handleLogin}
          className="relative z-10 w-full inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2 shadow-lg hover:shadow-primary/25"
        >
          Log In Again
        </button>
      </div>
    </div>
  );
}
