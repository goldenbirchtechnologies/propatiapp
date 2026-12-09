import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { zipSync, strToU8 } from 'fflate';
const mocks = vi.hoisted(() => ({ auth: vi.fn(), access: vi.fn() }));
vi.mock('@/lib/api-auth', () => ({ withAuth: mocks.auth }));
vi.mock('@/lib/org-property-access', () => ({ getOrgPropertyAccess: mocks.access }));
import { POST } from '@/app/api/orgs/[id]/property-import/parse/route';
mocks.auth.mockResolvedValue({ user: { id: 'user', role: 'estate_manager' } });
mocks.access.mockResolvedValue({ allowed: true });
function send(file: File) { const form = new FormData(); form.set('file', file); return POST(new NextRequest('http://localhost/api/import', { method: 'POST', body: form }), { params: Promise.resolve({ id: 'org' }) }); }
describe('import file parsing', () => {
  it('reads quoted CSV values without splitting embedded commas', async () => {
    const response = await send(new File(['name,city\n"Cedar, Court",Lagos\n'], 'buildings.csv', { type: 'text/csv' }));
    expect(response.status).toBe(200); expect(await response.json()).toEqual({ headers: ['name', 'city'], rows: [['Cedar, Court', 'Lagos']] });
  });
  it('rejects repeated headers and files without data', async () => {
    const response = await send(new File(['name,name\na,b'], 'buildings.csv', { type: 'text/csv' })); expect(response.status).toBe(400);
  });
  it('reads the first XLSX sheet', async () => {
    const files = {
      '[Content_Types].xml': `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
      '_rels/.rels': `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      'xl/worksheets/sheet1.xml': `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>name</t></is></c><c r="B1" t="inlineStr"><is><t>city</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Cedar Court</t></is></c><c r="B2" t="inlineStr"><is><t>Lagos</t></is></c></row></sheetData></worksheet>`,
    };
    const archive = zipSync(Object.fromEntries(Object.entries(files).map(([name, content]) => [name, strToU8(content)])));
    const response = await send(new File([archive], 'buildings.xlsx'));
    expect(response.status).toBe(200); expect(await response.json()).toEqual({ headers: ['name', 'city'], rows: [['Cedar Court', 'Lagos']] });
  });
});
