import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';

export interface CameraHandle {
  toggleTorch: () => Promise<void>;
}

/** Caméra arrière et lecture des QR codes (jsQR), sur le carré central. */
const CameraFeed = forwardRef<CameraHandle, { onScan: (texte: string) => void }>(function CameraFeed({ onScan }, ref) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const callback = useRef(onScan);
  const torch = useRef(false);
  callback.current = onScan;
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);

  useImperativeHandle(ref, () => ({
    async toggleTorch() {
      const track = stream.current?.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
      if (!track || !caps?.torch) {
        alert('Lampe torche indisponible sur cet appareil.');
        return;
      }
      try {
        await track.applyConstraints({ advanced: [{ torch: !torch.current } as MediaTrackConstraintSet] });
        torch.current = !torch.current;
      } catch {
        alert('Impossible d’activer la lampe torche.');
      }
    },
  }), []);

  useEffect(() => {
    let active = true;
    let frame = 0;
    let last = 0;
    let detected = false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    setError('');
    torch.current = false;
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Ouvre l’application en HTTPS pour utiliser la caméra.');
        const { default: jsQR } = await import('jsqr');
        if (!active) return;
        const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (!active) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = media;
        video.current!.srcObject = media;
        await video.current!.play();
        const scan = (now: number) => {
          if (!active || detected) return;
          const v = video.current;
          if (v && v.readyState >= 2 && now - last > 120) {
            last = now;
            const side = Math.min(v.videoWidth, v.videoHeight);
            if (side) {
              canvas.width = canvas.height = Math.min(side, 640);
              ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
              const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const qr = jsQR(data.data, data.width, data.height);
              if (qr?.data) {
                detected = true;
                callback.current(qr.data);
                return;
              }
            }
          }
          frame = requestAnimationFrame(scan);
        };
        frame = requestAnimationFrame(scan);
      } catch (e) {
        const err = e as Error;
        if (active) setError(err.name === 'NotAllowedError' ? 'Autorise la caméra dans ton navigateur.' : err.message);
      }
    }
    start();
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, [attempt]);

  return (
    <div style={{ position: 'absolute', inset: 0, borderRadius: 36, overflow: 'hidden', background: '#0d1a3d' }}>
      <video ref={video} autoPlay muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      {error && (
        <div style={{ position: 'absolute', inset: 12, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', color: 'white', textAlign: 'center', fontSize: 13, gap: 10, zIndex: 2 }}>
          {error}
          <button type="button" onClick={() => retry((x) => x + 1)}>Réessayer</button>
        </div>
      )}
    </div>
  );
});

export default CameraFeed;
