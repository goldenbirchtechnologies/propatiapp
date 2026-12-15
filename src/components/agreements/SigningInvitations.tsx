'use client';
import Link from 'next/link';
import { useState, useEffect } from 'react';

export function SigningInvitations() {
  const [items, setItems] = useState<
    { id: string; title: string; role: string; status: string; href: string }[]
  >([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/agreements/invitations', { cache: 'no-store', signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        setItems(await r.json());
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, []);
  if (error) return <p role="alert">Could not load signing invitations. Refresh to try again.</p>;
  if (!items.length) return null;
  return (
    <section className="mb-4 rounded-xl border border-emerald-700/20 bg-emerald-500/5 p-4">
      <h2 className="font-semibold">Your signing invitations</h2>
      {items.map((item) => (
        <Link
          key={item.id}
          href={item.href}
          className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
        >
          <span>
            {item.title} · {item.role}
          </span>
          <strong className="text-primary underline">{item.status}</strong>
        </Link>
      ))}
    </section>
  );
}
