'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import MessagePage from "@/components/ui/message-page";

type Props = {
  conversationId: string;
  userId: string;
  userName: string;
  userRole: string;
};

export default function ChatInitializer({ conversationId, userId, userName, userRole }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    const currentConversationId = searchParams.get('conversationId');
    if (currentConversationId !== conversationId) {
      const params = new URLSearchParams(searchParams.toString());
      params.set('conversationId', conversationId);
      router.replace(`${pathname}?${params.toString()}`);
    }
  }, [conversationId, pathname, router, searchParams]);

  return <MessagePage userId={userId} userName={userName} userRole={userRole} />;
}
