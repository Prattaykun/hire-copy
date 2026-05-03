'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/lib/auth';
import { getJobs, searchJobs, Job } from '@/lib/api';
import { Search, MapPin, Building, Calendar, DollarSign, Filter } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function FindJobsPage() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [filteredJobs, setFilteredJobs] = useState<Job[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('');

  useEffect(() => {
    // If not authenticated or logged in as non-candidate, you might want to redirect.
    // For now, allow anyone to view published jobs.
    if (!isAuthLoading) {
      fetchJobs();
    }
  }, [isAuthLoading]);

  const fetchJobs = async () => {
    setIsLoading(true);
    try {
      // Fetch all published jobs without specifying an organization ID
      const jobsData = await getJobs(undefined, 'Published');
      setJobs(jobsData);
      setFilteredJobs(jobsData);
    } catch (error) {
      console.error('Failed to fetch jobs:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(async () => {
        let filtered = jobs;
        
        if (searchQuery) {
            setIsLoading(true);
            try {
                // Semantic Search against all organizations globally
                const semanticJobs = await searchJobs(searchQuery, undefined as any);
                filtered = semanticJobs;
            } catch (error) {
                console.error("Semantic search failed:", error);
            } finally {
                setIsLoading(false);
            }
        }
        
        if (locationFilter) {
            filtered = filtered.filter(job => 
                job.location && job.location.toLowerCase().includes(locationFilter.toLowerCase())
            );
        }
        setFilteredJobs(filtered);
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, locationFilter, jobs]);

  if (isAuthLoading || isLoading) {
      return (
        <div className="p-8 flex items-center justify-center min-h-[50vh]">
          <div className="flex flex-col items-center gap-4">
             <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
             <p className="text-muted-foreground">Loading open positions...</p>
          </div>
        </div>
      );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-8 animate-in fade-in duration-500">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-foreground flex items-center gap-3">
            Find Your Next Great Opportunity
        </h1>
        <p className="text-muted-foreground mt-2">
            Explore active positions matched to your skills and preferences.
        </p>
      </div>

      {/* Filters Section */}
      <Card className="p-4 bg-card border border-border flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input 
                  type="text" 
                  placeholder="Search by job title, skills, or keywords..." 
                  className="w-full pl-10 pr-4 py-2 border border-input rounded-md bg-transparent text-foreground focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
              />
          </div>
          <div className="relative md:w-64">
              <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input 
                  type="text" 
                  placeholder="Location (e.g. Remote)" 
                  className="w-full pl-10 pr-4 py-2 border border-input rounded-md bg-transparent text-foreground focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
                  value={locationFilter}
                  onChange={(e) => setLocationFilter(e.target.value)}
              />
          </div>
          <Button variant="outline" className="hidden md:flex shrink-0">
             <Filter size={16} className="mr-2"/> More Filters
          </Button>
      </Card>

      <div className="flex justify-between items-center">
          <p className="text-gray-600 dark:text-gray-400 font-medium">
              Showing {filteredJobs.length} {filteredJobs.length === 1 ? 'job' : 'jobs'}
          </p>
      </div>

      {/* Jobs Grid */}
      {filteredJobs.length === 0 ? (
          <div className="text-center py-20 bg-gray-50 dark:bg-gray-900/50 rounded-lg border-dashed border-2">
              <div className="w-16 h-16 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
                  <Search size={32} />
              </div>
              <h3 className="text-lg font-medium text-foreground mb-2">No matching jobs found</h3>
              <p className="text-muted-foreground max-w-sm mx-auto">Try adjusting your filters or search terms to find more opportunities.</p>
              <Button variant="outline" className="mt-6" onClick={() => { setSearchQuery(''); setLocationFilter(''); }}>Clear Filters</Button>
          </div>
      ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredJobs.map((job) => (
              <Card key={job.id} className="group flex flex-col h-full hover:shadow-lg transition-all duration-300 border-border bg-card overflow-hidden relative">
                  {/* Provide link overlay */}
                  <Link href={`/find-jobs/${job.id}`} className="absolute inset-0 z-0" aria-label={`View job ${job.title}`}></Link>
                  
                  <div className="p-6 flex flex-col h-full relative z-10 pointer-events-none">
                      <div className="flex justify-between items-start mb-4">
                          <div className="flex items-center gap-3">
                              <div className="flex items-center justify-center w-12 h-12 bg-blue-100 dark:bg-blue-900/30 text-primary rounded-lg shrink-0 overflow-hidden text-xl font-bold">
                                  {job.organization?.logo_url ? (
                                      <img src={job.organization.logo_url} alt={job.organization?.name || 'Company'} className="w-full h-full object-cover" />
                                  ) : (
                                      <Building size={24} />
                                  )}
                              </div>
                              <div>
                                  <h3 className="font-semibold text-gray-900 dark:text-gray-100 line-clamp-1">{job.organization?.name || 'Unknown Organization'}</h3>
                              </div>
                          </div>
                      </div>
                      
                      <h3 className="text-xl font-bold text-foreground mb-2 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                          {job.title}
                      </h3>
                      
                      <p className="text-sm text-muted-foreground mb-6 line-clamp-3 flex-grow">
                          {job.description || "No description provided."}
                      </p>
                      
                      {/* Tags */}
                      {job.skills && job.skills.length > 0 && (
                          <div className="flex flex-wrap gap-2 mb-4">
                              {job.skills.slice(0, 3).map(skill => (
                                  <span key={skill} className="px-2 py-1 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 text-xs rounded-md">
                                      {skill}
                                  </span>
                              ))}
                              {job.skills.length > 3 && (
                                  <span className="px-2 py-1 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 text-xs rounded-md">
                                      +{job.skills.length - 3} more
                                  </span>
                              )}
                          </div>
                      )}

                      <div className="space-y-2 pt-4 border-t border-border mt-auto">
                         <div className="flex items-center text-xs text-muted-foreground">
                            <MapPin size={14} className="mr-2 opacity-70" />
                            {job.location || 'Remote'}
                            {job.work_arrangement && <span className="ml-1">({job.work_arrangement})</span>}
                         </div>
                         {job.salary_min && (
                             <div className="flex items-center text-xs text-muted-foreground">
                                <DollarSign size={14} className="mr-2 opacity-70" />
                                {job.salary_min.toLocaleString()} {job.salary_max ? `- ${job.salary_max.toLocaleString()}` : '+'} {job.salary_currency || 'USD'}
                             </div>
                         )}
                         <div className="flex items-center text-xs text-muted-foreground">
                            <Calendar size={14} className="mr-2 opacity-70" />
                            Posted {new Date(job.created_at || '').toLocaleDateString()}
                         </div>
                      </div>
                  </div>
              </Card>
          ))}
          </div>
      )}
    </div>
  );
}
