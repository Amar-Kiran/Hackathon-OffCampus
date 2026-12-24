import crypto from 'crypto';
import QRCode from 'qrcode';

export const QR_VALIDITY_SECONDS = 60;

export function generateRawToken(prefix = 'c360'): string {
  return `${prefix}_${crypto.randomBytes(24).toString('hex')}`;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function getExpiryDate(seconds = QR_VALIDITY_SECONDS): Date {
  return new Date(Date.now() + seconds * 1000);
}

export async function renderQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f2557',
      light: '#ffffff',
    },
  });
}
