/**
 * Browser Web Crypto PBKDF2 + AES-GCM helper for portable JSON backup snapshots.
 * Keeps localStorage state cleanly decoupled from encrypted portable export files.
 */

export const ENCRYPTED_BACKUP_MAGIC = 'atrium_encrypted_backup_v1';

export interface EncryptedBackupEnvelope {
  format: typeof ENCRYPTED_BACKUP_MAGIC;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  createdAt: string;
}

export class BackupCryptoError extends Error {
  code: 'WEB_CRYPTO_UNAVAILABLE' | 'INVALID_PASSPHRASE' | 'INVALID_ENVELOPE';
  constructor(
    code: 'WEB_CRYPTO_UNAVAILABLE' | 'INVALID_PASSPHRASE' | 'INVALID_ENVELOPE',
    message: string
  ) {
    super(message);
    this.code = code;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis?.crypto?.subtle;
  if (!subtle) {
    throw new BackupCryptoError(
      'WEB_CRYPTO_UNAVAILABLE',
      'Web Crypto API is unavailable in this browser context.'
    );
  }
  return subtle;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedBackupEnvelope(rawText: string): boolean {
  if (!rawText || !rawText.trim().startsWith('{')) return false;
  try {
    const parsed = JSON.parse(rawText) as Partial<EncryptedBackupEnvelope>;
    return (
      parsed?.format === ENCRYPTED_BACKUP_MAGIC &&
      parsed?.cipher === 'AES-256-GCM' &&
      typeof parsed?.saltB64 === 'string' &&
      typeof parsed?.ivB64 === 'string' &&
      typeof parsed?.ciphertextB64 === 'string'
    );
  } catch {
    return false;
  }
}

export async function encryptBackupJson(
  plainJson: string,
  passphrase: string
): Promise<string> {
  const cleanPass = passphrase.trim();
  if (cleanPass.length < 6) {
    throw new BackupCryptoError(
      'INVALID_PASSPHRASE',
      'Backup encryption passphrase must be at least 6 characters.'
    );
  }
  const subtle = getSubtleCrypto();
  const iterations = 120_000;
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(cleanPass, salt, iterations);
  const cipherBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    new TextEncoder().encode(plainJson)
  );
  const envelope: EncryptedBackupEnvelope = {
    format: ENCRYPTED_BACKUP_MAGIC,
    kdf: 'PBKDF2-SHA256',
    iterations,
    cipher: 'AES-256-GCM',
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(cipherBuffer)),
    createdAt: new Date().toISOString(),
  };
  return JSON.stringify(envelope, null, 2);
}

export async function decryptBackupJson(
  envelopeJson: string,
  passphrase: string
): Promise<string> {
  let parsed: EncryptedBackupEnvelope;
  try {
    parsed = JSON.parse(envelopeJson) as EncryptedBackupEnvelope;
  } catch {
    throw new BackupCryptoError('INVALID_ENVELOPE', 'Malformed backup envelope.');
  }
  if (
    parsed?.format !== ENCRYPTED_BACKUP_MAGIC ||
    typeof parsed.saltB64 !== 'string' ||
    typeof parsed.ivB64 !== 'string' ||
    typeof parsed.ciphertextB64 !== 'string'
  ) {
    throw new BackupCryptoError('INVALID_ENVELOPE', 'Unrecognized encrypted backup format.');
  }
  const cleanPass = passphrase.trim();
  if (!cleanPass) {
    throw new BackupCryptoError('INVALID_PASSPHRASE', 'Passphrase is required.');
  }
  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(parsed.saltB64);
  const iv = base64ToBytes(parsed.ivB64);
  const ciphertext = base64ToBytes(parsed.ciphertextB64);
  const key = await deriveAesKey(cleanPass, salt, parsed.iterations || 120_000);
  try {
    const plainBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      ciphertext as unknown as BufferSource
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new BackupCryptoError(
      'INVALID_PASSPHRASE',
      'Incorrect passphrase or corrupted encrypted backup.'
    );
  }
}
