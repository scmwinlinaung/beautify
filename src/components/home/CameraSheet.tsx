import { useEffect, useRef, useState } from 'react';
import { useStore } from '../../state/store';
import { hapticTap, hapticTick } from '../../lib/haptics';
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
  // Some desktop webcams deliver vertically flipped frames (no EXIF exists for
  // raw getUserMedia). We detect that with the face landmarker and correct the
  // preview and the capture the same way, so the saved photo is upright.
  const orientationRef = useRef<Promise<boolean>>(Promise.resolve(false));
  const [inverted, setInverted] = useState(false);
  const [manualFlip, setManualFlip] = useState(false);
  const [facing, setFacing] = useState<Facing>('user');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const flipped = inverted !== manualFlip;

  useEffect(() => {
    let cancelled = false;
    /** Best-effort: resolve true when the raw feed shows an upside-down face. */
    const checkOrientation = async (): Promise<boolean> => {
      const video = videoRef.current;
      if (!video || !video.videoWidth) return false;
      try {
        const { loadFaceLandmarker } = await import('../../lib/face/faceLandmarker');
        const landmarker = await loadFaceLandmarker();
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.max(32, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(32, Math.round(video.videoHeight * scale));
        const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
        // Eyes (upper/lower lids) vs inner lips in y-down coords: an upright
        // face has eyes above the mouth.
        const invertedFace = (lms: { x: number; y: number }[]) => {
          if (lms.length <= 374) return false;
          const eyeY = (lms[159].y + lms[145].y + lms[386].y + lms[374].y) / 4;
          const mouthY = (lms[13].y + lms[14].y) / 2;
          return eyeY > mouthY;
        };
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const lms = landmarker.detect(canvas).faceLandmarks?.[0];
        if (lms && lms.length > 0) return invertedFace(lms);
        // The detector often misses upside-down faces outright — retry on a
        // flipped copy; a face found only there means the feed is inverted.
        ctx.translate(0, canvas.height);
        ctx.scale(1, -1);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const flippedLms = landmarker.detect(canvas).faceLandmarks?.[0];
        return Boolean(flippedLms && flippedLms.length > 0);
      } catch {
        return false;
      }
    };
    const start = async () => {
      setInverted(false);
      setManualFlip(false);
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
          orientationRef.current = checkOrientation().then((inv) => {
            if (!cancelled) setInverted(inv);
            return inv;
          });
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

  const capture = async () => {
    const video = videoRef.current;
    if (!video || busy || !video.videoWidth) return;
    setBusy(true);
    // Wait briefly for orientation detection (slow first model download must
    // not hang the shutter), then honor the result.
    const invertedNow = await Promise.race([
      orientationRef.current.catch(() => false),
      new Promise<boolean>((r) => setTimeout(() => r(false), 2500)),
    ]);
    const flippedNow = invertedNow !== manualFlip;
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
      if (flippedNow) {
        ctx.translate(0, canvas.height);
        ctx.scale(1, -1);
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
            className={[
              'camera-sheet__video',
              facing === 'user' ? 'camera-sheet__video--front' : '',
              flipped ? 'camera-sheet__video--inverted' : '',
            ]
              .filter(Boolean)
              .join(' ')}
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
              aria-label="Flip vertically"
              aria-pressed={manualFlip}
              onClick={() => {
                hapticTick();
                setManualFlip((f) => !f);
              }}
            >
              <Icon name="flip-vertical" />
            </button>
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
