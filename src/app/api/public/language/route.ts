import { readPreferences } from '@/i18n/preference';

export async function GET() {
  return Response.json({language: (await readPreferences()).locale}, {headers: {'Cache-Control': 'private, no-store'}});
}
