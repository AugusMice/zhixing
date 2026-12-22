import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WARP_ORIGIN,
  OBSERVATORY_SCENES,
  resolveWarpOrigin,
} from '../src/data/crew.ts';
import { DEFAULT_SETTINGS, defaultData } from '../src/engine/store.ts';

test('default warp origin is mathematically screen centered with zero tilt and spin', () => {
  assert.deepEqual(DEFAULT_WARP_ORIGIN, {
    preset: 'screen_center',
    x: 0.5,
    y: 0.5,
    angle: 0,
    spin: 0,
  });
  assert.deepEqual(DEFAULT_SETTINGS.observatoryWarp, DEFAULT_WARP_ORIGIN);
  assert.deepEqual(defaultData(1000).settings.observatoryWarp, DEFAULT_WARP_ORIGIN);
});

test('resolveWarpOrigin resolves presets and scene-specific celestial focus accurately', () => {
  const screen = resolveWarpOrigin(undefined, 'planet_orbit');
  assert.deepEqual(screen, DEFAULT_WARP_ORIGIN);

  const behind = resolveWarpOrigin({ preset: 'behind_crew', angle: 25, spin: 0.75 }, 'nebula_core');
  assert.equal(behind.preset, 'behind_crew');
  assert.equal(behind.x, 0.33);
  assert.equal(behind.y, 0.42);
  assert.equal(behind.angle, 25);
  assert.equal(behind.spin, 0.75);

  const sky = resolveWarpOrigin({ preset: 'sky_center' }, 'stellar_corona');
  assert.equal(sky.x, 0.5);
  assert.equal(sky.y, 0.39);

  for (const meta of OBSERVATORY_SCENES) {
    const focus = resolveWarpOrigin({ preset: 'celestial_focus', angle: -15, spin: -0.75 }, meta.id);
    assert.equal(focus.preset, 'celestial_focus');
    assert.deepEqual([focus.x, focus.y], meta.celestialCenter);
    assert.equal(focus.angle, -15);
    assert.equal(focus.spin, -0.75);
    assert.ok(meta.index && meta.sector && meta.swatch);
  }
});

test('resolveWarpOrigin clamps out-of-range custom coordinates, angle, and spin safely', () => {
  const clamped = resolveWarpOrigin(
    { preset: 'custom', x: -0.5, y: 1.5, angle: 240, spin: -3.2 },
    'event_horizon',
  );
  assert.equal(clamped.preset, 'custom');
  assert.equal(clamped.x, 0.08);
  assert.equal(clamped.y, 0.88);
  assert.equal(clamped.angle, 90);
  assert.equal(clamped.spin, -1);

  const nanFallback = resolveWarpOrigin(
    { preset: 'custom', x: Number.NaN, y: Number.POSITIVE_INFINITY, angle: Number.NaN, spin: Number.NaN },
    'planet_orbit',
  );
  assert.deepEqual(nanFallback, {
    preset: 'custom',
    x: 0.5,
    y: 0.5,
    angle: 0,
    spin: 0,
  });
});
