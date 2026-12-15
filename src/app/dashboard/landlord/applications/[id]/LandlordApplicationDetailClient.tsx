'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  CalendarPlus,
  Clock3,
  Copy,
  ExternalLink,
  FileCheck2,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { calculateStampDuty } from '@/lib/stamp-duty-rules';
import { Activity, Facts, Panel, Sections, s } from '../../_portfolio/Workspace';
import { date, label, money, period, root } from '../../_portfolio/model';
import { DetailHead, Message, d } from '../../_people/Directory';
import {
  ApplicationStatusBadge,
  Background,
  Decision,
  Documents,
  Guarantor,
  type Application,
} from '../Review';

export default function LandlordApplicationDetailClient({
  application: app,
}: {
  application: Application;
}) {
  const copyText = useTranslations();

  const [tab, setTab] = useState('Applicant');
  const { tenant, listing } = app;
  const price = Number(listing.price);
  const annual =
    price * (listing.pricePeriod === 'month' ? 12 : listing.pricePeriod === 'week' ? 52 : 1);
  const duty = calculateStampDuty(annual);
  const events = [
    {
      title: 'Application received',
      at: new Date(app.createdAt).toISOString(),
      detail: listing.title,
    },
  ];
  if (app.requestedInfoAt)
    events.push({
      title: 'Information requested',
      at: app.requestedInfoAt,
      detail: tenant.fullName,
    });
  if (app.reviewedAt)
    events.push({
      title: 'Review recorded',
      at: new Date(app.reviewedAt).toISOString(),
      detail: label(app.status),
    });
  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(tenant.email);
      toast({ title: 'Email address copied.' });
    } catch {
      toast({ title: 'Could not copy the email address.', variant: 'destructive' });
    }
  }
  return (
    <div className={s.workspace}>
      <DetailHead
        parent="Applications"
        name={tenant.fullName}
        email={tenant.email}
        src={tenant.avatarUrl}
        status={<ApplicationStatusBadge status={app.status} />}
      >
        <button
          className={s.iconBtn}
          title={copyText('workflow.copyEmail')}
          aria-label={copyText('workflow.copyEmail')}
          onClick={copyEmail}
        >
          <Copy size={16} />
        </button>
        <Message tenantId={tenant.id} listingId={listing.id} />
        {['pending', 'under_review'].includes(app.status) && (
          <Link
            className={s.primary}
            href={root + '/screening?application=' + encodeURIComponent(app.id)}
          >
            <CalendarPlus size={16} />
            {copyText('operations.scheduleCall')}
          </Link>
        )}
      </DetailHead>
      <div className={s.split}>
        <div className={d.column}>
          <Panel
            title="Application"
            icon={UserRound}
            action={<small>{copyText('operations.applied')} {date(new Date(app.createdAt).toISOString())}</small>}
          >
            <Sections
              tab={tab}
              onChange={setTab}
              items={{
                Applicant: (
                  <>
                    {app.message && <p className={d.note}>{app.message}</p>}
                    <Background app={app} />
                  </>
                ),
                Guarantor: <Guarantor app={app} />,
                Verification: <Documents app={app} />,
              }}
            />
          </Panel>
          <Panel
            title={copyText('common.property')}
            icon={Building2}
            action={
              <Link className={s.link} href={'/listings/' + listing.id}>
                {copyText('common.viewListing')}
                <ExternalLink size={14} />
              </Link>
            }
          >
            {listing.images?.[0]?.url && (
              <img className={d.cover} src={listing.images[0].url} alt={listing.title} />
            )}
            <Link
              className={s.link}
              href={
                root +
                (listing.propertyId
                  ? '/properties/' + listing.propertyId
                  : '/listing/' + listing.id)
              }
            >
              {listing.title}
            </Link>
            <small>
              {[listing.address, listing.area, listing.state].filter(Boolean).join(', ')}
            </small>
            <Facts
              items={[
                ['Property type', listing.propertyType && label(listing.propertyType)],
                ['Listing type', listing.listingType && label(listing.listingType)],
                ['Rent', money(price) + period(listing.pricePeriod)],
                ['Estimated stamp duty', money(duty)],
                ['Rent plus estimated duty', money(price + duty)],
              ]}
            />
            {!!listing.amenities?.length && (
              <small>{listing.amenities.map(label).join(' · ')}</small>
            )}
          </Panel>
        </div>
        <div className={d.column}>
          <Panel title={copyText('operations.decision')} icon={FileCheck2}>
            <Decision app={app} />
          </Panel>
          <Panel title="Review progress" icon={Clock3}>
            <Activity items={events} />
          </Panel>
          <Panel title={copyText('navigation.screening')} icon={ShieldCheck}>
            <Facts
              items={[
                ['Stage', label(app.status === 'rejected' ? 'rejected' : app.stage || 'submitted')],
                ['Documents', app.applicantDocuments.length],
              ]}
            />
          </Panel>
        </div>
      </div>
    </div>
  );
}
