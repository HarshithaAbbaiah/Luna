import type { PinSettings } from './types';

/**
 * App PIN lock. The PIN is never stored – only a salted PBKDF2-SHA256 hash.
 * Note: this is an access lock for the app UI, not encryption of the database.
 */
const ITERATIONS = 150_000;

function toB64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromB64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

async function derive(pin: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return toB64(new Uint8Array(bits));
}

export async function createPin(pin: string): Promise<PinSettings> {
  if (!isValidPinFormat(pin)) throw new Error('PIN must be 4–6 digits.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { hash: await derive(pin, salt, ITERATIONS), salt: toB64(salt), iterations: ITERATIONS, length: pin.length };
}

/** Constant-time string comparison. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPin(pin: string, stored: PinSettings): Promise<boolean> {
  if (!isValidPinFormat(pin)) return false;
  const hash = await derive(pin, fromB64(stored.salt), stored.iterations);
  return safeEqual(hash, stored.hash);
}

/** Lockout after repeated failures: 5 free attempts, then an increasing delay. */
export function lockoutSeconds(failedAttempts: number): number {
  if (failedAttempts < 5) return 0;
  return Math.min(300, 30 * 2 ** (failedAttempts - 5));
}
