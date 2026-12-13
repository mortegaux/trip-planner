import { describe, it, expect, vi } from 'vitest';
import { focusMapOn } from '../utils/mapFocus';

const fakeMap = (zoom: number) => ({
  setView: vi.fn(),
  getZoom: () => zoom,
});

describe('focusMapOn', () => {
  it('pans to the point and never zooms out below the floor', () => {
    const map = fakeMap(2); // world view
    focusMapOn(map, 38.7169, -9.1399);
    expect(map.setView).toHaveBeenCalledWith([38.7169, -9.1399], 14, { animate: true });
  });

  it('keeps a closer current zoom', () => {
    const map = fakeMap(17);
    focusMapOn(map, 1, 2);
    expect(map.setView).toHaveBeenCalledWith([1, 2], 17, { animate: true });
  });

  it('honors a custom zoom floor', () => {
    const map = fakeMap(5);
    focusMapOn(map, 0, 0, 10);
    expect(map.setView).toHaveBeenCalledWith([0, 0], 10, { animate: true });
  });
});