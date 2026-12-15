import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Archive, ArchiveRestore, ArrowLeft, Building2, Check, CheckCheck, Copy, Ellipsis, FileText, LoaderCircle, PanelRight, Paperclip, Send, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { messagesKeys, useSendMessage } from '@/hooks/useMessages';
import { cn } from '@/lib/utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Avatar, contactName, formatDate, formatMessageTime, propertyTitle, roleName, type Conversation, type Message } from './inbox-shared';
import styles from './inbox.module.css';

type Draft = { text: string; file: File | null };

interface ThreadProps {
  conversation: Conversation;
  messages: Message[];
  loading: boolean;
  error: boolean;
  retry: () => void;
  sender: { id: string; fullName: string; role: string };
  draft: Draft;
  onDraftChange: (value: Draft) => void;
  onBack?: () => void;
  onArchive: () => void;
  archiving: boolean;
  detailsOpen: boolean;
  toggleDetails: () => void;
}

export default function MessageThread({
  conversation, messages, loading, error, retry, sender, draft, onDraftChange, onBack,
  onArchive, archiving, detailsOpen, toggleDetails,
}: ThreadProps) {
  const copyText = useTranslations();

  const { toast } = useToast();
  const queryClient = useQueryClient();
  const send = useSendMessage(conversation.id, sender);
  const [uploading, setUploading] = useState(false);
  const posting = uploading || send.isPending;
  const history = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);
  const followLatest = useRef(true);
  const latest = messages.at(-1);
  const latestId = latest?.id;
  const lastFromMe = latest?.senderId === sender.id;
  const name = contactName(conversation);
  const title = propertyTitle(conversation);
  const archived = conversation.status === 'archived';
  const archiveLabel = archived ? 'Reopen conversation' : 'Archive conversation';
  const ArchiveIcon = archived ? ArchiveRestore : Archive;

  useEffect(() => {
    const container = history.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      if (followLatest.current) container.scrollTop = container.scrollHeight;
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const container = history.current;
    if (!container || !latestId) return;
    if (followLatest.current || lastFromMe) container.scrollTop = container.scrollHeight;
  }, [latestId, lastFromMe]);

  useEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = field.scrollHeight + 'px';
  }, [draft.text, archived]);

  async function handleSend() {
    const content = draft.text.trim();
    if ((!content && !draft.file) || posting || conversation.status !== 'active') return;
    try {
      if (draft.file) {
        setUploading(true);
        const form = new FormData();
        form.set('file', draft.file);
        form.set('content', content);
        const response = await fetch(`/api/conversations/${conversation.id}/attachments`, { method: 'POST', body: form });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body?.error || 'Could not upload this file. Please retry.');
        }
        void queryClient.invalidateQueries({ queryKey: messagesKeys.conversation(conversation.id) });
        void queryClient.invalidateQueries({ queryKey: messagesKeys.conversationLists() });
      } else {
        await send.mutateAsync({ content });
      }
      onDraftChange({ text: '', file: null });
      input.current?.focus();
    } catch (error) {
      toast({ title: 'Message not sent', description: error instanceof Error ? error.message : 'Please retry.', variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  }

  async function copyLink() {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('conversationId', conversation.id);
      await navigator.clipboard.writeText(url.toString());
      toast({ title: 'Conversation link copied' });
    } catch {
      toast({ title: 'Could not copy the link', variant: 'destructive' });
    }
  }

  return (
    <section className={styles.thread} aria-label="Conversation thread">
      <header className={styles.threadHeader}>
        {onBack && <button type="button" className={styles.icon} onClick={onBack} aria-label="Back to inbox"><ArrowLeft size={19} /></button>}
        <Avatar name={name} src={conversation.participant?.avatarUrl} />
        <div className="min-w-0 flex-1">
          <h2 title={name}>{name}</h2>
          <p title={title || undefined}>{roleName(conversation.participant?.role)}{title && <> · {title}</>}</p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" className={styles.icon} aria-expanded={detailsOpen} title={copyText('workflow.conversation')}
            aria-label={detailsOpen ? 'Hide conversation details' : 'Show conversation details'} onClick={toggleDetails}>
            <PanelRight size={18} />
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className={styles.icon} aria-label="Conversation actions"><Ellipsis size={20} /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className={styles.menu} align="end">
              {conversation.listingId && <DropdownMenuItem asChild>
                <Link href={`/listings/${conversation.listingId}`}><Building2 /> Open listing</Link>
              </DropdownMenuItem>}
              <DropdownMenuItem onSelect={() => void copyLink()}><Copy /> {copyText('workflow.copyLink')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={onArchive} disabled={archiving || conversation.status === 'blocked'}>
                <ArchiveIcon /> {archiveLabel}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div ref={history} className={cn(styles.scroll, styles.history)} role="log" aria-label={copyText('navigation.messages')} aria-live="polite"
        onScroll={({ currentTarget: el }) => { followLatest.current = el.scrollHeight - el.clientHeight - el.scrollTop < 60; }}>
        {loading ? (
          <div className="space-y-5" role="status" aria-label="Loading messages">
            <div className="h-12 w-2/3 animate-pulse rounded-xl bg-muted" />
            <div className="ml-auto h-12 w-1/2 animate-pulse rounded-xl bg-muted" />
          </div>
        ) : error && !messages.length ? (
          <div role="alert" className={styles.state}><h2>Messages unavailable</h2><button type="button" onClick={retry}>{copyText('common.retry')}</button></div>
        ) : !messages.length ? (
          <div className={styles.state}><h2>Start the conversation</h2><p>Write your first message to {name}.</p></div>
        ) : messages.map((message, index) => {
          const own = message.senderId === sender.id;
          const previous = messages[index - 1];
          const newDay = !previous || new Date(previous.createdAt).toDateString() !== new Date(message.createdAt).toDateString();
          const pending = message.id.startsWith('temp-');
          const read = message.isRead || !!message.readAt;
          return (
            <div key={message.id}>
              {newDay && <div className={styles.date}>{formatDate(message.createdAt)}</div>}
              <div className={styles.message} data-own={own}>
                {!own && <Avatar name={message.sender?.fullName} src={message.sender?.avatarUrl} />}
                <div className={styles.messageBody}>
                  {!own && (conversation.participants?.length ?? 0) > 2 && <strong>{message.sender?.fullName}</strong>}
                  <div className={styles.bubble}>
                    {message.attachmentUrl && (
                      <a href={message.attachmentUrl} target="_blank" rel="noreferrer" className={styles.attachment}>
                        {message.attachmentType === 'image'
                          ? <img src={message.attachmentUrl} alt="Shared image" onLoad={() => {
                            if (followLatest.current && history.current) history.current.scrollTop = history.current.scrollHeight;
                          }} />
                          : <><FileText size={16} />Open attachment</>}
                      </a>
                    )}
                    {message.content && <p>{message.content}</p>}
                  </div>
                  <div className={styles.receipt}>
                    <time dateTime={message.createdAt}>{formatMessageTime(message.createdAt)}</time>
                    {own && (pending ? copyText('common.sending') : read ? <><CheckCheck size={15} />{copyText('dashboard.read')}</> : <><Check size={14} />{copyText('common.sent')}</>)}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {conversation.status !== 'active' ? (
        <div className={styles.archived}>
          {archived ? <>This conversation is archived. <button type="button" onClick={onArchive} disabled={archiving}>Reopen</button></> : 'Replies are disabled.'}
        </div>
      ) : (
        <form className={styles.composer} onSubmit={(event) => { event.preventDefault(); void handleSend(); }}>
          {draft.file && <div className={styles.file}>
            <FileText size={16} /><span className="truncate">{draft.file.name}</span>
            <button type="button" className={styles.icon} disabled={posting} onClick={() => onDraftChange({ ...draft, file: null })} aria-label="Remove attachment"><X size={15} /></button>
          </div>}
          <div className={styles.field}>
            <button type="button" className={styles.icon} aria-label="Attach a file" title="Attach a file" disabled={posting} onClick={() => filePicker.current?.click()}>
              <Paperclip size={19} />
            </button>
            <input type="file" hidden ref={filePicker}
              accept="image/jpeg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,video/mp4,video/webm"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onDraftChange({ ...draft, file });
                event.target.value = '';
              }} />
            <textarea ref={input} aria-label={copyText('dashboard.message')} placeholder="Write a message…" value={draft.text} readOnly={posting} maxLength={5000} rows={1}
              onChange={(event) => onDraftChange({ ...draft, text: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void handleSend();
                }
              }} />
            <button type="submit" className={styles.send} disabled={(!draft.text.trim() && !draft.file) || posting}
              aria-label={posting ? 'Sending' : copyText('dashboard.send')} title="Send (Enter)">
              {posting ? <LoaderCircle size={17} className="animate-spin" /> : <Send size={17} />}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
