'use client';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Trash2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { propertiesPath } from './model';
import { s } from './Workspace';

type RecordInfo = {
  id: string;
  name: string;
  description?: string | null;
  intendedUse?: string | null;
  identifier?: string;
  capacity?: number | null;
};

export function EditRecord({ record, propertyId }: { record: RecordInfo; propertyId?: string }) {
  const copyText = useTranslations();

  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const kind = propertyId ? 'unit' : 'property';
  const endpoint = propertyId
    ? `/api/properties/${propertyId}/spaces/${record.id}`
    : `/api/properties/${record.id}`;
  async function save(form: FormData) {
    setBusy(true);
    setError('');
    const field = (key: string) => String(form.get(key) ?? '').trim();
    const values = propertyId
      ? {
          identifier: field('identifier'),
          capacity: field('capacity') ? Number(field('capacity')) : null,
        }
      : { description: field('description'), intendedUse: field('intendedUse') };
    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: field('name'), ...values }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Could not save changes');
      setOpen(false);
      router.refresh();
      toast({ title: 'Changes saved' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save changes');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className={s.btn}
        onClick={() => {
          setError('');
          setOpen(true);
        }}
      >
        <Pencil size={15} />
        {copyText('common.edit')} {kind}
      </button>
      <Dialog open={open} onOpenChange={(v) => !busy && setOpen(v)}>
        <DialogContent className={s.popup}>
          <DialogTitle>{copyText('common.edit')} {kind}</DialogTitle>
          <DialogDescription>Update the details saved in your property register.</DialogDescription>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save(new FormData(e.currentTarget));
            }}
          >
            <label>
              {copyText('common.name')}
              <input
                required
                minLength={propertyId ? 1 : 2}
                maxLength={propertyId ? 120 : 160}
                name="name"
                defaultValue={record.name}
              />
            </label>
            {propertyId ? (
              <>
                <label>
                  Unit identifier
                  <input required maxLength={80} name="identifier" defaultValue={record.identifier} />
                </label>
                <label>
                  {copyText('operations.capacity')}
                  <input type="number" min="0" name="capacity" defaultValue={record.capacity ?? ''} />
                </label>
              </>
            ) : (
              <>
                <label>
                  Intended use
                  <input name="intendedUse" maxLength={200} defaultValue={record.intendedUse || ''} />
                </label>
                <label>
                  {copyText('common.description')}
                  <textarea
                    rows={4}
                    name="description"
                    maxLength={10000}
                    defaultValue={record.description || ''}
                  />
                </label>
              </>
            )}
            {error && (
              <p role="alert" className={s.danger}>
                {error}
              </p>
            )}
            <button className={s.primary} disabled={busy}>
              {busy ? copyText('common.saving') : copyText('common.saveChanges')}
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteProperties({
  records,
  onClose,
  detail = false,
}: {
  records: RecordInfo[];
  onClose: () => void;
  detail?: boolean;
}) {
  const copyText = useTranslations();

  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    setBusy(true);
    let removed = 0;
    try {
      for (const item of records) {
        const res = await fetch('/api/properties/' + item.id, { method: 'DELETE' });
        if (!res.ok) throw new Error((await res.json()).error || `Could not delete ${item.name}`);
        removed++;
      }
      onClose();
      if (detail) router.replace(propertiesPath);
      toast({ title: records.length > 1 ? 'Properties deleted' : 'Property deleted' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete property');
    } finally {
      if (removed) router.refresh();
      setBusy(false);
    }
  }
  return (
    <Dialog open={records.length > 0} onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className={s.popup}>
        <DialogTitle>
          {copyText('operations.delete')} {records.length > 1 ? `${records.length} properties` : records[0]?.name}?
        </DialogTitle>
        <DialogDescription>
          This permanently deletes the selected properties, their units and linked listings. You can’t
          undo this action.
        </DialogDescription>
        {records.length > 1 && (
          <p className="my-4 max-h-36 overflow-auto">{records.map((r) => r.name).join(', ')}</p>
        )}
        {error && (
          <p role="alert" className={s.danger}>
            {error}
          </p>
        )}
        <div className={s.actions}>
          <button className={s.btn} disabled={busy} onClick={onClose}>
            {copyText('common.cancel')}
          </button>
          <button className={s.remove} disabled={busy} onClick={remove}>
            <Trash2 size={15} />
            {busy ? 'Deleting…' : 'Delete permanently'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
