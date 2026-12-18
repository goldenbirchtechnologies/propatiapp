import { Building2, FilePenLine, House, HousePlus, UsersRound, ContactRound } from 'lucide-react';

// Keep related live and draft counts next to each other.
export const metrics = [
  ['properties', House],
  ['propertyDrafts', HousePlus],
  ['listings', Building2],
  ['drafts', FilePenLine],
  ['assignments', ContactRound],
  ['seats', UsersRound],
] as const;
