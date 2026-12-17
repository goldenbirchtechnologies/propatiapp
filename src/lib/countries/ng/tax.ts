import type { TaxEngine } from '../../interfaces';
import { calculateStampDuty, verifyStampDutyPayment, type StampDutyInitiateParams, type StampDutyInitiateResult, type StampDutyVerifyResult } from '../../stamp-duty';

export const taxEngine: TaxEngine = {
  calculateDuty(amount, _propertyType, _transactionType) {
    const annualRent = typeof amount === 'number' ? amount : amount.toNumber();
    return calculateStampDuty(annualRent);
  },
  getTaxRate(_type) {
    return 0.0078;
  },
  minimumDuty: 500,
  currency: 'NGN',
  initiateTaxPayment(_params: StampDutyInitiateParams) {
    throw new Error(
      'Nigeria stamp-duty assessments must be created in NRS Rev360. Remita is only a payment rail after an official assessment exists.',
    );
  },
  verifyTaxPayment(rrr: string) {
    return verifyStampDutyPayment(rrr);
  },
};

export type { StampDutyInitiateParams, StampDutyInitiateResult, StampDutyVerifyResult };
