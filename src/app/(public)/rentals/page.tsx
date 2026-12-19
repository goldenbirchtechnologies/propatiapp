import { DiscoveryPortal, discoveryMetadata } from '../_components/discovery-portal';

export const generateMetadata = () => discoveryMetadata('rentals');

export default function RentalsPage() {
  return <DiscoveryPortal id="rentals" />;
}
