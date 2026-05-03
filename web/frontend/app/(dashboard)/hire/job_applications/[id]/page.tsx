'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useAuth } from '@/lib/auth';
import { getHireApplicationDetails, generateHireOfferLetter, sendHireOfferLetter } from '@/lib/api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Label } from '@/components/ui/Label';
import { Textarea } from '@/components/ui/Textarea';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { ArrowLeft, Wand2, Send, Eye, PencilLine, Hash, Bold, Italic, Link2, List, ListOrdered, CheckSquare, Quote, Code2, Minus, Table } from 'lucide-react';

export default function HireApplicationPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);

  const [offerMarkdown, setOfferMarkdown] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [subjectLine, setSubjectLine] = useState('Your Offer Letter');
  const [editorMode, setEditorMode] = useState<'edit' | 'preview'>('edit');

  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);

  const canAdvanceToHire = useMemo(() => {
    const role = (user?.role || '').toLowerCase();
    return role === 'hiring manager'.toLowerCase() || role === 'hr head'.toLowerCase() || role === 'hr lead'.toLowerCase() || role === 'super admin'.toLowerCase();
  }, [user?.role]);

  const applicationId = (params?.id || '') as string;

  const loadDetails = async () => {
    if (!applicationId) return;
    setLoading(true);
    setError(null);
    try {
      const token = user?.token || undefined;
      const data = await getHireApplicationDetails(applicationId, token);
      setDetail(data);
      const candidateName = `${data?.candidate?.first_name || ''} ${data?.candidate?.last_name || ''}`.trim() || 'Candidate';
      setOfferMessage(`Hi ${candidateName},\n\nCongratulations. We are pleased to share your offer letter for the ${data?.job?.title || 'role'} position at ${data?.organization?.name || 'our organization'}. Please review the attached offer letter and reply with your acceptance.`);
      setSubjectLine(`Offer Letter - ${data?.job?.title || 'Role'}`);
    } catch (e: any) {
      setError(e.message || 'Failed to load application details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.token) {
      loadDetails();
    }
  }, [user?.token, applicationId]);

  const insertMarkdown = (prefix: string, suffix = '', placeholder = 'text') => {
    if (editorMode !== 'edit') setEditorMode('edit');
    const el = document.getElementById('offer-markdown-editor') as HTMLTextAreaElement | null;
    if (!el) {
      setOfferMarkdown((prev) => `${prev}\n${prefix}${placeholder}${suffix}`.trim());
      return;
    }

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = offerMarkdown.slice(start, end) || placeholder;
    const nextValue = `${offerMarkdown.slice(0, start)}${prefix}${selected}${suffix}${offerMarkdown.slice(end)}`;

    setOfferMarkdown(nextValue);

    requestAnimationFrame(() => {
      el.focus();
      const pos = start + prefix.length + selected.length + suffix.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter') return;

    const textarea = e.currentTarget;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    if (start !== end) return;

    const value = offerMarkdown;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const lineEndIndex = value.indexOf('\n', start);
    const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex;
    const currentLine = value.slice(lineStart, lineEnd);

    const checklistMatch = currentLine.match(/^(\s*)- \[(?: |x|X)\]\s(.*)$/);
    if (checklistMatch) {
      e.preventDefault();
      const indent = checklistMatch[1] || '';
      const content = checklistMatch[2] || '';
      const insertText = content.trim() ? `\n${indent}- [ ] ` : '\n';
      const nextValue = `${value.slice(0, start)}${insertText}${value.slice(end)}`;
      setOfferMarkdown(nextValue);
      requestAnimationFrame(() => {
        const pos = start + insertText.length;
        textarea.setSelectionRange(pos, pos);
      });
      return;
    }

    const bulletMatch = currentLine.match(/^(\s*)[-*]\s(.*)$/);
    if (bulletMatch) {
      e.preventDefault();
      const indent = bulletMatch[1] || '';
      const content = bulletMatch[2] || '';
      const insertText = content.trim() ? `\n${indent}- ` : '\n';
      const nextValue = `${value.slice(0, start)}${insertText}${value.slice(end)}`;
      setOfferMarkdown(nextValue);
      requestAnimationFrame(() => {
        const pos = start + insertText.length;
        textarea.setSelectionRange(pos, pos);
      });
      return;
    }

    const numberedMatch = currentLine.match(/^(\s*)(\d+)\.\s(.*)$/);
    if (numberedMatch) {
      e.preventDefault();
      const indent = numberedMatch[1] || '';
      const currentNumber = Number(numberedMatch[2] || '1');
      const content = numberedMatch[3] || '';
      const insertText = content.trim() ? `\n${indent}${currentNumber + 1}. ` : '\n';
      const nextValue = `${value.slice(0, start)}${insertText}${value.slice(end)}`;
      setOfferMarkdown(nextValue);
      requestAnimationFrame(() => {
        const pos = start + insertText.length;
        textarea.setSelectionRange(pos, pos);
      });
    }
  };

  const handleGenerateOffer = async () => {
    if (!applicationId) return;
    setGenerating(true);
    try {
      const token = user?.token || undefined;
      const result = await generateHireOfferLetter(applicationId, token);
      setOfferMarkdown(result?.offer_markdown || '');
      if (result?.job?.title) {
        setSubjectLine(`Offer Letter - ${result.job.title}`);
      }
    } catch (e: any) {
      alert(e.message || 'Failed to generate offer letter');
    } finally {
      setGenerating(false);
    }
  };

  const handleSendOffer = async () => {
    if (!applicationId || !offerMarkdown.trim()) return;
    setSending(true);
    try {
      const token = user?.token || undefined;
      const messageWithSubject = subjectLine.trim()
        ? `Subject: ${subjectLine.trim()}\n\n${offerMessage}`
        : offerMessage;
      await sendHireOfferLetter(applicationId, offerMarkdown, messageWithSubject, token);
      alert('Offer letter sent successfully. Candidate moved to Offer Extended.');
      await loadDetails();
    } catch (e: any) {
      alert(e.message || 'Failed to send offer letter');
    } finally {
      setSending(false);
    }
  };

  if (!canAdvanceToHire) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Access Restricted</CardTitle>
          <CardDescription>Only Hiring Manager, HR Head, and Super Admin can use the hire workflow.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <Button variant="ghost" size="sm" onClick={() => router.push('/interviews')} className="-ml-2 w-fit">
          <ArrowLeft className="h-4 w-4 mr-1" /> Back to Interviews
        </Button>
        {detail?.application?.status && <Badge variant="secondary">{detail.application.status}</Badge>}
      </div>

      {loading ? (
        <div className="p-12 flex justify-center items-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>
      ) : error ? (
        <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md p-3">{error}</div>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Hire Candidate</CardTitle>
              <CardDescription>
                {detail?.candidate?.first_name} {detail?.candidate?.last_name} · {detail?.job?.title} · {detail?.organization?.name}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div><span className="text-muted-foreground">Email:</span> {detail?.candidate?.email || 'N/A'}</div>
              <div><span className="text-muted-foreground">AI Score:</span> {detail?.application?.ai_score || 'N/A'}</div>
              <div><span className="text-muted-foreground">Industry:</span> {detail?.organization?.industry || 'N/A'}</div>
            </CardContent>
          </Card>

          <Card>
             <div className="space-y-2">
                <Label>Email Subject</Label>
                <Input value={subjectLine} onChange={(e) => setSubjectLine(e.target.value)} placeholder="Offer Letter - Role" />
              </div>

              <div className="space-y-2">
                <Label>Email Message</Label>
                <Textarea rows={4} value={offerMessage} onChange={(e) => setOfferMessage(e.target.value)} />
              </div>
            <CardHeader>
              <CardTitle>Offer Letter Composer</CardTitle>
              <CardDescription>Draft with AI, then edit using markdown controls and preview before sending.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={handleGenerateOffer} disabled={generating}>
                  <Wand2 className="h-4 w-4 mr-2" /> {generating ? 'Generating...' : 'Generate Professional Draft'}
                </Button>
                <Button variant={editorMode === 'edit' ? 'default' : 'outline'} onClick={() => setEditorMode('edit')}>
                  <PencilLine className="h-4 w-4 mr-2" /> Edit
                </Button>
                <Button variant={editorMode === 'preview' ? 'default' : 'outline'} onClick={() => setEditorMode('preview')}>
                  <Eye className="h-4 w-4 mr-2" /> Preview
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('# ', '', 'Heading')}><Hash className="h-3.5 w-3.5 mr-1" />H1</Button>
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('## ', '', 'Subheading')}><Hash className="h-3.5 w-3.5 mr-1" />H2</Button>
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('**', '**', 'bold text')}><Bold className="h-3.5 w-3.5 mr-1" />Bold</Button>
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('*', '*', 'italic text')}><Italic className="h-3.5 w-3.5 mr-1" />Italic</Button>
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('[', '](https://example.com)', 'Link Text')}><Link2 className="h-3.5 w-3.5 mr-1" />Link</Button>
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('\n- ', '', 'List item')}><List className="h-3.5 w-3.5 mr-1" />Bulleted List</Button>
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('\n1. ', '', 'Numbered item')}><ListOrdered className="h-3.5 w-3.5 mr-1" />Numbered List</Button>
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('\n- [ ] ', '', 'Checklist item')}><CheckSquare className="h-3.5 w-3.5 mr-1" />Checklist</Button>
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('> ', '', 'Quote')}><Quote className="h-3.5 w-3.5 mr-1" />Quote</Button>
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('```\n', '\n```', 'Code block')}><Code2 className="h-3.5 w-3.5 mr-1" />Code Block</Button>
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('\n---\n', '', '')}><Minus className="h-3.5 w-3.5 mr-1" />Divider</Button>
                <Button variant="outline" size="sm" onClick={() => insertMarkdown('\n| Column 1 | Column 2 |\n| --- | --- |\n| Value 1 | Value 2 |\n', '', '')}><Table className="h-3.5 w-3.5 mr-1" />Table</Button>
              </div>

             

              {editorMode === 'edit' ? (
                <div className="space-y-2">
                  <Label>Offer Letter Markdown</Label>
                  <Textarea
                    id="offer-markdown-editor"
                    rows={20}
                    value={offerMarkdown}
                    onChange={(e) => setOfferMarkdown(e.target.value)}
                    onKeyDown={handleEditorKeyDown}
                    placeholder="Generate draft first, then edit the full offer letter."
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>Markdown Preview</Label>
                  <div className="border rounded-md p-4 min-h-[320px] prose prose-sm max-w-none dark:prose-invert [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {offerMarkdown || '*No markdown content yet. Generate or switch to edit mode to write.*'}
                    </ReactMarkdown>
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <Button onClick={handleSendOffer} disabled={sending || !offerMarkdown.trim()}>
                  <Send className="h-4 w-4 mr-2" /> {sending ? 'Sending...' : 'Send Offer Letter'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
