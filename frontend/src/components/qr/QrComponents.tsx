import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, RefreshCw, ShieldAlert, Clock } from 'lucide-react';
import { Button } from '@/components/ui/Primitives';

/**
 * Displays a QR code image with a live countdown tied to server expiry timestamp.
 */
export function QrCountdownCard({
  qrDataUrl,
  expiresAt,
  title,
  subtitle,
  onRefresh,
  refreshing,
  meta,
}: {
  qrDataUrl: string;
  expiresAt: string;
  title: string;
  subtitle?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  meta?: React.ReactNode;
}) {
  const [secondsLeft, setSecondsLeft] = useState<number>(() =>
    Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000))
  );

  useEffect(() => {
    const tick = () => {
      const rem = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  const expired = secondsLeft <= 0;
  const pct = Math.min(100, (secondsLeft / 60) * 100);

  return (
    <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-card">
      <h4 className="text-base font-bold text-slate-900">{title}</h4>
      {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}

      <div className="relative mt-4 rounded-2xl border-2 border-dashed border-navy-200 bg-slate-50 p-3">
        <img
          src={qrDataUrl}
          alt={title}
          className={`h-56 w-56 rounded-lg object-contain transition-opacity ${expired ? 'opacity-20 grayscale' : 'opacity-100'}`}
        />
        {expired && (
          <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-white/75 px-4">
            <ShieldAlert className="h-8 w-8 text-rose-600" />
            <p className="mt-1 text-sm font-bold text-rose-700">QR Code Expired</p>
            <p className="text-xs text-slate-600">60-second validity window ended</p>
          </div>
        )}
      </div>

      <div className="mt-4 w-full max-w-[260px]">
        <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
          <span className="inline-flex items-center gap-1 text-slate-600">
            <Clock className="h-3.5 w-3.5" /> Server Validity
          </span>
          <span className={expired ? 'text-rose-600' : secondsLeft <= 15 ? 'text-amber-600' : 'text-emerald-700'}>
            {expired ? 'Expired' : `${secondsLeft}s remaining`}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full transition-all duration-300 ${
              expired ? 'bg-rose-500' : secondsLeft <= 15 ? 'bg-amber-500' : 'bg-emerald-600'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {meta && <div className="mt-3 w-full text-xs text-slate-600">{meta}</div>}

      {onRefresh && (
        <Button onClick={onRefresh} disabled={refreshing} className="mt-4 w-full max-w-[260px]">
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          {expired ? 'Generate Fresh QR (60s)' : 'Regenerate QR Code'}
        </Button>
      )}
    </div>
  );
}

/**
 * STRICT CAMERA-ONLY QR SCANNER
 * Uses html5-qrcode live camera stream ONLY. Intentionally provides NO gallery upload
 * or file picker button per Campus360 MVP requirements.
 */
export function QrCameraScanner({
  onScan,
  active,
  onToggle,
}: {
  onScan: (decodedText: string) => void;
  active: boolean;
  onToggle: (next: boolean) => void;
}) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    const elementId = 'campus360-qr-reader';
    let cancelled = false;

    const stopScanner = async () => {
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            await scannerRef.current.stop();
          }
          scannerRef.current.clear();
        } catch {
          // ignore cleanup errors
        }
        scannerRef.current = null;
      }
    };

    if (active) {
      setCameraError(null);
      lastScannedRef.current = '';
      const qr = new Html5Qrcode(elementId);
      scannerRef.current = qr;
      qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          if (cancelled) return;
          if (lastScannedRef.current === decodedText) return;
          lastScannedRef.current = decodedText;
          onScan(decodedText);
          stopScanner().then(() => onToggle(false));
        },
        () => {
          // ignore frame scan misses
        }
      ).catch((err) => {
        if (!cancelled) {
          setCameraError(
            err?.message ||
              'Camera access was denied or no camera device was detected. Please allow camera permission in your browser.'
          );
          onToggle(false);
        }
      });
    } else {
      stopScanner();
    }

    return () => {
      cancelled = true;
      stopScanner();
    };
  }, [active, onScan, onToggle]);

  return (
    <div className="space-y-3">
      <div className="relative flex min-h-[280px] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-slate-200 bg-slate-900 text-white">
        <div id="campus360-qr-reader" className={active ? 'h-[300px] w-full' : 'hidden'} />
        {!active && (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <div className="rounded-full bg-white/10 p-4">
              <Camera className="h-8 w-8 text-sky-300" />
            </div>
            <p className="mt-4 text-sm font-semibold">Camera-Only Live QR Scanner</p>
            <p className="mt-1 max-w-xs text-xs text-slate-300">
              Gallery image uploads are intentionally disabled to prevent selecting saved QR screenshots.
            </p>
          </div>
        )}
      </div>

      {cameraError && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <strong>Camera unavailable:</strong> {cameraError}
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant={active ? 'danger' : 'primary'}
          onClick={() => onToggle(!active)}
          className="w-full"
        >
          {active ? (
            <>
              <CameraOff className="h-4 w-4" /> Stop Camera
            </>
          ) : (
            <>
              <Camera className="h-4 w-4" /> Start In-App Camera
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
