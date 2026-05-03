import React, { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Textarea } from '@/components/ui/Textarea';
import { Badge } from '@/components/ui/Badge';
import { Loader2, Calendar, Video, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { inviteCandidate, updateInterview, getCalEventTypes } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface ExistingInterview {
  id: string;
  meeting_url: string;
  status: string;
  scheduled_at?: string;
}

interface InviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  candidateId: string;
  candidateName: string;
  jobTitle?: string;
  onInviteSuccess: () => void;
  defaultCalLink?: string;
  existingInterview?: ExistingInterview | null;
}

const buildMessageTemplate = (candidateName: string, jobTitle?: string) => {
  const safeJobTitle = jobTitle?.trim() || '[Job Title]';
  return `Hi ${candidateName},\n\nWe would love to schedule an interview with you for the ${safeJobTitle} role.`;
};

export const InviteModal: React.FC<InviteModalProps> = ({
  isOpen,
  onClose,
  candidateId,
  candidateName,
  jobTitle,
  onInviteSuccess,
  defaultCalLink,
  existingInterview: existingInterviewProp,
}) => {
  const { user } = useAuth();
  const [calLink, setCalLink] = useState(defaultCalLink || '');
  const [eventTypes, setEventTypes] = useState<any[]>([]);
  const [calUsername, setCalUsername] = useState<string | null>(null);
  const [isLoadingEvents, setIsLoadingEvents] = useState(false);
  const [message, setMessage] = useState(buildMessageTemplate(candidateName, jobTitle));
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // "Already Invited" state — can come from the prop OR from a 409 response during submit
  const [existingInterview, setExistingInterview] = useState<ExistingInterview | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);

  useEffect(() => {
    if (isOpen) {
      // Clear any previous errors
      setErrorMessage(null);
      
      // If parent already knows there is an existing interview, jump straight to that view
      setExistingInterview(existingInterviewProp || null);
      setIsEditMode(false);

      const initialLink = existingInterviewProp?.meeting_url || defaultCalLink || '';
      setCalLink(initialLink);
      setMessage(buildMessageTemplate(candidateName, jobTitle));

      if (user?.token) {
        setIsLoadingEvents(true);
        getCalEventTypes(user.token)
          .then(data => {
            if (data && !Array.isArray(data) && data.event_types) {
              setEventTypes(data.event_types);
              if (data.username) setCalUsername(data.username);
            } else if (Array.isArray(data)) {
              setEventTypes(data);
            }
          })
          .catch(err => console.error('Failed to fetch event types', err))
          .finally(() => setIsLoadingEvents(false));
      }
    }
  }, [isOpen, defaultCalLink, existingInterviewProp, user, candidateName, jobTitle]);

  const handleEventTypeChange = (slug: string) => {
    // Only use calUsername if it's a valid, non-empty string and not "undefined"
    if (calUsername && calUsername !== 'undefined' && typeof calUsername === 'string' && calUsername.trim()) {
      setCalLink(`https://cal.com/${calUsername}/${slug}`);
      return;
    }
    if (defaultCalLink && defaultCalLink !== 'undefined') {
      try {
        const url = new URL(defaultCalLink.startsWith('http') ? defaultCalLink : `https://${defaultCalLink}`);
        const parts = url.pathname.split('/').filter(p => p);
        if (parts.length >= 1) {
          setCalLink(`https://cal.com/${parts[0]}/${slug}`);
          return;
        }
      } catch {}
    }
    setCalLink(`https://cal.com/[username]/${slug}`);
  };

  // Check if the cal link is valid (not containing "undefined")
  const isValidCalLink = (link: string) => {
    return link && !link.includes('undefined') && link.startsWith('https://');
  };

  // Submit a NEW invite
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isValidCalLink(calLink)) {
      setErrorMessage('Please enter a valid Cal.com link. Make sure your calendar is properly configured.');
      return;
    }
    setErrorMessage(null);
    setIsLoading(true);
    try {
      await inviteCandidate(candidateId, calLink, message, user?.token);
      onInviteSuccess();
      onClose();
    } catch (error: any) {
      if (error.message === 'ALREADY_INVITED') {
        // Backend returned 409 — flip to "Already Invited" view
        setExistingInterview(error.existingInterview || { id: '', meeting_url: calLink, status: 'Invited' });
        setCalLink(error.existingInterview?.meeting_url || calLink);
        setErrorMessage(null);
      } else if (error.message === 'Session expired') {
        setErrorMessage('Session expired. Please refresh and try again.');
      } else {
        // Show backend error message if available
        setErrorMessage(error.message || 'Failed to invite candidate. Please try again.');
        console.error('Failed to invite candidate:', error);
      }
    } finally {
      setIsLoading(false);
    }
  };

  // Update an EXISTING invite (change cal link, resend email)
  const handleUpdate = async () => {
    if (!existingInterview?.id || !isValidCalLink(calLink)) {
      setErrorMessage('Please enter a valid Cal.com link. Make sure your calendar is properly configured.');
      return;
    }
    setErrorMessage(null);
    setIsLoading(true);
    try {
      await updateInterview(existingInterview.id, calLink, message, user?.token);
      onInviteSuccess();
      onClose();
    } catch (error: any) {
      setErrorMessage(error.message || 'Failed to update interview. Please try again.');
      console.error('Failed to update interview:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // ——— "Already Invited" view ———
  if (existingInterview && !isEditMode) {
    const isScheduled = existingInterview.status === 'Scheduled';
    return (
      <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              <DialogTitle>Already Invited</DialogTitle>
            </div>
            <DialogDescription>
              <strong>{candidateName}</strong> already has an invite for this job.
            </DialogDescription>
          </DialogHeader>

          {errorMessage && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 text-red-800 dark:text-red-200 px-3 py-2 rounded-md text-sm">
              {errorMessage}
            </div>
          )}

          <div className="space-y-4 py-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Current Status</span>
              <Badge
                variant="outline"
                className={
                  isScheduled
                    ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-none'
                    : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 border-none'
                }
              >
                {isScheduled ? (
                  <><CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Scheduled</>
                ) : (
                  <><Clock className="w-3.5 h-3.5 mr-1" /> Invited – Awaiting Booking</>
                )}
              </Badge>
            </div>

            {isScheduled && existingInterview.scheduled_at && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/50 rounded-md px-3 py-2">
                <Calendar className="w-4 h-4" />
                {new Date(existingInterview.scheduled_at).toLocaleString()}
              </div>
            )}

            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Meeting / Calendar Link</Label>
              <div className="flex items-center gap-2 bg-muted/40 border rounded-md px-3 py-2 text-sm font-mono break-all">
                {existingInterview.meeting_url || '—'}
              </div>
            </div>

            {isScheduled && existingInterview.meeting_url && (
              <Button
                className="w-full gap-2"
                onClick={() => window.open(existingInterview.meeting_url, '_blank')}
              >
                <Video className="w-4 h-4" /> Join Meeting
              </Button>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={onClose}>Close</Button>
            {!isScheduled && (
              <Button variant="secondary" onClick={() => setIsEditMode(true)}>
                Edit & Resend
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  // ——— Edit existing invite view ———
  if (existingInterview && isEditMode) {
    return (
      <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Update Interview Invite</DialogTitle>
            <DialogDescription>
              Change the calendar link and resend the invitation to <strong>{candidateName}</strong>.
            </DialogDescription>
          </DialogHeader>

          {errorMessage && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 text-red-800 dark:text-red-200 px-3 py-2 rounded-md text-sm">
              {errorMessage}
            </div>
          )}

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Cal.com Link</Label>
              {eventTypes.length > 0 && (
                <div className="mb-2">
                  <select
                    className="w-full p-2 border rounded-md text-sm bg-background"
                    onChange={e => handleEventTypeChange(e.target.value)}
                    defaultValue=""
                  >
                    <option value="" disabled>Select an event type...</option>
                    {eventTypes.map(et => (
                      <option key={et.id} value={et.slug}>
                        {et.title} ({et.length} min)
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="relative">
                <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="https://cal.com/yourname/30min"
                  className="pl-9"
                  value={calLink}
                  onChange={e => setCalLink(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Message</Label>
              <Textarea
                className="h-[120px]"
                value={message}
                onChange={e => setMessage(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Edit only this message section. Job details, organization branding, and links are automatically appended in the final email.
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsEditMode(false)} disabled={isLoading}>Back</Button>
            <Button onClick={handleUpdate} disabled={isLoading || !isValidCalLink(calLink)}>
              {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Updating...</> : 'Update & Resend'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  // ——— New invite form ———
  return (
    <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Invite to Interview</DialogTitle>
          <DialogDescription>
            Send an interview invitation to <strong>{candidateName}</strong>.
          </DialogDescription>
        </DialogHeader>

        {errorMessage && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-700 text-red-800 dark:text-red-200 px-3 py-2 rounded-md text-sm">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="cal-link">Cal.com Link</Label>

            {eventTypes.length > 0 && (
              <div className="mb-2">
                <Label className="text-xs text-muted-foreground">Quick Select</Label>
                <select
                  className="w-full p-2 border rounded-md text-sm bg-background"
                  onChange={e => handleEventTypeChange(e.target.value)}
                  defaultValue=""
                >
                  <option value="" disabled>Select an event type...</option>
                  {eventTypes.map(et => (
                    <option key={et.id} value={et.slug}>
                      {et.title} ({et.length} min)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="relative">
              <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                id="cal-link"
                placeholder="https://cal.com/yourname/30min"
                className="pl-9"
                value={calLink}
                onChange={e => setCalLink(e.target.value)}
                required
              />
            </div>
            <p className="text-xs text-muted-foreground">Paste your Cal.com event link here.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="message">Message</Label>
            <Textarea
              id="message"
              placeholder="Enter your message..."
              className="h-[150px]"
              value={message}
              onChange={e => setMessage(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Edit only this message section. Job details, organization branding, and links are automatically appended in the final email.
            </p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading || !isValidCalLink(calLink)}>
              {isLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Sending...</> : 'Send Invitation'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
