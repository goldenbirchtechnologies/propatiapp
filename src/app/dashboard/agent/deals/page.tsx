import AgentPipelinePage from '../pipeline/page';

export default async function AgentDealsPage() {
  return AgentPipelinePage({
    searchParams: Promise.resolve({ view: 'ledger', mode: 'all-deals' }),
  });
}
