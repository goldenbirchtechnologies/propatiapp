import { SigningRoom } from '@/components/agreements/SigningRoom';

export default async function SignAgreementPage({
  params,
}: {
  params: Promise<{ role: string; id: string }>;
}) {
  const { role, id } = await params;
  return <SigningRoom id={id} back={'/dashboard/' + role + '/agreements'} />;
}
