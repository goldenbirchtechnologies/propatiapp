import { useState } from 'react';
import { cn } from '@/lib/utils';
import styles from './inbox.module.css';

export type Participant = {
  id: string;
  fullName: string | null;
  avatarUrl?: string | null;
  role: string | null;
  email?: string | null;
  phone?: string | null;
};

export type Conversation = {
  id: string;
  subject: string | null;
  listingId: string | null;
  propertyId: string | null;
  orgId: string | null;
  lastMessage: string | null;
  lastMessageAt: string | null;
  lastMessageSenderId?: string | null;
  unreadCount: number;
  status: string;
  createdAt: string;
  updatedAt: string;
  propertyName: string | null;
  booking?: { id: string; status: string; checkIn: string; checkOut: string } | null;
  participant: Participant | null;
  participants?: Participant[];
  listing?: {
    id?: string | null;
    title?: string | null;
    area?: string | null;
    state?: string | null;
    price?: string | number | null;
    listingType?: string | null;
    images?: Array<{ url: string }>;
  } | null;
};

export type Message = {
  id: string;
  content: string;
  createdAt: string;
  isRead: boolean;
  readAt?: string | null;
  senderId: string;
  attachmentUrl?: string | null;
  attachmentType?: string | null;
  sender: Participant;
};

function initials(name: string | null | undefined) {
  return name?.trim().split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'PB';
}

export function roleName(role: string | null | undefined) {
  if (!role) return 'Contact';
  const names: Record<string, string> = { estate_manager: 'Estate manager', agent: 'Agent', landlord: 'Landlord', tenant: 'Tenant', admin: 'Support' };
  return names[role] ?? role.replace(/_/g, ' ');
}

export function formatListTime(value: string | null | undefined) {
  if (!value) return '';
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return date.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' });
  const days = (today.getTime() - date.getTime()) / 86_400_000;
  if (days < 7) return date.toLocaleDateString('en-NG', { weekday: 'short' });
  return date.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
}

export function formatMessageTime(value: string) {
  return new Date(value).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' });
}

export function formatDetailDate(value: string | null | undefined) {
  if (!value) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' });
}

export function formatNaira(value: string | number | null | undefined) {
  if (!value || !Number.isFinite(Number(value))) return null;
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(Number(value));
}

export function humanize(value: string) {
  return value.toLowerCase().replace(/_/g, ' ');
}

export function attachmentLabel(type: string | null | undefined) {
  if (type === 'image') return 'Image';
  if (type === 'video') return 'Video';
  if (type === 'document') return 'Document';
  return 'File';
}

export function formatDate(value: string) {
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return 'Today';
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-NG', { weekday: 'long', month: 'long', day: 'numeric' });
}


export function contactName(conversation: Conversation) {
  return conversation.participant?.fullName || conversation.subject || 'Conversation';
}

export function propertyTitle(conversation: Conversation) {
  return conversation.propertyName || conversation.listing?.title || conversation.subject;
}

export function Avatar({ name, src, className }: { name?: string | null; src?: string | null; className?: string }) {
  const [broken, setBroken] = useState<string>();
  return (
    <span className={cn(styles.avatar, className)} aria-hidden="true">
      {src && src !== broken
        ? <img src={src} alt="" onError={() => setBroken(src)} />
        : initials(name)}
    </span>
  );
}
