import type { ReactNode } from 'react';

export type IconName =
  | 'back'
  | 'close'
  | 'undo'
  | 'redo'
  | 'save'
  | 'compare'
  | 'adjust'
  | 'filters'
  | 'effects'
  | 'crop'
  | 'retouch'
  | 'cutout'
  | 'check'
  | 'chevron-down'
  | 'warning'
  | 'camera'
  | 'flip-camera'
  | 'flip-vertical';

const paths: Record<IconName, ReactNode> = {
  back: <path d="M15 5l-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  undo: (
    <>
      <path d="M9 4L4 9l5 5" />
      <path d="M4 9h9a6 6 0 110 12H9" />
    </>
  ),
  redo: (
    <>
      <path d="M15 4l5 5-5 5" />
      <path d="M20 9h-9a6 6 0 100 12h4" />
    </>
  ),
  save: (
    <>
      <path d="M12 4v10" />
      <path d="M7 10l5 5 5-5" />
      <path d="M5 19h14" />
    </>
  ),
  compare: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4a8 8 0 010 16z" fill="currentColor" stroke="none" />
    </>
  ),
  adjust: (
    <>
      <path d="M4 7h9M19 7h1M4 12h3M11 12h9M4 17h11M19 17h1" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  filters: (
    <>
      <path d="M12 4l1.6 4.9L18.5 10.5l-4.9 1.6L12 17l-1.6-4.9L5.5 10.5l4.9-1.6z" />
      <path d="M18.5 4.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
    </>
  ),
  effects: (
    <>
      <path d="M6 5.5l1.2 3.3L10.5 10l-3.3 1.2L6 14.5l-1.2-3.3L1.5 10l3.3-1.2z" />
      <path d="M17 8l1.8 4.7L23.5 14.5l-4.7 1.8L17 21l-1.8-4.7L10.5 14.5l4.7-1.8z" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l2-3h6l2 3h3a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" />
      <circle cx="12" cy="13.5" r="3.5" />
    </>
  ),
  'flip-camera': (
    <>
      <path d="M4 8h3l2-3h6l2 3h3a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" />
      <path d="M9.5 13.5a2.5 2.5 0 014.6-1.3M14.5 13.5a2.5 2.5 0 01-4.6 1.3" />
      <path d="M14.2 10.6l-.1 1.6-1.6-.1M9.8 16.4l.1-1.6 1.6.1" />
    </>
  ),
  crop: (
    <>
      <path d="M7 3v14a2 2 0 002 2h12" />
      <path d="M3 7h14a2 2 0 012 2v12" />
    </>
  ),
  'flip-vertical': (
    <>
      <path d="M5 12h14" strokeDasharray="2.5 2.5" />
      <path d="M12 4v5M9.5 6.5L12 9l2.5-2.5" />
      <path d="M12 20v-5M9.5 17.5L12 15l2.5 2.5" />
    </>
  ),
  retouch: (
    <>
      <path d="M12 5l1.7 5.3L19 12l-5.3 1.7L12 19l-1.7-5.3L5 12l5.3-1.7z" />
      <path d="M18.5 4.5v3M17 6h3" />
    </>
  ),
  cutout: (
    <>
      <circle cx="12" cy="12" r="8" strokeDasharray="3 3" />
      <circle cx="12" cy="10" r="2.5" />
      <path d="M7.5 17.5a5 5 0 019 0" />
    </>
  ),
  check: <path d="M5 12l5 5 9-9" />,
  'chevron-down': <path d="M6 9l6 6 6-6" />,
  warning: (
    <>
      <path d="M12 4l9 16H3z" />
      <path d="M12 10v4M12 16.5v.5" />
    </>
  ),
};

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {paths[name]}
    </svg>
  );
}
