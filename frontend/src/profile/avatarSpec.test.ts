import { expect, it } from 'vitest';
import contract from '../../../contracts/avatar-vectors.json';
import { avatarSpec, initialOf, newSeed } from './avatarSpec';

it('draws exactly the avatars in the shared contract (same as the phone)', () => {
  for (const { seed, spec } of contract.avatars) expect(avatarSpec(seed)).toEqual(spec);
  for (const { name, initial } of contract.initials) expect(initialOf(name)).toBe(initial);
});

it('shuffle seeds match the server pattern', () => {
  expect(newSeed()).toMatch(/^[A-Za-z0-9_-]{8}$/);
});

it('keeps 3D portrait IDs distinct across every colour, pose and workspace', async () => {
  const { portraits, poses, portraitSeed, readPortrait, surprise } = await import('../../../mobile/portraits/catalog');
  const seeds = new Set<string>();
  const files = import.meta.glob('../../../mobile/portraits/*.webp');
  for (const portrait of portraits) for (const pose of poses) {
    expect(Object.keys(files)).toContain('../../../mobile/portraits/' + portrait.name.toLowerCase() + '-' + pose + '.webp');
    for (const colour of ['blue', 'amber', 'green', 'coral'] as const) {
      const seed = portraitSeed(portrait, colour, pose);
      expect(seed).toMatch(/^[a-z0-9]{8}$/);
      expect(readPortrait('a:b:' + seed)).toMatchObject({ portrait, pose });
      expect(surprise(seed)).not.toBe(portrait);
      seeds.add(seed);
    }
  }
  expect(seeds.size).toBe(96);
  for (const old of ['u:abc', 'tp3d99bl', 'tp3x01gr', 'tp3l05xx', 'tp3r07co:']) expect(readPortrait(old)).toBeUndefined();
});
