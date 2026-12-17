import type { ElectricityCapabilityKind } from '@prisma/client';

export interface VerifiedMeterResult {
  meterNumber: string;
  disco?: string;
  meterType?: 'prepaid' | 'postpaid' | 'unknown';
  tariffCode?: string;
  providerReference?: string;
}

export interface ElectricityVendingResult {
  providerReference: string;
  status: 'pending' | 'successful' | 'failed' | 'unknown';
  token?: string;
  units?: number;
  amount?: number;
}

export interface NormalizedMeterReading {
  value: number;
  unit: string;
  readingType: string;
  readingAt: Date;
  quality: 'live' | 'recently_updated' | 'historical' | 'delayed' | 'estimated';
  providerReference?: string;
}

/** Internal capabilities only. A method exists only when a provider contract confirms it. */
export interface ElectricityProviderAdapter {
  code: string;
  supports: ReadonlySet<ElectricityCapabilityKind>;
  verifyMeter?(meterNumber: string, disco?: string): Promise<VerifiedMeterResult>;
  vend?(input: { meterNumber: string; amount: number; reference: string; productCode?: string; phoneNumber?: string }): Promise<ElectricityVendingResult>;
  getTransaction?(providerReference: string): Promise<ElectricityVendingResult>;
  retrieveToken?(providerReference: string): Promise<string | null>;
  getBalance?(meterNumber: string): Promise<NormalizedMeterReading | null>;
  getReadings?(meterNumber: string, from: Date, to: Date): Promise<NormalizedMeterReading[]>;
}

export class ElectricityProviderUnavailableError extends Error {
  constructor(message = 'Electricity provider integration is not connected') {
    super(message);
    this.name = 'ElectricityProviderUnavailableError';
  }
}
