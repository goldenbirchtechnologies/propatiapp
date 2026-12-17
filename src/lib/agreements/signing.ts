export type Placement = { page: number; x: number; y: number; width: number; height: number };
export type SigningField = Placement & { extra?: Placement };
export type SignMethod = 'type' | 'draw' | 'upload';
export type SigningState = {
  title: string;
  source: string;
  hash: string;
  status: string;
  sequential: boolean;
  signers: {
    name: string;
    role: string;
    email?: string;
    signedAt?: string;
    mine: boolean;
    invited: boolean;
  }[];
  fields: SigningField[];
  actions: string[];
  canSign: boolean;
  verificationRequired: boolean;
  complete: boolean;
  canConfigure: boolean;
};
export const consentVersion = '2026-1';
export const consentText =
  'I expressly consent to use an electronic signature for this agreement, confirm that I have reviewed and understood the complete document, and agree that my electronic signature and the associated verification and audit record are intended to authenticate my execution of this agreement and its counterparts.';
export const normalizeName = (s: string) =>
  s.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
export class SigningError extends Error {
  constructor(
    message: string,
    readonly status = 400
  ) {
    super(message);
  }
}
