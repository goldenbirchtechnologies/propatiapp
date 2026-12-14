import { QueryClient } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { messagesKeys } from '@/hooks/useMessages';

it('updates inbox previews without treating a thread or its details as a conversation list', () => {
  const cache = new QueryClient();
  const list = messagesKeys.conversationList({ page: 1 });
  const search = messagesKeys.conversationList({ search: 'villa' });
  const thread = messagesKeys.conversation('chat');
  const details = messagesKeys.conversationDetails('chat');
  cache.setQueryData(list, { data: [{ id: 'chat' }] });
  cache.setQueryData(search, { data: [{ id: 'chat' }] });
  cache.setQueryData(thread, { data: [{ id: 'message' }] });
  cache.setQueryData(details, { contacts: [] });
  cache.setQueriesData({ queryKey: messagesKeys.conversationLists() }, () => 'updated');
  expect(cache.getQueryData(list)).toBe('updated');
  expect(cache.getQueryData(search)).toBe('updated');
  expect(cache.getQueryData(thread)).toEqual({ data: [{ id: 'message' }] });
  expect(cache.getQueryData(details)).toEqual({ contacts: [] });
  cache.clear();
});
