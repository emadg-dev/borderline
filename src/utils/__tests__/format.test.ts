import {describe, expect, it} from 'vitest';
import {formatPopulationMillions, isTapGesture} from '../format';

describe('format helpers', () => {
  it('formats populations in thousands, millions, and billions', () => {
    expect(formatPopulationMillions(0.08)).toBe('80K');
    expect(formatPopulationMillions(2.7)).toBe('2.7M');
    expect(formatPopulationMillions(68)).toBe('68.0M');
    expect(formatPopulationMillions(1430)).toBe('1.43B');
  });

  it('distinguishes tap (<10px, <250ms) from drag or long hold', () => {
    expect(isTapGesture(3, 4, 120)).toBe(true);
    expect(isTapGesture(8, 7, 100)).toBe(false); // hypot ~10.6 >= 10
    expect(isTapGesture(2, 2, 260)).toBe(false); // >= 250ms
  });
});
