import type { ElectricityProviderAdapter } from './types';
import { remitaElectricityProvider } from './remita';

/**
 * No external provider adapter is registered until its API contract, credentials,
 * supported meter models, DisCos, and response fields have been verified.
 */
const adapters = new Map<string, ElectricityProviderAdapter>();

registerElectricityProviderAdapter(remitaElectricityProvider);

export function registerElectricityProviderAdapter(adapter: ElectricityProviderAdapter) {
  adapters.set(adapter.code.toLowerCase(), adapter);
}

export function getElectricityProviderAdapter(code: string) {
  return adapters.get(code.toLowerCase()) ?? null;
}

export function getRegisteredElectricityProviders() {
  return [...adapters.values()];
}
