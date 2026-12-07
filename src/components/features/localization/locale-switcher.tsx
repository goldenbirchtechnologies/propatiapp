'use client';

import { Globe } from 'lucide-react';

// The app currently serves English and has no locale-prefixed routes.
export function LocaleSwitcher() {
  return <span className="inline-flex items-center gap-2 text-sm text-muted-foreground" aria-label="Language: English"><Globe className="h-4 w-4" aria-hidden="true" />English</span>;
}
