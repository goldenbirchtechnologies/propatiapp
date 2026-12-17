'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Check, Loader2, Plus, Trash2 } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import SpecularButton from '@/components/ui/specular-button';
import { Editor, e } from '../../_portfolio/Editor';
import { Cover, Facts, s } from '../../_portfolio/Workspace';
import { count } from '../../_portfolio/model';

type Category =
  'residential' | 'commercial' | 'industrial' | 'hospitality' | 'outdoor_recreation' | 'mixed_use';
type Space = {
  id: string;
  categoryName: string;
  spaceType: string;
  name: string;
  identifier: string;
  capacity: string;
  amenities: string;
};
const CATEGORIES: Record<
  Category,
  { label: string; hint: string; subtypes: string[]; spaceTypes: string[]; facilities: string[] }
> = {
  residential: {
    label: 'Residential',
    hint: 'Homes, apartments and estates',
    subtypes: [
      'House',
      'Apartment building',
      'Duplex',
      'Bungalow',
      'Estate',
      'Hostel',
      'Residential complex',
    ],
    spaceTypes: ['Apartment', 'House', 'Bedroom', 'Residential unit'],
    facilities: ['Parking', 'Generator', 'Elevator', 'Garden', 'Gym', 'Swimming pool', 'Security'],
  },
  commercial: {
    label: 'Commercial',
    hint: 'Shops, offices and showrooms',
    subtypes: [
      'Shopping mall',
      'Shopping complex',
      'Retail plaza',
      'Office building',
      'Business centre',
      'Showroom',
    ],
    spaceTypes: ['Retail shop', 'Kiosk', 'Office suite', 'Showroom'],
    facilities: [
      'Customer parking',
      'Backup power',
      'Loading access',
      'Security',
      'Fire safety',
      'Elevator',
    ],
  },
  industrial: {
    label: 'Industrial',
    hint: 'Warehouses, factories and logistics',
    subtypes: [
      'Warehouse',
      'Factory',
      'Distribution centre',
      'Logistics facility',
      'Storage facility',
    ],
    spaceTypes: ['Warehouse bay', 'Storage unit', 'Loading bay', 'Production space'],
    facilities: [
      'Loading docks',
      'Industrial power',
      'Fire suppression',
      'Security',
      'High ceilings',
      'Cold storage',
    ],
  },
  hospitality: {
    label: 'Hospitality',
    hint: 'Hotels, resorts and short stays',
    subtypes: ['Hotel', 'Resort', 'Guest house', 'Serviced apartment', 'Lodge'],
    spaceTypes: ['Standard room', 'Deluxe room', 'Executive suite', 'Villa', 'Dormitory bed'],
    facilities: [
      'Reception',
      'Restaurant',
      'Housekeeping',
      'Swimming pool',
      'Conference facilities',
      'Laundry',
    ],
  },
  outdoor_recreation: {
    label: 'Outdoor & recreation',
    hint: 'Campsites, glamping and parks',
    subtypes: [
      'Campsite',
      'Tent facility',
      'Glamping facility',
      'Recreational park',
      'Holiday ground',
    ],
    spaceTypes: ['Camping pitch', 'Tent', 'Cabin', 'Recreational space'],
    facilities: [
      'Water supply',
      'Sanitation',
      'Electricity hookups',
      'Security',
      'Recreational facilities',
    ],
  },
  mixed_use: {
    label: 'Mixed-use',
    hint: 'Homes and businesses',
    subtypes: ['Mixed-use building', 'Mixed-use estate', 'Integrated development'],
    spaceTypes: ['Apartment', 'Retail shop', 'Office suite', 'Hospitality room', 'Storage unit'],
    facilities: [
      'Parking',
      'Backup power',
      'Security',
      'Fire safety',
      'Elevator',
      'Loading access',
    ],
  },
};
const makeSpace = (categoryName: string, spaceType: string): Space => ({
  id: `${Date.now()}-${Math.random()}`,
  categoryName,
  spaceType,
  name: '',
  identifier: '',
  capacity: '',
  amenities: '',
});

export default function AddPropertyClient({ blocked = false }: { blocked?: boolean }) {
  const copyText = useTranslations();

  const router = useRouter();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [planLimit, setPlanLimit] = useState(false);
  const [category, setCategory] = useState<Category>('residential');
  const def = CATEGORIES[category];
  const [form, setForm] = useState({
    subtype: '',
    name: '',
    intendedUse: '',
    description: '',
    country: 'Nigeria',
    state: 'Lagos',
    city: '',
    address: '',
    landmarks: '',
    reference: '',
    floors: '',
    buildingArea: '',
    landSize: '',
  });
  const [facilities, setFacilities] = useState<string[]>([]);
  const [spaces, setSpaces] = useState<Space[]>([makeSpace('Residential', 'Apartment')]);
  const set = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  const addSpace = (group = def.label, type = def.spaceTypes[0]) =>
    setSpaces((current) => [...current, makeSpace(group, type)]);
  const updateSpace = (id: string, patch: Partial<Space>) =>
    setSpaces((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const [bulk, setBulk] = useState('5');
  const [showBulk, setShowBulk] = useState(false);
  const bulkAdd = () => {
    const n = Number(bulk);
    if (!Number.isInteger(n) || n < 1 || n > 500)
      return setError('Enter a whole number from 1 to 500.');
    setSpaces((current) => [
      ...current,
      ...Array.from({ length: n }, () => makeSpace(def.label, def.spaceTypes[0])),
    ]);
    setShowBulk(false);
    setError('');
  };
  const configuredSpaces = spaces.map((space, index) => ({
    ...space,
    identifier:
      space.identifier.trim() ||
      space.name.trim() ||
      space.spaceType.slice(0, 3).toUpperCase() + '-' + (index + 1),
  }));
  const go = (target: number) => {
    setError('');
    setStep(target);
  };
  const next = () => {
    if (step === 1 && (!form.subtype || form.name.trim().length < 2))
      return setError('Choose a property type and enter a name of at least two characters.');
    if (
      step === 2 &&
      ([form.city, form.state, form.country].some((value) => value.trim().length < 2) ||
        form.address.trim().length < 5)
    )
      return setError('Enter the country, state, city and full street address.');
    if (step === 4) {
      const ids = configuredSpaces.map((space) => space.identifier.toLowerCase());
      if (new Set(ids).size !== ids.length) return setError('Give each space a unique identifier.');
      if (
        spaces.some(
          (item) =>
            item.capacity && (!Number.isInteger(Number(item.capacity)) || Number(item.capacity) < 0)
        )
      )
        return setError('Use whole numbers of zero or more for capacity.');
    }
    go(step + 1);
  };
  const save = async (onboardingStatus: 'draft' | 'submitted') => {
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/properties', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          ...form,
          ownershipRefs: form.reference ? { reference: form.reference } : undefined,
          physicalAttributes: {
            floors: form.floors ? Number(form.floors) : undefined,
            buildingAreaSqm: form.buildingArea ? Number(form.buildingArea) : undefined,
            landSizeSqm: form.landSize ? Number(form.landSize) : undefined,
          },
          facilities: { selected: facilities },
          spaces: configuredSpaces.map((s) => ({
            categoryName: s.categoryName,
            spaceType: s.spaceType,
            name: s.name || s.identifier,
            identifier: s.identifier,
            capacity: s.capacity ? Number(s.capacity) : undefined,
            amenities: s.amenities
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean),
          })),
          onboardingStatus,
        }),
      });
      const body = await response.json();
      setPlanLimit(body.code === 'FEATURE_GATED');
      if (!response.ok) throw new Error(body.error || 'Could not save property');
      router.push(`/dashboard/landlord/properties?registered=${body.property?.id || ''}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save property');
    } finally {
      setSaving(false);
    }
  };

  function field(
    key: keyof typeof form,
    title: string,
    placeholder = '',
    required = false,
    numeric = false
  ) {
    return (
      <label>
        {title}
        {required ? ' *' : ''}
        <Input
          required={required}
          placeholder={placeholder}
          type={numeric ? 'number' : 'text'}
          min={numeric ? 0 : undefined}
          value={form[key]}
          onChange={(event) => set(key, event.target.value)}
        />
      </label>
    );
  }
  return (
    <Editor
      title={copyText('common.addProperty')}
      step={step - 1}
      steps={['Property details', 'Location', 'Facilities', 'Spaces', 'Review']}
      goTo={(i) => go(i + 1)}
      blocked={blocked}
      category={category}
      name={form.name || 'New property'}
      detail={[form.subtype || def.label, form.city].filter(Boolean).join(' · ')}
      footer={
        <>
          <button
            className={s.btn}
            disabled={saving}
            onClick={() => (step === 1 ? router.back() : go(step - 1))}
          >
            <ArrowLeft size={16} />
            {copyText('common.back')}
          </button>
          {step < 5 ? (
            <SpecularButton className={s.primary} onClick={next} size="md">
              {copyText('common.continue')} <ArrowRight size={16} />
            </SpecularButton>
          ) : (
            <div className={s.actions}>
              <button className={s.btn} disabled={saving} onClick={() => save('draft')}>
                {copyText('common.saveDraft')}
              </button>
              <SpecularButton className={s.primary} disabled={saving} onClick={() => save('submitted')} size="md">
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                Submit property
              </SpecularButton>
            </div>
          )}
        </>
      }
    >
      {step === 1 && (
        <section>
          <h2>What kind of property is it?</h2>
          <p>Choose a category to see the property types and spaces you can add.</p>
          <div className={e.choices}>
            {(Object.keys(CATEGORIES) as Category[]).map((key) => (
              <button
                key={key}
                aria-pressed={category === key}
                onClick={() => {
                  if (key === category) return;
                  setCategory(key);
                  set('subtype', '');
                  setError('');
                  setFacilities([]);
                  setSpaces([makeSpace(CATEGORIES[key].label, CATEGORIES[key].spaceTypes[0])]);
                }}
              >
                <span className={e.art}>
                  <Cover category={key} name={CATEGORIES[key].label} />
                </span>
                {category === key && <Check size={21} />}
                <strong>{CATEGORIES[key].label}</strong>
                <small>{CATEGORIES[key].hint}</small>
              </button>
            ))}
          </div>
          <div className={e.fields}>
            {field('name', 'Property name', 'e.g. Cedar Court', true)}
            <label>
              Property type *
              <select
                required
                value={form.subtype}
                onChange={(event) => set('subtype', event.target.value)}
              >
                <option value="">Select a type</option>
                {def.subtypes.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            {field('intendedUse', 'Intended use', 'e.g. Long-term rentals')}
            {field('reference', 'Ownership reference', 'Title number or internal ID')}
            <label className={e.full}>
              {copyText('common.description')}
              <Textarea
                rows={3}
                value={form.description}
                onChange={(event) => set('description', event.target.value)}
                placeholder="Describe the building, grounds or layout"
              />
            </label>
          </div>
        </section>
      )}
      {step === 2 && (
        <section>
          <h2>Where is the property?</h2>
          <p>Use the physical address of the property.</p>
          <div className={e.fields}>
            {field('country', 'Country', '', true)}
            {field('state', 'State or province', '', true)}
            {field('city', 'City', '', true)}
            {field('address', 'Street address', 'House number and street', true)}
            <label className={e.full}>
              Landmarks and access notes
              <Textarea
                rows={2}
                maxLength={500}
                value={form.landmarks}
                onChange={(event) => set('landmarks', event.target.value)}
              />
            </label>
          </div>
          <div className={e.section}>
            <h2>Dimensions</h2>
            <div className={e.fields}>
              {category !== 'outdoor_recreation' && field('floors', 'Floors', '', false, true)}
              {field('buildingArea', 'Building area (m²)', '', false, true)}
              {field('landSize', 'Land area (m²)', '', false, true)}
            </div>
          </div>
        </section>
      )}
      {step === 3 && (
        <section>
          <h2>Shared facilities</h2>
          <p>
            Select everything available to people across the property. Add features for individual
            spaces in the next step.
          </p>
          <div className={e.checks}>
            {def.facilities.map((item) => (
              <label key={item}>
                <input
                  type="checkbox"
                  checked={facilities.includes(item)}
                  onChange={(event) =>
                    setFacilities(
                      event.target.checked
                        ? [...facilities, item]
                        : facilities.filter((x) => x !== item)
                    )
                  }
                />
                {item}
              </label>
            ))}
          </div>
        </section>
      )}
      {step === 4 && (
        <section>
          <h2>Set up your spaces</h2>
          <p>
            Add each space you manage separately. Leave the identifier blank to use its name or an
            automatic code.
          </p>
          <div className={s.actions}>
            <button className={s.btn} onClick={() => addSpace()}>
              <Plus size={16} />
              Add space
            </button>
            <button
              className={s.btn}
              aria-expanded={showBulk}
              onClick={() => setShowBulk(!showBulk)}
            >
              Bulk add
            </button>
          </div>
          {showBulk && (
            <div className={e.bulk}>
              <label>
                Number to add
                <Input
                  type="number"
                  min="1"
                  max="500"
                  value={bulk}
                  onChange={(event) => setBulk(event.target.value)}
                />
              </label>
              <button className={s.primary} onClick={bulkAdd}>
                Add spaces
              </button>
            </div>
          )}
          {spaces.map((space, i) => (
            <div key={space.id} className={e.section}>
              <div className={s.panelHead}>
                <h3>Space {i + 1}</h3>
                <button
                  className={s.danger}
                  aria-label={'Remove space ' + (i + 1)}
                  onClick={() => setSpaces(spaces.filter((item) => item.id !== space.id))}
                >
                  <Trash2 size={15} />
                  {copyText('common.remove')}
                </button>
              </div>
              <div className={e.fields}>
                <label>
                  {copyText('common.type')}
                  <select
                    value={space.spaceType}
                    onChange={(event) => updateSpace(space.id, { spaceType: event.target.value })}
                  >
                    {def.spaceTypes.map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Space name
                  <Input
                    value={space.name}
                    maxLength={80}
                    onChange={(event) => updateSpace(space.id, { name: event.target.value })}
                  />
                </label>
                <label>
                  Identifier
                  <Input
                    maxLength={80}
                    placeholder={configuredSpaces[i].identifier}
                    value={space.identifier}
                    onChange={(event) => updateSpace(space.id, { identifier: event.target.value })}
                  />
                </label>
                <label>
                  {copyText('operations.capacity')}
                  <Input
                    type="number"
                    min={0}
                    value={space.capacity}
                    onChange={(event) => updateSpace(space.id, { capacity: event.target.value })}
                  />
                </label>
                <label className={e.full}>
                  {copyText('discovery.features')}
                  <Input
                    placeholder="Separate features with commas"
                    value={space.amenities}
                    onChange={(event) => updateSpace(space.id, { amenities: event.target.value })}
                  />
                </label>
              </div>
            </div>
          ))}
        </section>
      )}
      {step === 5 && (
        <section>
          <h2>Review your property</h2>
          <p>Registration keeps the property private. You can list individual spaces later.</p>
          <Facts
            items={[
              ['Property', form.name],
              ['Category', def.label + ' · ' + form.subtype],
              ['Address', [form.address, form.city, form.state, form.country].join(', ')],
              ['Ownership reference', form.reference || '—'],
              ['Facilities', facilities.join(', ') || 'None selected'],
              ['Inventory', count(spaces.length, 'space')],
            ]}
          />
          {configuredSpaces.map((space) => (
            <div key={space.id} className={s.row}>
              <strong>{space.identifier}</strong>
              {space.spaceType}
            </div>
          ))}
        </section>
      )}
      {error && (
        <p role="alert" className={e.error}>
          {error}
          {planLimit && <a className="ml-2 underline" href="/subscription" target="_blank" rel="noopener noreferrer">Review plans</a>}
        </p>
      )}
    </Editor>
  );
}
