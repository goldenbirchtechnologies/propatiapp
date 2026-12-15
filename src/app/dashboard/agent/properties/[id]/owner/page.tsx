import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUserWithProfile, getRoleRedirectPath } from '@/lib/auth';
import { estateListingIds, getCachedAgentEstate, loadEstateConversations, formatDate } from '@/lib/agent-workspace';
import { ReadOnlyNotice, RestrictedNotice, SectionCard, StatLine, StatusPill, statusTone } from '@/components/agent/workspace/workspace-ui';
import { ContactOwner } from '@/components/agent/workspace/contact-owner';

export const dynamic = 'force-dynamic';

export default async function EstateOwnerPage({ params }: { params: Promise<{ id: string }> }) {
  const copyText = await getTranslations();

  const user = await getCurrentUserWithProfile();
  if (!user) redirect('/sign-in');
  if (user.role !== 'agent') redirect(getRoleRedirectPath(user.role));
  const { id } = await params;
  const estate = await getCachedAgentEstate(user.id, id);
  if (!estate) return null;

  const canContact = estate.permissions.can('contact_owner');
  const conversations = canContact
    ? await loadEstateConversations(estateListingIds(estate))
    : [];
  const owner = estate.owner;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {!canContact ? (
          <RestrictedNotice message="Owner contact details are not delegated in your mandate. You can still see who the owner of record is, but direct communication is restricted." />
        ) : (
          <ReadOnlyNotice message="Owner communication is delegated to you. Messages are recorded in the shared conversation history." />
        )}

        <SectionCard title="Owner of record">
          {owner ? (
            <div className="space-y-1">
              <StatLine label={copyText('common.name')} value={owner.fullName || 'Not provided'} />
              <StatLine label={copyText('common.email')} value={canContact ? owner.email : 'Restricted by mandate'} />
              <StatLine label={copyText('common.phone')} value={canContact ? (owner.phone || 'Not provided') : 'Restricted by mandate'} />
              <StatLine label={copyText('common.role')} value="Property owner" />
            </div>
          ) : (
            <p className="text-sm text-zinc-500">Owner details are not available for this estate.</p>
          )}
          <div className="mt-4">
            <ContactOwner
              agentId={user.id}
              ownerId={owner?.id ?? null}
              ownerName={owner?.fullName}
              listingId={estate.listings[0]?.id ?? null}
              propertyId={estate.propertyId}
              disabledReason={!canContact ? 'Contacting the owner is not included in your mandate.' : undefined}
            />
          </div>
        </SectionCard>

        {canContact && (
          <SectionCard title="Communication history" description="Conversations linked to this estate.">
            {conversations.length === 0 ? (
              <p className="text-sm text-zinc-500">No conversations have been linked to this estate yet.</p>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/60">
                {conversations.map((conversation) => (
                  <li key={conversation.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">{conversation.subject ?? copyText('workspace.conversation')}</p>
                      <p className="truncate text-xs text-zinc-500">{conversation.lastMessage ?? copyText('common.noMessagesYet')}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <StatusPill tone={statusTone(conversation.status)}>{conversation.status}</StatusPill>
                      <p className="mt-1 text-[11px] text-zinc-400">{conversation.lastMessageAt ? formatDate(conversation.lastMessageAt.toISOString()) : copyText('common.notProvided')}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/dashboard/agent/messages" className="mt-4 inline-flex text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">
              {copyText('navigation.openMessages')}
            </Link>
          </SectionCard>
        )}
      </div>

      <div className="space-y-4">
        <SectionCard title="Assignment details">
          <div className="space-y-1">
            <StatLine label={copyText('operations.mandate')} value={estate.mandate.type === 'direct' ? 'Direct listing' : estate.mandate.type === 'exclusive' ? 'Exclusive' : 'Co-brokered'} />
            <StatLine label="Assignment status" value={<StatusPill tone={statusTone(estate.mandate.status)}>{estate.mandate.status}</StatusPill>} />
            <StatLine label="Effective from" value={formatDate(estate.mandate.effectiveFrom)} />
            <StatLine label="Effective until" value={formatDate(estate.mandate.effectiveUntil)} />
            <StatLine label={copyText('common.accepted')} value={formatDate(estate.mandate.acceptedAt)} />
            <StatLine label="Owner communication" value={canContact ? 'Delegated' : 'Restricted'} />
          </div>
        </SectionCard>

        <SectionCard title="Owner instructions">
          <p className="text-sm text-zinc-500">
            No owner-specific instructions have been recorded against this mandate. Approval requirements follow the mandate permissions shown under Mandate &amp; permissions.
          </p>
          <Link href={`/dashboard/agent/properties/${estate.id}/mandate`} className="mt-3 inline-flex text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-300">
            Review mandate
          </Link>
        </SectionCard>
      </div>
    </div>
  );
}
