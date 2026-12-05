import { redirect } from 'next/navigation';

export default function AgentDealsPage() {
  redirect('/dashboard/agent/pipeline?view=ledger');
}
