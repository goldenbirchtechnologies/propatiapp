import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getOrgPropertyAccess } from '@/lib/org-property-access';
import { requirePlan } from '@/lib/entitlements';
import { readSheet } from 'read-excel-file/universal';
import { parse } from 'csv-parse/sync';

// Reject oversized workbook archives before the spreadsheet parser inflates them.
function validateWorkbookArchive(bytes: ArrayBuffer) {
  const view = new DataView(bytes); const length = view.byteLength;
  let end = -1;
  for (let pos = length - 22; pos >= Math.max(0, length - 65557); pos--) {
    if (view.getUint32(pos, true) === 0x06054b50 && pos + 22 + view.getUint16(pos + 20, true) === length) { end = pos; break; }
  }
  if (end < 0) throw new Error('Invalid workbook archive');
  const entries = view.getUint16(end + 10, true); const size = view.getUint32(end + 12, true); const offset = view.getUint32(end + 16, true);
  if (!entries || entries > 300 || offset + size > end) throw new Error('Workbook archive exceeds limits');
  let total = 0; let cursor = offset;
  for (let i = 0; i < entries; i++) {
    if (cursor + 46 > end || view.getUint32(cursor, true) !== 0x02014b50) throw new Error('Invalid workbook directory');
    const expanded = view.getUint32(cursor + 24, true); const name = view.getUint16(cursor + 28, true); const extra = view.getUint16(cursor + 30, true); const comment = view.getUint16(cursor + 32, true);
    total += expanded; cursor += 46 + name + extra + comment;
    if (expanded === 0xffffffff || total > 20 * 1024 * 1024 || cursor > end) throw new Error('Workbook archive exceeds limits');
  }
  if (cursor !== offset + size) throw new Error('Invalid workbook directory');
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await withAuth(request, ['estate_manager', 'admin']);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;
  const access = await getOrgPropertyAccess(auth.user, id, 'manage');
  if (!access.allowed) return NextResponse.json({ error: access.error }, { status: access.status });
  if (auth.user.role !== 'admin' && access.org?.ownerId) {
    const denied = await requirePlan(access.org.ownerId, 'ESTATE_STARTER');
    if (denied) return denied;
  }
  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || !/\.(csv|xlsx)$/i.test(file.name) || file.size > 2 * 1024 * 1024) return NextResponse.json({ error: 'Choose a CSV or XLSX file smaller than 2 MB.' }, { status: 400 });
    const bytes = await file.arrayBuffer();
    if (/\.xlsx$/i.test(file.name)) validateWorkbookArchive(bytes);
    const raw = /\.xlsx$/i.test(file.name)
      ? await readSheet(bytes)
      : parse(Buffer.from(bytes), { bom: true, skip_empty_lines: false, relax_column_count: true, to_line: 502 });
    if (!Array.isArray(raw) || raw.length < 2 || raw.length > 501) return NextResponse.json({ error: 'The first sheet must have headers and 1 to 500 rows.' }, { status: 400 });
    const width = Math.max(...raw.map((row: unknown[]) => row.length));
    if (width > 50) return NextResponse.json({ error: 'A file may contain at most 50 columns.' }, { status: 400 });
    const matrix: string[][] = raw.map((row: unknown[]) => Array.from({ length: width }, (_, i) => String(row[i] ?? '').trim()));
    if (matrix[0].some((cell) => !cell) || new Set(matrix[0].map((cell) => cell.toLowerCase())).size !== matrix[0].length) return NextResponse.json({ error: 'Each column needs a unique, non-empty header.' }, { status: 400 });
    return NextResponse.json({ headers: matrix[0], rows: matrix.slice(1) });
  } catch (error) {
    console.error('Import file parse error:', error);
    return NextResponse.json({ error: 'The file could not be read. Check its format and try again.' }, { status: 400 });
  }
}
