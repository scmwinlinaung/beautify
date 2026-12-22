import { useEffect, useRef, useState } from 'react';
import { useStore } from '../../state/store';
import { hapticTap } from '../../lib/haptics';
import { Icon } from '../common/Icon';

type Facing = 'user' | 'environment';

/**
 * Full-screen camera capture overlay (getUserMedia). The preview mirrors the
 * front camera like native camera apps, and the capture matches what the user
 * sees. Tracks are stopped on close, flip, and unmount.
 */
export function CameraSheet({ onClose }: { onClose(): void }) {
  const importBitmap = useStore((s) => s.importBitmap);
  const showToast = useStore((s) => s.showToast);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<Facing>('user');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1920 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        if (!cancelled) setError('Camera unavailable — check permission and try again.');
      }
    };
    void start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facing]);

  const capture = () => {
    const video = videoRef.current;
    if (!video || busy || !video.videoWidth) return;
    setBusy(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d')!;
      // Front camera: mirror so the saved photo matches the preview.
      if (facing === 'user') {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0);
      void createImageBitmap(canvas).then((bmp) => {
        importBitmap(bmp);
      });
    } catch {
      showToast('Capture failed — try again.', 'error');
      setBusy(false);
    }
  };

  return (
    <div className="camera-sheet" role="dialog" aria-modal="true" aria-label="Camera">
      {error ? (
        <div className="camera-sheet__error">
          <p>{error}</p>
          <button className="primary-btn" onClick={onClose}>
            Back
          </button>
        </div>
      ) : (
        <>
          <video
            ref={videoRef}
            className={`camera-sheet__video${facing === 'user' ? ' camera-sheet__video--front' : ''}`}
            playsInline
            muted
            autoPlay
          />
          <div className="camera-sheet__bar">
            <button className="icon-btn" aria-label="Close camera" onClick={onClose}>
              <Icon name="close" />
            </button>
            <button
              className="camera-sheet__shutter"
              aria-label="Take photo"
              disabled={busy}
              onClick={() => {
                hapticTap();
                capture();
              }}
            />
            <button
              className="icon-btn"
              aria-label="Flip camera"
              onClick={() => setFacing((f) => (f === 'user' ? 'environment' : 'user'))}
            >
              <Icon name="flip-camera" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
