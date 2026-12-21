import { describe, it, expect } from 'vitest';
import { buildQrSvgData } from '../utils/qrCode';

describe('buildQrSvgData', () => {
  it('returns SVG path data for a share URL', () => {
    const result = buildQrSvgData('https://example.com/view/AAAA-BBBB-CCCC-DDDD-EEEE-FFFF');

    expect(result).not.toBeNull();
    expect(result!.viewBoxSize).toBeGreaterThan(20);
    expect(result!.path.startsWith('M')).toBe(true);
  });

  it('returns null for empty text', () => {
    expect(buildQrSvgData('')).toBeNull();
  });

  it('returns null for text longer than 2000 characters', () => {
    expect(buildQrSvgData('x'.repeat(2001))).toBeNull();
  });
});