import {
  AlertCircle,
  Bell,
  Building2,
  CalendarDays,
  Banknote,
  FileText,
  Mail,
  MessageSquare,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import type { Notification } from './notification-card';
export type Category =
  'all' | 'messages' | 'agents' | 'properties' | 'payments' | 'maintenance' | 'tenancy' | 'system';
export type Filter = 'all' | 'unread' | 'read';

const EVENT_LABELS: Record<
  string,
  { title: string; category: Exclude<Category, 'all'>; icon: typeof Bell }
> = {
  agent_invite_sent: { title: 'Agent invitation sent', category: 'agents', icon: Mail },
  agent_invite_accepted: {
    title: 'Agent invitation accepted',
    category: 'agents',
    icon: ShieldCheck,
  },
  agent_revoked: { title: 'Agent access revoked', category: 'agents', icon: ShieldCheck },
  message: { title: 'New message', category: 'messages', icon: MessageSquare },
  payment: { title: 'Payment', category: 'payments', icon: Banknote },
  agreement: { title: 'Agreement', category: 'tenancy', icon: FileText },
  maintenance: { title: 'Maintenance', category: 'maintenance', icon: Wrench },
  screening: { title: 'Screening', category: 'tenancy', icon: ShieldCheck },
  verification: { title: 'Verification', category: 'system', icon: ShieldCheck },
  message_received: { title: 'New message', category: 'messages', icon: MessageSquare },
  message_new: { title: 'New message', category: 'messages', icon: MessageSquare },
  payment_received: { title: 'Payment received', category: 'payments', icon: Banknote },
  payment_pending: { title: 'Payment pending', category: 'payments', icon: Banknote },
  payment_failed: { title: 'Payment failed', category: 'payments', icon: Banknote },
  maintenance_ticket_created: {
    title: 'Maintenance request created',
    category: 'maintenance',
    icon: Wrench,
  },
  maintenance_ticket_resolved: {
    title: 'Maintenance request resolved',
    category: 'maintenance',
    icon: Wrench,
  },
  listing_approved: { title: 'Property listing approved', category: 'properties', icon: Building2 },
  listing_rejected: {
    title: 'Property listing needs changes',
    category: 'properties',
    icon: Building2,
  },
  listing_flagged: { title: 'Property listing flagged', category: 'properties', icon: Building2 },
  agreement_created: { title: 'Tenancy agreement created', category: 'tenancy', icon: FileText },
  agreement_signed: { title: 'Tenancy agreement signed', category: 'tenancy', icon: FileText },
  agreement_completed: {
    title: 'Tenancy agreement completed',
    category: 'tenancy',
    icon: FileText,
  },
  rent_due: { title: 'Rent payment due', category: 'payments', icon: Banknote },
  rent_overdue: { title: 'Rent payment overdue', category: 'payments', icon: Banknote },
  system_alert: { title: 'System alert', category: 'system', icon: AlertCircle },
  system_update: { title: 'System update', category: 'system', icon: Bell },
};

export const CATEGORIES: Array<{ value: Category; label: string }> = [
  { value: 'all', label: 'All categories' },
  { value: 'messages', label: 'Messages' },
  { value: 'agents', label: 'Agents' },
  { value: 'properties', label: 'Properties' },
  { value: 'payments', label: 'Payments' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'tenancy', label: 'Tenancy & leasing' },
  { value: 'system', label: 'System' },
];

export function eventMeta(notification: Pick<Notification, 'type' | 'title' | 'data'>) {
  if (notification.data?.inspectionBookingId || /inspection/i.test(notification.title))
    return { title: notification.title, category: 'properties' as const, icon: CalendarDays };
  const normalizedType = notification.type.toLowerCase();
  const meta = EVENT_LABELS[normalizedType];
  if (meta)
    return {
      ...meta,
      title:
        notification.title && !notification.title.includes('_') ? notification.title : meta.title,
    };
  const readableTitle =
    notification.title && !notification.title.includes('_')
      ? notification.title
      : normalizedType.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  return { title: readableTitle || 'Notification', category: 'system' as const, icon: Bell };
}

export function dayGroup(date: string) {
  const value = new Date(date);
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const timestamp = value.getTime();
  if (timestamp >= start) return 'Today';
  if (timestamp >= start - 86400000) return 'Yesterday';
  if (timestamp >= start - 604800000) return 'This week';
  return 'Earlier';
}

export function eventHref(item: Pick<Notification, 'actionUrl' | 'data' | 'type'>, role: string) {
  const href = item.data?.actionUrl || item.actionUrl;
  if (typeof href === 'string' && /^\/(?![\/\\])/.test(href)) return href;
  const id = item.data?.conversationId;
  if (item.type === 'message' && typeof id === 'string' && id) {
    return '/dashboard/' + role + '/messages?conversationId=' + encodeURIComponent(id);
  }
  if (role === 'landlord' && item.data?.inspectionBookingId)
    return '/dashboard/landlord/inspections';
  return null;
}
