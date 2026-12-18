import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import {
  formattedDate, readableStatus, readingQualityLabel, recordReading, remitaDiscoOptions, validatePrepaidMeter,
  type ElectricityMeter as Meter, type Overview,
} from '@/components/electricity/client';
import { hierarchy } from './portfolio';
import s from './power.module.css';

export type Registration = {
  open: boolean;
  saving: boolean;
  error: string;
  show: () => void;
  close: () => void;
  submit: (event: FormEvent<HTMLFormElement>) => void;
};

export function PowerSheet({ title, description, close, busy, children }: {
  title: string; description: string; close: () => void; busy: boolean; children: ReactNode;
}) {
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Sheet open onOpenChange={open => { if (!open && !busy) close(); }}>
      <SheetContent className={s.sheet} aria-busy={busy}
        onOpenAutoFocus={() => { opener.current = document.activeElement as HTMLElement; }}
        onCloseAutoFocus={event => {
          event.preventDefault();
          const target = opener.current;
          if (target?.isConnected && !target.matches(':disabled')) target.focus({ preventScroll: true });
          else document.getElementById('electricity-meters')?.focus({ preventScroll: true });
        }}>
        <SheetTitle>{title}</SheetTitle>
        <SheetDescription>{description}</SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  );
}

export function FormActions({ error, busy, close, action, disabled }: {
  error: string; busy: boolean; close: () => void; action: string; disabled?: boolean;
}) {
  return (
    <footer>
      {error && <p className={s.error} role="alert">{error}</p>}
      <button className={s.outline} type="button" onClick={close} disabled={busy}>Cancel</button>
      <button className={s.primary} type="submit" disabled={busy || disabled}>{action}</button>
    </footer>
  );
}

const locationGroups = [
  ['property', 'Properties'], ['listing', 'Listed properties'],
  ['building', 'Buildings and common areas'], ['unit', 'Units'],
] as const;

export function RegistrationSheet({ registration, locations }: {
  registration: Registration; locations: Overview['locations'];
}) {
  const { saving, error, submit, close } = registration;
  const [selected, setSelected] = useState('');
  const choice = locations.find(item => item.kind + 'Id:' + item.id === selected);
  return (
    <PowerSheet title="Register meter" description="Link a meter to a managed location. It stays unverified until a provider confirms it."
      busy={saving} close={close}>
      <form onSubmit={submit}>
        <fieldset className={s.fields} disabled={saving}>
          <legend>Meter details</legend>
          <label>Meter number *<input name="meterNumber" required minLength={4} maxLength={40} autoComplete="off" /></label>
          <label>Meter type
            <select name="meterType">
              <option value="unknown">Not confirmed</option><option value="prepaid">Prepaid</option><option value="postpaid">Postpaid</option>
            </select>
          </label>
          <label>DisCo
            <input name="disco" maxLength={80} list="discos" placeholder="As printed on the bill" />
            <datalist id="discos">{remitaDiscoOptions.map(([value, label]) => <option key={value} value={value.toUpperCase()}>{label}</option>)}</datalist>
          </label>
          <label>Serial number<input name="serialNumber" maxLength={80} /></label>
          <label>Brand<input name="brand" maxLength={80} /></label>
          <label>Model<input name="model" maxLength={80} /></label>
        </fieldset>
        <fieldset disabled={saving}>
          <legend>Location assignment</legend>
          <label>Property, building or unit *
            <select name="location" required value={selected} onChange={event => setSelected(event.target.value)} disabled={!locations.length}>
              <option value="">Choose a location</option>
              {locationGroups.map(([kind, group]) => {
                const options = locations.filter(item => item.kind === kind);
                return options.length > 0 && <optgroup key={kind} label={group}>
                  {options.map(item => <option key={item.id} value={kind + 'Id:' + item.id}>{item.label}</option>)}
                </optgroup>;
              })}
            </select>
          </label>
          {!locations.length && <p data-tone="warning">No managed properties, buildings or units are available to select.</p>}
          {choice && <p>{choice.label}</p>}
          <label className={s.checkbox}>
            <input type="checkbox" name="isShared" key={selected} defaultChecked={choice?.kind === 'building'} />
            Shared or common-area meter
          </label>
          <p>Choose a building for common areas. Mark the meter as shared if it serves several units or facilities such as lifts and outdoor lighting.</p>
        </fieldset>
        <fieldset disabled={saving}>
          <legend>Operational notes</legend>
          <label>Purpose (optional)<input name="purpose" maxLength={120} placeholder="e.g. Gatehouse and security lights" /></label>
        </fieldset>
        <FormActions busy={saving} disabled={!choice} error={error} close={close} action={saving ? 'Saving…' : 'Save meter record'} />
      </form>
    </PowerSheet>
  );
}

export function MeterSheet({ meter, validate, close, saved }: {
  meter: Meter; validate: boolean; close: () => void; saved: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [type, setType] = useState('manual');
  const [disco, setDisco] = useState(meter.disco?.trim().toLowerCase() || '');
  const latest = meter.latestReading;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      if (validate) await validatePrepaidMeter(meter.id, disco);
      else await recordReading(meter.id, form);
      saved(validate ? 'Meter verified with Remita.' : readableStatus(type) + ' reading recorded for ' + meter.meterNumber + '.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update this meter.');
      setBusy(false);
    }
  }
  return (
    <PowerSheet title={validate ? 'Validate meter' : 'Record reading'}
      description={[meter.meterNumber, ...hierarchy(meter)].join(' · ')} busy={busy} close={close}>
      <form onSubmit={submit}>
        <div className={s.details}>
          <h3>{[readableStatus(meter.meterType), meter.disco || 'DisCo missing', meter.brand, meter.model].filter(Boolean).join(' · ')}</h3>
          {meter.purpose && <p>{meter.purpose}</p>}
          <p>Vending provider · {meter.vendingProvider?.name || 'Unassigned'}</p>
          <p>Monitoring provider · {meter.monitoringProvider?.name || 'Unassigned'}</p>
          {latest && <p>Latest {latest.readingType} reading · {latest.value} {latest.unit} · {formattedDate(latest.readingAt)}
            {' · '}{readingQualityLabel[latest.quality] || readableStatus(latest.quality)} · {readableStatus(latest.source)}</p>}
        </div>
        {validate ? <fieldset disabled={busy}>
          <legend>Remita verification</legend>
          <label>DisCo *
            <select required value={disco} onChange={e => setDisco(e.target.value)}>
              <option value="">Select DisCo</option>
              {disco && !remitaDiscoOptions.some(([code]) => code === disco) && <option value={disco}>{meter.disco}</option>}
              {remitaDiscoOptions.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
          <p>Check the meter number and distribution company against the bill. Remita confirms prepaid meters only.</p>
        </fieldset> : <fieldset disabled={busy}>
          <legend>Manual entry</legend>
          <label>Reading (kWh) *<input name="value" type="number" inputMode="decimal" required min="0" max="1000000000" step="0.001" /></label>
          <label>Reading purpose *
            <select name="type" value={type} onChange={event => setType(event.target.value)} required>
              <option value="manual">Manual observation</option>
              <option value="opening">Move-in opening reading</option>
              <option value="closing">Move-out closing reading</option>
            </select>
          </label>
          <label>Notes (optional)<textarea name="note" rows={3} maxLength={500} /></label>
          <p role="status" data-tone={type === 'closing' ? 'warning' : undefined}>
            {type === 'closing' ? 'Saving this closing reading ends the current tenant assignment.' : 'This reading will be labelled as manually entered.'}
          </p>
        </fieldset>}
        <FormActions busy={busy} error={error} close={close} disabled={validate && !disco}
          action={validate ? busy ? 'Validating…' : 'Validate with Remita' : busy ? 'Saving…' : 'Save reading'} />
      </form>
    </PowerSheet>
  );
}
