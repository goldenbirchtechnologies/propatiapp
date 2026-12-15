'use client';

import { useTranslations } from 'next-intl';
import React from 'react';
import { MessageSquare, Inbox } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';

interface MessagesEmptyStateProps {
  variant?: 'inbox' | 'conversation';
  userRole?: 'landlord' | 'tenant' | 'agent' | 'admin';
}

export function MessagesEmptyState({ variant = 'inbox', userRole = 'tenant' }: MessagesEmptyStateProps) {
  const copyText = useTranslations();

  const router = useRouter();

  if (variant === 'conversation') {
    return (
      <div className="flex flex-col items-center justify-center h-full py-12 px-4 text-center">
        <div className="bg-muted rounded-full p-6 mb-4">
          <MessageSquare className="h-12 w-12 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-2">{copyText('common.noMessagesYet')}</h3>
        <p className="text-sm text-muted-foreground max-w-sm mb-6">
          Send your first message to start the conversation
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] py-12 px-4 text-center">
      <div className="bg-muted rounded-full p-6 mb-4">
        <Inbox className="h-12 w-12 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold text-foreground mb-2">{copyText('common.noMessagesYet')}</h3>
      <p className="text-sm text-muted-foreground max-w-sm mb-6">
        {userRole === 'landlord'
          ? 'When tenants contact you about your properties, their messages will appear here.'
          : 'Start a conversation about a property you are interested in.'}
      </p>
      {userRole !== 'landlord' && (
        <Button
          onClick={() => router.push('/listings')}
          variant="default"
        >
          {copyText('dashboard.browseListings')}
        </Button>
      )}
    </div>
  );
}
