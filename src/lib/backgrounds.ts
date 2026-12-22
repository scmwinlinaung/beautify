/**
 * Procedural cutout backgrounds — solid colors and 2-stop linear gradients
 * evaluated in the composite shader. No image assets.
 */
export interface BackgroundDef {
  id: string;
  name: string;
  kind: 'solid' | 'gradient';
  /** 0..1 rgb */
  col1: [number, number, number];
  col2?: [number, number, number];
  /** CSS preview for the swatch chip. */
  css: string;
}

const hex = (h: string): [number, number, number] => [
  parseInt(h.slice(1, 3), 16) / 255,
  parseInt(h.slice(3, 5), 16) / 255,
  parseInt(h.slice(5, 7), 16) / 255,
];

const solid = (id: string, name: string, hexStr: string): BackgroundDef => ({
  id,
  name,
  kind: 'solid',
  col1: hex(hexStr),
  css: hexStr,
});

const gradient = (
  id: string,
  name: string,
  c1: string,
  c2: string,
): BackgroundDef => ({
  id,
  name,
  kind: 'gradient',
  col1: hex(c1),
  col2: hex(c2),
  css: `linear-gradient(135deg, ${c1}, ${c2})`,
});

export const BACKGROUNDS: BackgroundDef[] = [
  solid('white', 'White', '#FFFFFF'),
  solid('black', 'Black', '#141414'),
  solid('studio', 'Studio', '#8A8F98'),
  solid('beige', 'Beige', '#D9C6B0'),
  solid('sage', 'Sage', '#A8B8A0'),
  solid('dusty-blue', 'Dusty Blue', '#9FB4CB'),
  solid('coral', 'Coral', '#F08A7E'),
  solid('lavender', 'Lavender', '#B9AEE0'),
  gradient('sky', 'Sky', '#8EC5FC', '#E0C3FC'),
  gradient('sunset', 'Sunset', '#FF9966', '#FF5E62'),
  gradient('mint', 'Mint', '#A8E6CF', '#DCEDC2'),
  gradient('dusk', 'Dusk', '#2B5876', '#4E4376'),
  gradient('peach', 'Peach', '#FFECD2', '#FCB69F'),
  gradient('graphite', 'Graphite', '#3A4453', '#181B20'),
];

export function getBackground(id: string | null): BackgroundDef | null {
  if (!id) return null;
  return BACKGROUNDS.find((b) => b.id === id) ?? null;
}
