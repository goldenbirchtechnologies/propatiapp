import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from './render-localized';
import { DossierShell } from '@/components/onboarding/dossier/Shell';
import { ROLE_META, ROLE_ORDER } from '@/components/onboarding/dossier/role-meta';
import { useStaticLabel } from '@/i18n/labels';
import { getPublicListingActions } from '@/lib/listing-actions';
import { COMPARISON_ROWS, SECTION_NAMES } from '@/lib/comparison';
import { loadCatalog } from '@/i18n/catalog';

vi.mock('@/i18n/actions', () => ({saveLanguage: vi.fn()}));

function ListingActions({type}: {type: string}) {
  const label = useStaticLabel();
  const {primary,secondary} = getPublicListingActions(type);
  return <>{[primary,...secondary].map(item =>
    <button key={item.action} value={item.action}>{label(item.label)}</button>)}</>;
}

describe.each(['en','yo','ha','ig'] as const)('Workflow copy in %s', locale => {
  it.each(ROLE_ORDER)('preserves the %s dossier steps and localizes the headings', async role => {
    const meta = ROLE_META[role];
    const steps = Object.keys(meta.stepLabels).map((id,i)=>({id,title:meta.stepLabels[id],done:i===0}));
    const markup = renderToStaticMarkup(
      <DossierShell role={role} steps={steps} activeIndex={1} maxReachableIndex={1}
        onSelectStep={()=>{}} onExit={()=>{}} rail={null} saveState="error">
        <span>Unit A-71</span>
      </DossierShell>, locale);
    const catalog = await loadCatalog(locale);
    expect(markup).toContain('Unit A-71');
    expect(markup).toContain(catalog.setupSteps.saveFailed);
    expect(markup).toContain(catalog.setupSteps.onboardingSteps);
    if (locale !== 'en') {
      expect(markup).not.toContain(meta.title.replaceAll('&','&amp;'));
      for (const title of Object.values(meta.stepLabels)) {
        expect(markup).not.toContain('>'+title.replaceAll('&','&amp;')+'<');
      }
    }
  });
  it('localizes every comparison field without changing section identifiers', () => {
    function Fields() {
      const label = useStaticLabel();
      const fields = [...SECTION_NAMES, ...COMPARISON_ROWS.flatMap(row=>[row.label,...(row.note ? [row.note] : [])])];
      for (const value of fields) {
        expect(label(value),value).toBeTruthy();
        expect(label(value)===value,value).toBe(locale==='en');
      }
      return <>{SECTION_NAMES.map(name=><option key={name} value={name}>{label(name)}</option>)}</>;
    }
    const markup = renderToStaticMarkup(<Fields/>, locale);
    for (const name of SECTION_NAMES) expect(markup).toContain('value="'+name.replaceAll('&','&amp;')+'"');
  });
  it.each(['rent','sale','short_let'])('keeps %s action identifiers while translating buttons', type => {
    const markup = renderToStaticMarkup(<ListingActions type={type}/>, locale);
    const {primary,secondary}=getPublicListingActions(type);
    for (const item of [primary,...secondary]) {
      expect(markup).toContain('value="'+item.action+'"');
      expect(markup.includes(item.label)).toBe(locale==='en');
    }
  });
});
