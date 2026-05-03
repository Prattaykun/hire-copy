import React, { useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { ExternalLink, Mail, Building, Sparkles } from 'lucide-react';

interface CandidateCardProps {
  candidate: any;
  job?: { id: string, title: string };
  onInvite?: (candidate: any) => void;
  onFeedback?: (candidate: any) => void;
}

export const CandidateCard: React.FC<CandidateCardProps> = ({ candidate, job, onInvite, onFeedback }) => {
  const [isAnalysisOpen, setIsAnalysisOpen] = useState(false);

  const profileUrl = candidate.linkedin_url;

  const getProfilePlatformLabel = () => {
    const sourceText = (candidate.source || '').toLowerCase();
    const urlText = (profileUrl || '').toLowerCase();

    if (sourceText.includes('github') || urlText.includes('github.com')) return 'GitHub Profile';
    if (sourceText.includes('linkedin') || urlText.includes('linkedin.com')) return 'LinkedIn Profile';
    return 'Profile';
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'bg-green-100 text-green-800 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-900';
    if (score >= 50) return 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-400 dark:border-yellow-900';
    return 'bg-red-100 text-red-800 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-900';
  };

  const showInvite = ['Sourced', 'Applied', 'Assessment Completed'].includes(candidate.status);
  const showFeedback = ['Interview Scheduled', 'Invited', 'Interview Completed'].includes(candidate.status);

  return (
    <>
    <Card className="p-5 border hover:shadow-lg transition-all duration-300 dark:bg-gray-800 dark:border-gray-700 flex flex-col h-full relative">
      <div className="flex justify-between items-start mb-4">
        <div className="flex-1">
          <h3 className="font-bold text-lg text-foreground line-clamp-1" title={`${candidate.first_name} ${candidate.last_name}`}>
            {candidate.first_name} {candidate.last_name}
          </h3>
          
          <div className="space-y-1.5 mt-2">
             {job && (
                <div className="mb-2">
                    <a href={`/jobs/${job.id}`} className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-100 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-900/50 hover:underline">
                        <span className="opacity-70">For:</span> {job.title} <ExternalLink size={10} />
                    </a>
                </div>
             )}
             
             <p className="text-xs text-muted-foreground flex items-center gap-2">
                <span className="font-medium bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded text-[10px] uppercase tracking-wide">{candidate.status || 'Sourced'}</span>
                {profileUrl && (
                  <a href={profileUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-700 hover:underline flex items-center transition-colors">
                    {getProfilePlatformLabel()} <ExternalLink size={10} className="ml-1" />
                  </a>
                )}
             </p>
             
             {candidate.email && !candidate.email.includes("example.com") && (
                 <p className="text-xs text-gray-600 dark:text-gray-300 flex items-center gap-2 truncate" title={candidate.email}>
                    <Mail size={12} className="opacity-70" /> {candidate.email}
                 </p>
             )}
          </div>
        </div>
        
        <div className={`px-2.5 py-1 rounded-lg font-bold text-xs border ${getScoreColor(candidate.ai_score || 0)} whitespace-nowrap ml-2`}>
          {candidate.ai_score ? `${candidate.ai_score}% Match` : 'N/A'}
        </div>
      </div>

      <div className="mt-auto pt-4 flex flex-col gap-3">
        <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => setIsAnalysisOpen(true)} 
            className="text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 w-full justify-start"
        >
          <Sparkles size={14} className="mr-1.5 text-purple-500" />
          View Analysis
        </Button>
        
        <div className="grid grid-cols-2 gap-3">
           <Button variant="outline" size="sm" className="text-xs h-9 px-3 border-border text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 w-full">Exclude</Button>
           
           {showInvite && (
               <Button size="sm" onClick={() => onInvite?.(candidate)} className="text-xs h-9 px-3 bg-blue-600 hover:bg-blue-700 text-white shadow-sm w-full">Invite</Button>
           )}

           {showFeedback && (
               <Button size="sm" onClick={() => onFeedback?.(candidate)} className="text-xs h-9 px-3 bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm w-full">Feedback</Button>
           )}
           
           {!showInvite && !showFeedback && (
               <Button size="sm" disabled className="text-xs h-9 px-3 w-full opacity-50 cursor-not-allowed">Review</Button>
           )}
        </div>
      </div>
    </Card>

    <Dialog open={isAnalysisOpen} onOpenChange={setIsAnalysisOpen}>
        <DialogContent className="max-w-2xl">
            <DialogHeader>
                <DialogTitle>AI Candidate Analysis</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
                <div className="flex items-start gap-4 pb-4 border-b border-border">
                    <div className="flex-1">
                        <h3 className="text-lg font-bold text-foreground uppercase">{candidate.first_name} {candidate.last_name}</h3>
                        <div className="flex flex-wrap gap-2 mt-1">
                             {profileUrl && (
                                <a href={profileUrl} target="_blank" rel="noopener noreferrer" className="text-xs flex items-center text-blue-600 hover:underline">
                                  <ExternalLink size={12} className="mr-1" /> {getProfilePlatformLabel()}
                                 </a>
                            )}
                            {candidate.organization_name && (
                                <span className="text-xs text-muted-foreground flex items-center">
                                    <Building size={12} className="mr-1" /> {candidate.organization_name}
                                </span>
                            )}
                        </div>
                    </div>
                    <div className={`px-2.5 py-1.5 rounded-lg text-center ${
                         (candidate.ai_score || 0) >= 80 ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400' : 
                         (candidate.ai_score || 0) >= 50 ? 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400' : 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400'
                    }`}>
                        <span className="block text-xl font-bold">{candidate.ai_score || 0}%</span>
                        <span className="text-[10px] uppercase font-bold tracking-wider">Match</span>
                    </div>
                </div>
                
                <div>
                    <h4 className="text-sm font-semibold text-foreground mb-2 flex items-center">
                        <Sparkles size={14} className="mr-2 text-purple-500" />
                        AI Rationale
                    </h4>
                    <div className="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 text-sm leading-relaxed text-gray-700 dark:text-gray-300 max-h-[60vh] overflow-y-auto">
                        {candidate.ai_rationale || "No specific rationale was generated for this candidate."}
                    </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                    <Button variant="outline" onClick={() => setIsAnalysisOpen(false)}>Close</Button>
                </div>
            </div>
        </DialogContent>
    </Dialog>
    </>
  );
};
