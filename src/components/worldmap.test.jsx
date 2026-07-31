/**
 * The world map is hand-built, so these tests pin down the two things that can
 * silently break it: the projection and the land mask agreeing with each other,
 * and pins staying inside the frame.
 */
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { WorldMap, projectToMap, worldMapGeometry } from './charts.jsx';
import { cities, countries } from '../data/index.js';

/** Countries that are genuinely open-ocean archipelagos — a pin over water is correct. */
const OCEAN_NATIONS = new Set(['maldives']);

describe('map projection', () => {
  it('has a square-celled, correctly sized grid', () => {
    expect(worldMapGeometry.rows).toBe(30);
    expect(worldMapGeometry.cols).toBe(72);
    expect(worldMapGeometry.width).toBe(720);
    expect(worldMapGeometry.height).toBe(300);
    expect(worldMapGeometry.mask.every((row) => row.length === 72)).toBe(true);
  });

  it('places known landmarks where they belong', () => {
    const [gx, gy] = projectToMap(0, 0); // Gulf of Guinea — centre of the frame horizontally
    expect(gx).toBeCloseTo(360, 0);
    expect(gy).toBeCloseTo(170, 0);

    const [wx] = projectToMap(0, -180);
    expect(wx).toBeCloseTo(0, 0);

    const [ex] = projectToMap(0, 180);
    expect(ex).toBeCloseTo(720, 0);

    // Longitude increases eastward, latitude decreases downward.
    expect(projectToMap(0, 100)[0]).toBeGreaterThan(projectToMap(0, 20)[0]);
    expect(projectToMap(60, 0)[1]).toBeLessThan(projectToMap(-30, 0)[1]);
  });

  it('clamps out-of-range and malformed coordinates into the frame', () => {
    for (const [lat, lng] of [[95, 0], [-95, 0], [NaN, NaN], [undefined, undefined], ['x', 'y'], [0, 540]]) {
      const [x, y] = projectToMap(lat, lng);
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(720);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(300);
    }
  });
});

describe('pins land on the map', () => {
  it('puts every country pin on a land cell', () => {
    const misses = countries
      .filter((c) => !OCEAN_NATIONS.has(c.countryId))
      .filter((c) => !worldMapGeometry.isOnLand(c.latitude, c.longitude))
      .map((c) => c.name);
    expect(misses).toEqual([]);
  });

  it('puts almost every city pin on or beside a land cell', () => {
    const { mask, cols, rows, cell } = worldMapGeometry;
    const nearLand = (lat, lng) => {
      const [x, y] = projectToMap(lat, lng);
      const col = Math.floor(x / cell);
      const row = Math.floor(y / cell);
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const r = Math.min(rows - 1, Math.max(0, row + dr));
          const c = Math.min(cols - 1, Math.max(0, col + dc));
          if (mask[r][c] === '#') return true;
        }
      }
      return false;
    };
    const misses = cities.filter((c) => !nearLand(c.latitude, c.longitude));
    // Island cities (Maldives atolls, Pacific specks) may sit in open water.
    expect(misses.length).toBeLessThanOrEqual(4);
  });
});

describe('rendering', () => {
  it('renders a dot grid and one marker per pin', () => {
    const pins = countries.slice(0, 6).map((c) => ({
      id: c.countryId,
      lat: c.latitude,
      lng: c.longitude,
      label: c.name,
    }));
    const { container } = render(<WorldMap pins={pins} />);
    const svg = container.querySelector('svg');

    expect(svg.getAttribute('viewBox')).toBe('0 0 720 300');
    expect(container.querySelectorAll('title')).toHaveLength(6);
    expect(container.querySelectorAll('circle').length).toBeGreaterThan(400);
  });

  it('keeps markers clear of the frame edges', () => {
    const extremes = [
      { id: 'a', lat: 89, lng: -179, label: 'top left' },
      { id: 'b', lat: -89, lng: 179, label: 'bottom right' },
    ];
    const { container } = render(<WorldMap pins={extremes} />);
    const transforms = [...container.querySelectorAll('g[transform]')].map((g) => g.getAttribute('transform'));
    for (const t of transforms) {
      const [, x, y] = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(t).map(Number);
      expect(x).toBeGreaterThanOrEqual(10);
      expect(x).toBeLessThanOrEqual(710);
      expect(y).toBeGreaterThanOrEqual(22);
      expect(y).toBeLessThanOrEqual(294);
    }
  });

  it('renders nothing but the grid when given no pins', () => {
    const { container } = render(<WorldMap />);
    expect(container.querySelectorAll('title')).toHaveLength(0);
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});
