'use client';

import React, { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { getDepartments, Department } from '@/lib/api';
import { useAuth } from '@/lib/auth';

// Recursive component for tree structure
const OrgNode = ({ dept, allDepts }: { dept: Department; allDepts: Department[] }) => {
  const children = allDepts.filter((d) => d.parent_department_id === dept.id);

  return (
    <div className="flex flex-col items-center">
      <div className="border border-border bg-card shadow-sm rounded-lg p-4 w-48 text-center mb-4 transition hover:shadow-md">
        <h3 className="font-bold text-foreground">{dept.name}</h3>
        <p className="text-xs text-muted-foreground">{dept.memberCount || 0} Members</p>
        {dept.managerId && <p className="text-xs text-blue-600 mt-1">Mgr: {dept.managerId}</p>}
      </div>
      
      {children.length > 0 && (
        <div className="relative flex flex-col items-center">
          {/* Vertical line connecting to children */}
          <div className="w-px h-8 bg-gray-300 dark:bg-gray-600"></div>
          
          {/* Horizontal line connected children */}
          <div className="flex gap-8 relative">
             {/* Horizontal bar across top of children */}
             {children.length > 1 && (
                <div className="absolute top-0 left-12 right-12 h-px bg-gray-300 dark:bg-gray-600 -translate-y-[1px]"></div>
             )}
            
            {children.map((child) => (
              <div key={child.id} className="relative flex flex-col items-center pt-8">
                 {/* Vertical line from horizontal bar to child node */}
                 <div className="absolute top-0 w-px h-8 bg-gray-300 dark:bg-gray-600"></div>
                <OrgNode dept={child} allDepts={allDepts} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default function OrgChartPage() {
  const { user, activeOrgId } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (!activeOrgId) {
          setLoading(false);
          return;
      }
      try {
        const data = await getDepartments(activeOrgId);
        setDepartments(data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [activeOrgId]);

  const rootDepartments = departments.filter((d) => !d.parent_department_id);

  if (loading) return <div>Loading chart...</div>;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Organization Chart</h1>
          <p className="text-muted-foreground">Visual overview of department structure.</p>
        </div>
      </div>

      <Card className="p-8 overflow-x-auto min-h-[500px] flex justify-center bg-gray-50 dark:bg-gray-900/50 border-border">
        {departments.length === 0 ? (
          <div className="text-muted-foreground self-center">No departments found. Create some in the Departments tab.</div>
        ) : (
          <div className="flex gap-12">
            {rootDepartments.map((dept) => (
              <OrgNode key={dept.id} dept={dept} allDepts={departments} />
            ))}
          </div>
        )}
      </Card>
      
      <div className="text-center text-sm text-gray-400">
        * Simplified visualization.
      </div>
    </div>
  );
}
