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
  validitySeconds,
  title,
  subtitle,
  onRefresh,
  refreshing,
  meta,
}: {
  qrDataUrl: string;
  expiresAt: string;
  validitySeconds?: number;
  title: string;
  subtitle?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  meta?: React.ReactNode;
}) {
  const effectiveValidity = validitySeconds && validitySeconds > 0 ? validitySeconds : 60;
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
  const pct = Math.min(100, (secondsLeft / effectiveValidity) * 100);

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
            <p className="text-xs text-slate-600">{effectiveValidity}-second validity window ended</p>
          </div>
        )}
      </div>

      <div className="mt-4 w-full max-w-[260px]">
        <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
          <span className="inline-flex items-center gap-1 text-slate-600">
            <Clock className="h-3.5 w-3.5" /> Server Validity ({effectiveValidity}s)
          </span>
          <span className={expired ? 'text-rose-600' : secondsLeft <= Math.min(15, effectiveValidity * 0.25) ? 'text-amber-600' : 'text-emerald-700'}>
            {expired ? 'Expired' : `${secondsLeft}s remaining`}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full transition-all duration-300 ${
              expired ? 'bg-rose-500' : secondsLeft <= Math.min(15, effectiveValidity * 0.25) ? 'bg-amber-500' : 'bg-emerald-600'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {meta && <div className="mt-3 w-full text-xs text-slate-600">{meta}</div>}

      {onRefresh && (
        <Button onClick={onRefresh} disabled={refreshing} className="mt-4 w-full max-w-[260px]">
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          {expired ? `Generate Fresh QR (${effectiveValidity}s)` : 'Regenerate QR Code'}
        </Button>
      )}
    </div>
  );
}

/**
 * Fully releases any MediaStreamTrack attached to videos inside the scanner container
 * so the physical camera indicator light switches off immediately.
 */
function releaseAllVideoTracks(containerId: string) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const videos = container.querySelectorAll('video');
  videos.forEach((video) => {
    const stream = video.srcObject as MediaStream | null;
    if (stream && typeof stream.getTracks === 'function') {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
    }
    video.srcObject = null;
  });
}

/**
 * STRICT CAMERA-ONLY QR SCANNER WITH HARDENED LIFECYCLE
 * - Activates ONLY when `active` is explicitly set true by user button click.
 * - Immediately stops scanner + releases all MediaStreamTracks on:
 *   1) successful decode
 *   2) user clicking Cancel / Stop Camera
 *   3) component unmount / route navigation
 * - Never auto-restarts after a scan or error.
 */
export function QrCameraScanner({
  onScan,
  active,
  onToggle,
  startLabel = 'Start Scanning',
}: {
  onScan: (decodedText: string) => void;
  active: boolean;
  onToggle: (next: boolean) => void;
  startLabel?: string;
}) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const runIdRef = useRef<number>(0);
  const onScanRef = useRef(onScan);
  const onToggleRef = useRef(onToggle);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const elementId = 'campus360-qr-reader';

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);
  useEffect(() => {
    onToggleRef.current = onToggle;
  }, [onToggle]);

  useEffect(() => {
    const currentRun = ++runIdRef.current;
    let handledScan = false;

    const hardStop = async () => {
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        try {
          if (instance.isScanning) {
            await instance.stop();
          }
        } catch {
          // ignore stop error
        }
        try {
          instance.clear();
        } catch {
          // ignore clear error
        }
      }
      releaseAllVideoTracks(elementId);
    };

    if (active) {
      setCameraError(null);
      const qr = new Html5Qrcode(elementId);
      scannerRef.current = qr;

      qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          if (handledScan || runIdRef.current !== currentRun) return;
          handledScan = true;
          // Stop camera immediately and release hardware tracks BEFORE delivering scan result
          void hardStop().finally(() => {
            onToggleRef.current(false);
            onScanRef.current(decodedText);
          });
        },
        () => {
          // ignore frame scan misses
        }
      ).then(() => {
        if (runIdRef.current !== currentRun || handledScan) {
          void hardStop();
        }
      }).catch((err) => {
        if (runIdRef.current !== currentRun) {
          void hardStop();
          return;
        }
        void hardStop();
        const rawMsg = String(err?.message || '');
        const friendly = rawMsg.toLowerCase().includes('permission') || rawMsg.toLowerCase().includes('notallowed')
          ? 'Camera permission was denied. Please enable camera access in your browser site settings and click Start Scanning again.'
          : rawMsg || 'Camera device unavailable or permission denied. Check your browser settings and try again.';
        setCameraError(friendly);
        onToggleRef.current(false);
      });
    } else {
      void hardStop();
    }

    return () => {
      runIdRef.current += 1;
      void hardStop();
    };
  }, [active]);

  return (
    <div className="space-y-3">
      <div className="relative flex min-h-[280px] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-slate-200 bg-slate-900 text-white">
        <div id={elementId} className={active ? 'h-[300px] w-full' : 'hidden'} />
        {!active && (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <div className="rounded-full bg-white/10 p-4">
              <Camera className="h-8 w-8 text-sky-300" />
            </div>
            <p className="mt-4 text-sm font-semibold">Camera Ready (Standby)</p>
            <p className="mt-1 max-w-xs text-xs text-slate-300">
              Camera activates only when you click <strong>{startLabel}</strong> and shuts off automatically after each scan. Gallery uploads are disabled.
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
              <CameraOff className="h-4 w-4" /> Cancel / Stop Camera
            </>
          ) : (
            <>
              <Camera className="h-4 w-4" /> {startLabel}
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
