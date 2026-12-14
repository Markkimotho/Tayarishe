import { accentColors, Colors, type Accent } from './theme';

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
}

const accents: Accent[] = ['blue', 'amber', 'green', 'coral'];
for (const theme of ['light', 'dark'] as const) {
  const palette = Colors[theme];
  test.each(accents)(`${theme} %s labels and focus remain legible`, accent => {
    const { gradient, ink, soft } = accentColors(palette, accent);
    expect(contrast(ink, soft)).toBeGreaterThanOrEqual(4.5);
    // Both endpoints darken monotonically in every channel. Test interpolated colors too.
    for (let i = 0; i <= 100; i++) {
      const shade = '#' + [1, 3, 5].map(offset => {
        const [start, end] = gradient.map(hex => parseInt(hex.slice(offset, offset + 2), 16));
        return Math.round(start + (end - start) * i / 100).toString(16).padStart(2, '0');
      }).join('');
      expect(contrast('#ffffff', shade)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(palette.text, soft)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(ink, palette.surface)).toBeGreaterThanOrEqual(3);
  });
  test(`${theme} errors, answer indicators and inactive tab labels remain distinct`, () => {
    expect(contrast(palette.danger, palette.dangerSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.success, palette.successSoft)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(palette.textSecondary, palette.backgroundElement)).toBeGreaterThanOrEqual(4.5);
    for (const fill of [palette.danger, palette.success]) {
      expect(contrast(palette.surface, fill)).toBeGreaterThanOrEqual(3);
    }
  });
}
