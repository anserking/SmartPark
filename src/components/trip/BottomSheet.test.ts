import { describe, expect, it } from 'vitest';

import { settle, type SheetHeights } from '@/components/trip/BottomSheet';

const heights: SheetHeights = { peek: 200, half: 400, full: 700 };

describe('settle', () => {
  it('snaps to the nearest height when released slowly', () => {
    expect(settle(heights, 'half', 420, 0)).toBe('half');
    expect(settle(heights, 'half', 650, 0.1)).toBe('full');
    expect(settle(heights, 'half', 250, -0.1)).toBe('peek');
  });

  it('moves one step in the direction of a flick', () => {
    // Dragging up is negative velocity (the pointer moves toward the top of the screen).
    expect(settle(heights, 'peek', 230, -1)).toBe('half');
    expect(settle(heights, 'half', 430, -1)).toBe('full');
    expect(settle(heights, 'full', 680, 1)).toBe('half');
    expect(settle(heights, 'half', 380, 1)).toBe('peek');
  });

  it('stays at the ends when flicked further', () => {
    expect(settle(heights, 'full', 700, -1)).toBe('full');
    expect(settle(heights, 'peek', 200, 1)).toBe('peek');
  });

  it('ignores a slow drag when choosing a step', () => {
    expect(settle(heights, 'peek', 330, -0.39)).toBe('half');
  });
});
