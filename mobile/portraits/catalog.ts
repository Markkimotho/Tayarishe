/** Shared by Expo and Vite. IDs and colour codes are permanent profile data. */
export const portraits = [
  { id: '01', name: 'Zuri', detail: 'Gold headband and round glasses', tint: '#ffe1a0' },
  { id: '02', name: 'Kai', detail: 'Mint headphones', tint: '#bbebff' },
  { id: '03', name: 'Nuru', detail: 'Seafoam hijab', tint: '#ffe0d4' },
  { id: '04', name: 'Remy', detail: 'Copper curls and freckles', tint: '#e1dbff' },
  { id: '05', name: 'Imani', detail: 'Ivory frames and gold hoops', tint: '#c1efdc' },
  { id: '06', name: 'Leo', detail: 'Blue baseball cap', tint: '#ffdbad' },
  { id: '07', name: 'Mika', detail: 'Plum bob and gold clips', tint: '#fbd8ee' },
  { id: '08', name: 'Ari', detail: 'Saffron beanie', tint: '#cee1ff' },
] as const;

export type Portrait = typeof portraits[number];
const colours = {
  blue: { code: 'bl', tint: '#c9dfff' }, amber: { code: 'am', tint: '#ffe09f' },
  green: { code: 'gr', tint: '#b9eed7' }, coral: { code: 'co', tint: '#ffccc1' },
};
export const poses = ['left', 'studio', 'right'] as const;
export type Pose = typeof poses[number];
const poseCodes = { left: 'l', studio: 'd', right: 'r' };
export function portraitSeed(portrait: Portrait, accent: keyof typeof colours, pose: Pose = 'studio') {
  return 'tp3' + poseCodes[pose] + portrait.id + colours[accent].code;
}

export function readPortrait(seed: string) {
  const value = seed.slice(seed.lastIndexOf(':') + 1);
  if (value.length !== 8 || !value.startsWith('tp3')) return;
  const portrait = portraits.find(p => p.id === value.slice(4, 6));
  const colour = Object.values(colours).find(c => c.code === value.slice(6));
  const pose = poses.find(p => poseCodes[p] === value[3]);
  if (portrait && colour && pose) return { portrait, pose, tint: colour.tint };
}

/** A single draw, guaranteed to differ even on consecutive taps. */
export function surprise(seed: string, random = Math.random): Portrait {
  const current = readPortrait(seed)?.portrait;
  const choices = portraits.filter(p => p !== current);
  return choices[Math.floor(random() * choices.length)];
}

export function turn(pose: Pose, delta: -1 | 1) {
  return poses[(poses.indexOf(pose) + delta + poses.length) % poses.length];
}

export function recolour(seed: string, accent: keyof typeof colours) {
  const look = readPortrait(seed);
  return look ? portraitSeed(look.portrait, accent, look.pose) : seed;
}
