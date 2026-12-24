import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

const DEV_FALLBACK_SECRET = 'campus360-dev-only-change-jwt-secret-in-env-2026';

export function getJwtSecret(): string {
  if (env.JWT_SECRET && env.JWT_SECRET.trim().length >= 16) {
    return env.JWT_SECRET.trim();
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set to a strong secret (>=16 chars) in production.');
  }
  return DEV_FALLBACK_SECRET;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export interface SessionJwtPayload {
  sub: string; // userId
  role: string;
  email: string;
  iat?: number;
  exp?: number;
}

export const SESSION_COOKIE_NAME = 'campus360_session';
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

export function signSessionToken(payload: Omit<SessionJwtPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '8h' });
}

export function verifySessionToken(token: string): SessionJwtPayload {
  return jwt.verify(token, getJwtSecret()) as SessionJwtPayload;
}

// Symmetric encryption (AES-256-GCM) so students can reload active QR codes
// while raw tokens are never stored in plaintext in the database.
function getQrCipherKey(): Buffer {
  return crypto.createHash('sha256').update(`${getJwtSecret()}:qr-cipher-v1`).digest();
}

export function encryptQrToken(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getQrCipherKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

export function decryptQrToken(payload?: string | null): string | null {
  if (!payload) return null;
  try {
    const [ivB64, tagB64, dataB64] = payload.split('.');
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getQrCipherKey(),
      Buffer.from(ivB64, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]);
    return dec.toString('utf8');
  } catch {
    return null;
  }
}
