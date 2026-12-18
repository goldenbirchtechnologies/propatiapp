import { useState, type FormEvent } from 'react';
import { Building2, Gauge } from 'lucide-react';
import {
  readableStatus, recordReading, remitaDiscoOptions, validatePrepaidMeter,
  type ElectricityMeter, type Overview,
} from '@/components/electricity/client';
import { hierarchy } from '@/components/electricity/portfolio';
import { s } from '../_portfolio/Workspace';
import { d, Sheet } from '../_people/Directory';
import c from './electricity.module.css';

export type Registration = {
  open: boolean;
  saving: boolean;
  error: string;
  submit: (event: FormEvent<HTMLFormElement>) => void;
  show: () => void;
  close: () => void;
};

export function FormActions({ busy, disabled, error, close, action }: {
  busy: boolean; disabled?: boolean; error: string; close: () => void; action: string;
}) {
  return <>
    {error && <p role="alert" className={c.error}>{error}</p>}
    <footer className={c.formActions}>
      <button type="button" className={s.btn} onClick={close} disabled={busy}>Cancel</button>
      <button type="submit" className={s.primary} disabled={busy || disabled}>{action}</button>
    </footer>
  </>;
}

export function RegistrationSheet({ registration, locations }: { registration: Registration; locations: Overview['locations'] }) {
  const { submit, saving, close, error } = registration;
  return (
    <Sheet wide formFocusFallback="electricity-register" title="Register a meter" description="Link a meter to your property. You can validate prepaid meters with Remita after registration."
      busy={saving} onClose={close}>
      <form onSubmit={submit} className={`${d.form} ${c.form}`}>
        <fieldset disabled={saving}>
          <legend><Gauge size={17} />Meter details</legend>
          <div className={c.fields}>
            <label>Meter number *
              <input required name="meterNumber" minLength={4} maxLength={40} autoComplete="off" />
              <small>Include any leading zeros.</small>
            </label>
            <label>Meter type
              <select name="meterType">
                <option value="unknown">Not confirmed</option>
                <option value="prepaid">Prepaid</option>
                <option value="postpaid">Postpaid</option>
              </select>
              <small>Only prepaid meters can receive tokens.</small>
            </label>
            <label>DisCo (optional)
              <input name="disco" list="electricity-discos" maxLength={80} placeholder="As shown on the bill" />
              <datalist id="electricity-discos">
                {remitaDiscoOptions.map(([code, label]) => <option key={code} value={code.toUpperCase()}>{label}</option>)}
              </datalist>
              <small>Choose the distribution company for validation.</small>
            </label>
            <label>Brand (optional)<input name="brand" maxLength={80} /></label>
            <label>Model (optional)<input name="model" maxLength={80} /></label>
            <label>Serial number (optional)<input name="serialNumber" maxLength={80} /></label>
          </div>
        </fieldset>
        <fieldset disabled={saving}>
          <legend><Building2 size={17} />Property assignment</legend>
          <div className={c.assignment}>
            <label>Property, building or unit *
              <select name="location" required>
                <option value="">Choose a location</option>
                {locations.map(location => {
                  const key = location.kind + 'Id:' + location.id;
                  return <option value={key} key={key}>{location.label}</option>;
                })}
              </select>
              {!locations.length && <small data-tone="warn">No managed properties or units are available.</small>}
            </label>
            <label>Purpose (optional)
              <input name="purpose" maxLength={120} placeholder="Common area lighting" />
              <small>What does this meter supply?</small>
            </label>
          </div>
          <label className={d.choice}><input type="checkbox" name="isShared" />
            <span>Shared meter<small>Select if this meter supplies multiple units or a shared space.</small></span>
          </label>
        </fieldset>
        <FormActions busy={saving} disabled={!locations.length} close={close} error={error} action={saving ? 'Registering…' : 'Register meter'} />
      </form>
    </Sheet>
  );
}

export type MeterAction = { meter: ElectricityMeter; validate: boolean };

export function MeterSheet({ meter, validate, close, saved }: MeterAction & {
  close: () => void;
  saved: (message: string, reading?: NonNullable<ElectricityMeter['latestReading']>) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [type, setType] = useState('manual');
  const initial = meter.disco?.trim().toLowerCase() || '';
  const [disco, setDisco] = useState(initial);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (validate) {
        await validatePrepaidMeter(meter.id, disco);
        saved('Meter ' + meter.meterNumber + ' verified with Remita.');
      } else {
        const reading = await recordReading(meter.id, new FormData(event.currentTarget));
        saved(readableStatus(type) + ' reading saved for ' + meter.meterNumber + '.', reading);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save changes.');
      setBusy(false);
    }
  }
  return (
    <Sheet formFocusFallback="electricity-meters" title={validate ? 'Validate meter' : 'Record reading'}
      description={[meter.meterNumber, ...hierarchy(meter)].join(' · ')} onClose={close} busy={busy}>
      <form className={`${d.form} ${c.form}`} onSubmit={submit}>
        <p>{[readableStatus(meter.meterType), meter.disco, meter.brand, meter.model, meter.serialNumber].filter(Boolean).join(' · ')}</p>
        <fieldset disabled={busy}>
          {validate ? <label>Distribution company (DisCo) *
            <select required value={disco} onChange={event => setDisco(event.target.value)}>
              <option value="">Select DisCo</option>
              {initial && !remitaDiscoOptions.some(([code]) => code === initial) && <option value={initial}>{meter.disco}</option>}
              {remitaDiscoOptions.map(([code, label]) => <option value={code} key={code}>{label}</option>)}
            </select>
            <small>Remita will check the prepaid meter number against this company’s records.</small>
          </label> : <>
            <label>Meter reading (kWh) *
              <input required name="value" type="number" inputMode="decimal" min="0" max="1000000000" step="0.001" />
            </label>
            <label>Reading purpose *
              <select name="type" required value={type} onChange={event => setType(event.target.value)}>
                <option value="manual">Manual observation</option>
                <option value="opening">Move-in opening reading</option>
                <option value="closing">Move-out closing reading</option>
              </select>
            </label>
            <label>Notes (optional)<input name="note" maxLength={500} /></label>
            <p role="status" data-tone={type === 'closing' ? 'warn' : undefined}>
              {type === 'closing' ? 'Saving this closing reading ends the current tenant assignment.' : 'This reading will be labelled as manually entered.'}
            </p>
          </>}
        </fieldset>
        <FormActions busy={busy} disabled={validate && !disco} error={error} close={close}
          action={validate ? busy ? 'Validating…' : 'Validate with Remita' : busy ? 'Saving…' : 'Save reading'} />
      </form>
    </Sheet>
  );
}
