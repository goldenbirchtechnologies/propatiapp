import { billingSweep } from '@/lib/billing';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  if (
    !process.env.CRON_SECRET ||
    req.headers.get('authorization') !== 'Bearer ' + process.env.CRON_SECRET
  )
    return new Response(null, { status: 401 });
  const result = await billingSweep();
  return Response.json(result, { status: result.errors ? 503 : 200 });
}
