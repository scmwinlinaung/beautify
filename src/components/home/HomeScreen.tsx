import { useRef } from 'react';
import { useStore } from '../../state/store';
import './home.css';

export function HomeScreen() {
  const importFile = useStore((s) => s.importFile);
  const status = useStore((s) => s.status);
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = (files: FileList | null) => {
    const f = files?.[0];
    if (f) void importFile(f);
  };

  return (
    <div
      className="screen home"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        pick(e.dataTransfer.files);
      }}
    >
      <div className="home__glow home__glow--a" aria-hidden />
      <div className="home__glow home__glow--b" aria-hidden />

      <div className="home__body">
        <img
          className="home__mark"
          src={`${import.meta.env.BASE_URL}favicon.svg`}
          alt=""
          width={84}
          height={84}
        />
        <h1 className="home__title">Beautify</h1>
        <p className="home__tag">Filters · Retouch · Background</p>

        <button
          className="primary-btn home__cta"
          onClick={() => inputRef.current?.click()}
          disabled={status === 'decoding'}
        >
          {status === 'decoding' ? 'Loading…' : 'Edit a photo'}
        </button>
        <p className="home__note">Free · No watermark · Your photo never leaves your device</p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
