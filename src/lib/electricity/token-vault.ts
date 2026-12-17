import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';

function getKey() {
  const configured = process.env.ELECTRICITY_TOKEN_ENCRYPTION_KEY;
  if (!configured) throw new Error('ELECTRICITY_TOKEN_ENCRYPTION_KEY is not configured');

  const key = /^[a-f0-9]{64}$/i.test(configured)
    ? Buffer.from(configured, 'hex')
    : Buffer.from(configured, 'base64');
  if (key.length !== 32) throw new Error('ELECTRICITY_TOKEN_ENCRYPTION_KEY must decode to 32 bytes');
  return key;
}

export function isElectricityTokenVaultConfigured() {
  try {
    getKey();
    return true;
  } catch {
    return false;
  }
}

/** Store only authenticated ciphertext. The raw token must never be logged. */
export function encryptElectricityToken(token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64url')).join('.');
}

export function decryptElectricityToken(value: string) {
  const [ivPart, tagPart, ciphertextPart] = value.split('.');
  if (!ivPart || !tagPart || !ciphertextPart) throw new Error('Stored electricity token is invalid');
  const decipher = createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivPart, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextPart, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
