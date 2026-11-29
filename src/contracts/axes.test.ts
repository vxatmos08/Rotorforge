import { describe, expect, it } from 'vitest';
import { toThreePose } from './axes';

describe('body to Three.js axes', () => {
  it('maps position and the axis of a positive rotation through the same right-handed basis', () => {
    const halfTurn = Math.SQRT1_2;
    expect(toThreePose({ positionM: [3, 2, 1], orientation: [halfTurn, 0, 0, halfTurn] })).toEqual({
      positionM: [2, -1, -3],
      orientation: [0, -0, -halfTurn, halfTurn],
    });
  });
});
