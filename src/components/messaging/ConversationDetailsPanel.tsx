import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUpRight, CalendarDays, ChevronDown, FileText, House, Mail, MapPin, Paperclip, Phone, X } from 'lucide-react';
import { useConversationDetails, type ConversationDetails } from '@/hooks/useMessages';
import { Avatar, attachmentLabel, formatDetailDate, formatNaira, humanize, roleName, type Conversation, type Message, type Participant } from './inbox-shared';
import { cn } from '@/lib/utils';
import styles from './inbox.module.css';

function Contact({ person }: { person: Participant }) {
  const copyText = useTranslations();

  return (
    <div className={styles.contact}>
      <div className="flex items-center gap-3">
        <Avatar name={person.fullName} src={person.avatarUrl} />
        <div className="min-w-0">
          <strong>{person.fullName || copyText('common.contact')}</strong>
          <p>{roleName(person.role)}</p>
        </div>
      </div>
      {person.email && <span title="Email masked for privacy"><Mail size={15} />{person.email}</span>}
      {person.phone && <span title="Phone masked for privacy"><Phone size={15} />{person.phone}</span>}
    </div>
  );
}

function DetailGroup({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <details className={styles.group}>
      <summary>{icon}{title}<ChevronDown size={15} /></summary>
      {children}
    </details>
  );
}

function Rows({ items }: { items: Array<[string, string | null]> }) {
  return (
    <dl className={styles.data}>
      {items.map(([label, value]) => value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

interface DetailsProps {
  conversation: Conversation;
  messages: Message[];
  userId: string;
  userRole: string;
  onClose: () => void;
}

export default function ConversationDetailsPanel({ conversation, messages, userId, userRole, onClose }: DetailsProps) {
  const copyText = useTranslations();

  const { data: details, isLoading, isError, isFetching, refetch } = useConversationDetails(conversation.id);
  const [imageFailed, setImageFailed] = useState(false);
  const contacts = (details?.contacts.length ? details.contacts : conversation.participants ?? (conversation.participant ? [conversation.participant] : []))
    .filter((person) => person.id !== userId);
  const property = details?.property;
  const listing = details?.listing ?? conversation.listing;
  const title = listing?.title || property?.name || conversation.propertyName;
  const location = listing ? [listing.area, details?.listing?.city, listing.state] : [property?.address, property?.city, property?.state];
  const cover = conversation.listing?.images?.[0]?.url;
  const price = formatNaira(listing?.price);
  const period = details?.listing?.pricePeriod;
  const team = details?.assignedTeamMember;
  const unit = details?.unit;
  const reservation = details?.reservation;
  const tenancy = details?.tenancy;
  const files = new Map<string, ConversationDetails['sharedFiles'][number]>();
  for (const file of details?.sharedFiles ?? []) files.set(file.id, file);
  for (const message of messages) {
    if (!message.attachmentUrl) continue;
    files.set(message.id, {
      id: message.id,
      label: message.content.trim() || `${attachmentLabel(message.attachmentType)} shared`,
      attachmentType: message.attachmentType ?? null,
      attachmentUrl: message.attachmentUrl,
      createdAt: message.createdAt,
      senderName: message.sender?.fullName,
    });
  }
  const sharedFiles = Array.from(files.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 8);
  const importantDates = [
    { label: 'Conversation started', value: details?.dates.createdAt ?? conversation.createdAt },
    { label: 'Last activity', value: details?.dates.lastActivityAt ?? conversation.lastMessageAt ?? conversation.updatedAt },
    { label: 'Reservation check-in', value: details?.reservation?.checkIn ?? null },
    { label: 'Reservation check-out', value: details?.reservation?.checkOut ?? null },
    { label: 'Tenancy starts', value: details?.tenancy?.startDate ?? null },
    { label: 'Tenancy ends', value: details?.tenancy?.endDate ?? null },
    { label: 'Tenancy agreement created', value: details?.tenancy?.createdAt ?? null },
    { label: 'Unit lease starts', value: details?.unit?.leaseStartDate ?? null },
    { label: 'Unit lease ends', value: details?.unit?.leaseEndDate ?? null },
    { label: 'Application submitted', value: details?.dates.applicationCreatedAt ?? null },
    { label: 'Inspection', value: details?.dates.inspectionDate ?? null },
    { label: 'Maintenance appointment', value: details?.dates.maintenanceAppointmentAt ?? null },
  ].filter((item) => !!item.value);

  return (
    <aside className={styles.details} aria-label={copyText('workflow.conversation')}>
      <header className={styles.panelHeader}>
        <h2>{copyText('workflow.conversation')}</h2>
        <button type="button" className={styles.icon} onClick={onClose} aria-label={copyText('workflow.closeDetails')}><X size={18} /></button>
      </header>
      <div className={cn(styles.scroll, styles.panelBody)}>
        {title && (
          <section className={styles.property}>
            {cover && !imageFailed && <img src={cover} alt="" onError={() => setImageFailed(true)} />}
            <div className={styles.propertyTitle}>
              {(!cover || imageFailed) && <House size={17} />}
              <h3>{title}</h3>
            </div>
            {location.some(Boolean) && <p><MapPin size={14} />{[...new Set(location.filter(Boolean))].join(', ')}</p>}
            {property && listing && <p>{[property.name, property.address].filter(Boolean).join(' · ')}</p>}
            {price && <div className={styles.price}>{price}{period && <span> / {humanize(period)}</span>}</div>}
            {conversation.listingId && (
              <Link href={`/listings/${conversation.listingId}`} className={styles.listingLink}>
                {copyText('common.viewListing')} <ArrowUpRight size={15} />
              </Link>
            )}
          </section>
        )}
        {contacts.length > 0 && <section>
          <h3>Contact information</h3>
          {contacts.map((person) => <Contact key={person.id} person={person} />)}
        </section>}
        {isLoading && <div role="status" aria-label="Loading conversation details" className="space-y-2 py-3">
          <div className="h-3 w-2/3 animate-pulse rounded bg-muted" /><div className="h-3 animate-pulse rounded bg-muted" />
        </div>}
        {(isError || !!details?.unavailable?.length) && (
          <div role="alert" className={styles.warning}>
            <p>{isError ? 'Couldn’t refresh conversation details.' : `Couldn’t load ${details?.unavailable?.join(', ')}.`}</p>
            <button type="button" onClick={() => void refetch()} disabled={isFetching}>{isFetching ? 'Retrying…' : copyText('common.retry')}</button>
          </div>
        )}
        {unit && <section>
          <h3>{unit.name}</h3>
          <p className="capitalize">{humanize(unit.category)} · {humanize(unit.status)}</p>
          {unit.bedrooms !== null && <p>{unit.bedrooms} bedrooms · {unit.bathrooms} bathrooms</p>}
        </section>}
        {reservation && <section>
          <h3>Reservation</h3>
          <p>{reservation.id}</p>
          <Rows items={[
            ['Status', humanize(reservation.status)], ['Payment', humanize(reservation.paymentStatus)],
            ['Check-in', formatDetailDate(reservation.checkIn)], ['Check-out', formatDetailDate(reservation.checkOut)],
            ['Stay', `${reservation.nights} nights`], ['Total', formatNaira(reservation.totalPrice)],
          ]} />
          {userRole === 'tenant' && <Link href={`/dashboard/tenant/reservations/${reservation.id}`}>Open reservation <ArrowUpRight size={14} /></Link>}
        </section>}
        {tenancy && <section>
          <h3 className="capitalize">{humanize(tenancy.type)} agreement</h3>
          <Rows items={[
            ['Status', humanize(tenancy.status)], ['Starts', formatDetailDate(tenancy.startDate)],
            ['Ends', formatDetailDate(tenancy.endDate)], ['Rent', formatNaira(tenancy.rentAmount)],
          ]} />
          <Link href={`/dashboard/${userRole === 'estate_manager' ? 'estate-manager' : userRole}/agreements/${tenancy.id}`}>Open agreement <ArrowUpRight size={14} /></Link>
        </section>}
        {team && !contacts.some((person) => person.id === team.id) && <section>
          <h3>Assigned team member</h3><Contact person={team} />
        </section>}
        {!!details?.relatedRecords.length && <DetailGroup title="Related records" icon={<FileText size={16} />}>
          {details.relatedRecords.map((item) => (
            <div key={item.id} className={styles.record}>
              {item.href ? <Link href={item.href}>{item.label}<ArrowUpRight size={14} /></Link> : item.label}
              <p>{item.summary}</p>
            </div>
          ))}
        </DetailGroup>}
        <DetailGroup title="Shared files" icon={<Paperclip size={16} />}>
          {sharedFiles.length ? sharedFiles.map((file) => (
            <div key={file.id} className={styles.record}>
              {file.attachmentUrl ? <a href={file.attachmentUrl} target="_blank" rel="noreferrer">{file.label}<ArrowUpRight size={14} /></a> : file.label}
              <p>{[attachmentLabel(file.attachmentType), file.senderName, formatDetailDate(file.createdAt)].filter(Boolean).join(' · ')}</p>
            </div>
          )) : <p>{isLoading ? copyText('common.loading') : isError || details?.unavailable?.includes('shared files') ? 'Files unavailable.' : 'No files shared yet.'}</p>}
        </DetailGroup>
        <DetailGroup title="Important dates" icon={<CalendarDays size={16} />}>
          <Rows items={importantDates.map((item) => [item.label, formatDetailDate(item.value)])} />
        </DetailGroup>
        <div className={styles.status}>Conversation status <span data-active={conversation.status === 'active'}>{humanize(conversation.status)}</span></div>
      </div>
    </aside>
  );
}
