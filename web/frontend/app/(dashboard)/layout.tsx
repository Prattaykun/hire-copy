'use client';

import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/lib/auth";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
     if (!isLoading && user?.role?.toLowerCase() === 'candidate') {
         router.push('/find-jobs');
     }
  }, [user, isLoading, router]);


  // Only render for non-candidates (employers) or while loading auth state
  if (!isLoading && user?.role?.toLowerCase() === 'candidate') {
      return null;
  }

  return (
    <AppLayout>
        {children}
    </AppLayout>
  );
}
