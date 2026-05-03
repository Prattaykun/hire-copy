import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Label } from '@/components/ui/Label';
import { Textarea } from '@/components/ui/Textarea';
import { Loader2, Star } from 'lucide-react';
import { submitFeedback } from '@/lib/api';

interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidateId: string;
  candidateName: string;
  jobId: string;
  onFeedbackSuccess: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose, candidateId, candidateName, jobId, onFeedbackSuccess }) => {
  const [rating, setRating] = useState(0);
  const [comments, setComments] = useState('');
  const [decision, setDecision] = useState('Hire'); // Default
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (rating === 0) return; // Validation

    setIsLoading(true);
    try {
      await submitFeedback({
        candidate_id: candidateId,
        job_id: jobId,
        rating,
        comments,
        decision
      });
      onFeedbackSuccess();
      onClose();
    } catch (error) {
      console.error("Failed to submit feedback:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Interview Feedback</DialogTitle>
          <DialogDescription>
            Submit feedback for <strong>{candidateName}</strong>.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-4 text-left">
          
          <div className="space-y-2">
            <Label>Rating</Label>
            <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                    <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        className={`p-1 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors focus:outline-none ${star <= rating ? 'text-yellow-500' : 'text-gray-300'}`}
                    >
                        <Star size={24} fill={star <= rating ? "currentColor" : "none"} />
                    </button>
                ))}
            </div>
            {rating === 0 && <p className="text-xs text-red-500">Please select a rating.</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="decision">Decision</Label>
             <div className="grid grid-cols-2 gap-2">
                {['Strong Hire', 'Hire', 'No Hire', 'Strong No Hire'].map((d) => (
                    <div 
                        key={d}
                        onClick={() => setDecision(d)}
                        className={`cursor-pointer text-sm font-medium border rounded-md px-3 py-2 text-center transition-allSelectable
                            ${decision === d 
                                ? 'bg-blue-50 border-blue-500 text-blue-700 dark:bg-blue-900/20 dark:border-blue-500 dark:text-blue-300' 
                                : 'border-border hover:border-input dark:hover:border-gray-600'
                            }`}
                    >
                        {d}
                    </div>
                ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="comments">Comments</Label>
            <Textarea 
                id="comments" 
                placeholder="Key strengths, weaknesses, and observations..." 
                className="h-[120px]"
                value={comments}
                onChange={(e) => setComments(e.target.value)}
                required
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading || rating === 0}>
              {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Submitting...</> : 'Submit Feedback'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
