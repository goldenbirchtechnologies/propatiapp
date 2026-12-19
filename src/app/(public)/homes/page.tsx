import { DiscoveryPortal, discoveryMetadata } from '../_components/discovery-portal';

export const generateMetadata = () => discoveryMetadata('homes');

export default function HomesPage() {
  return <DiscoveryPortal id="homes" />;
}
