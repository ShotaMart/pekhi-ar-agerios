import { describe, expect, it, vi } from 'vitest';
import { COURSE_CONFIG } from '../src/config/physicsConfig';
import {
  COURSE_DATA,
  computeCourseDistanceMeters,
  getSupportHeightAt,
  getZoneForZ,
} from '../src/course/courseLayout';
import { InputController } from '../src/input/InputController';
import { formatTimeSeconds } from '../src/storage/records';

describe('InputController layout-independence, checkpoints, and safety', () => {
  it('maps KeyboardEvent.code regardless of character layout and separates R vs Shift+R', () => {
    const onAnyLegAction = vi.fn();
    const onReset = vi.fn();
    const onFullRestart = vi.fn();
    const listeners: Record<string, Array<(e: unknown) => void>> = {};

    const fakeDoc = {
      visibilityState: 'visible',
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        (listeners[`doc:${type}`] ??= []).push(fn);
      },
      removeEventListener: vi.fn(),
    };
    const fakeWin = {
      document: fakeDoc,
      addEventListener: (type: string, fn: (e: unknown) => void) => {
        (listeners[type] ??= []).push(fn);
      },
      removeEventListener: vi.fn(),
    } as unknown as Window;

    const input = new InputController({ onAnyLegAction, onReset, onFullRestart });
    input.attach(fakeWin);

    listeners.keydown[0]({
      code: 'KeyQ',
      key: 'ქ',
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: vi.fn(),
    });
    expect(input.isLegPressed('FL')).toBe(true);
    expect(onAnyLegAction).toHaveBeenCalledTimes(1);

    // Repeat ignored
    listeners.keydown[0]({
      code: 'KeyQ',
      key: 'ქ',
      repeat: true,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: vi.fn(),
    });
    expect(onAnyLegAction).toHaveBeenCalledTimes(1);

    for (const [code, key, leg] of [
      ['KeyW', 'წ', 'BL'],
      ['KeyO', 'ო', 'FR'],
      ['KeyP', 'პ', 'BR'],
    ] as const) {
      listeners.keydown[0]({
        code,
        key,
        repeat: false,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        preventDefault: vi.fn(),
      });
      expect(input.isLegPressed(leg)).toBe(true);
    }

    listeners.blur[0]({});
    expect(input.getPressedLegs()).toEqual({ FL: false, BL: false, FR: false, BR: false });

    listeners.keydown[0]({
      code: 'KeyR',
      key: 'რ',
      shiftKey: false,
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: vi.fn(),
    });
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(onFullRestart).toHaveBeenCalledTimes(0);

    listeners.keydown[0]({
      code: 'KeyR',
      key: 'R',
      shiftKey: true,
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: vi.fn(),
    });
    expect(onFullRestart).toHaveBeenCalledTimes(1);

    // Space queues one-shot jump (ignoring repeats), clears on blur
    listeners.keydown[0]({
      code: 'Space',
      key: ' ',
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: vi.fn(),
    });
    listeners.keydown[0]({
      code: 'Space',
      key: ' ',
      repeat: true,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: vi.fn(),
    });
    expect(input.consumeJump()).toBe(true);
    expect(input.consumeJump()).toBe(false);

    listeners.keydown[0]({
      code: 'Space',
      key: ' ',
      repeat: false,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: vi.fn(),
    });
    listeners.blur[0]({});
    expect(input.consumeJump()).toBe(false);
  });
});

describe('1,550m 4-biome course geometry & checkpoints', () => {
  it('covers all 4 themed biomes from 0m to -1550m with 13 checkpoints (0..12)', () => {
    expect(getZoneForZ(-20).id).toBe('lab');
    expect(getZoneForZ(-420).id).toBe('canyon');
    expect(getZoneForZ(-850).id).toBe('bridge');
    expect(getZoneForZ(-1350).id).toBe('mothership');

    expect(COURSE_DATA.checkpoints.length).toBe(13);
    expect(COURSE_DATA.finish.z).toBe(COURSE_CONFIG.finishZ);
    expect(getSupportHeightAt(0, 0)).toBeCloseTo(0, 5);
    expect(getSupportHeightAt(0, -1550)).toBeCloseTo(7.2, 5);
  });

  it('computes bounded course distance in meters', () => {
    expect(computeCourseDistanceMeters(4)).toBe(0);
    expect(computeCourseDistanceMeters(-620)).toBe(620);
    expect(computeCourseDistanceMeters(-1800)).toBe(1550);
  });

  it('formats elapsed times cleanly', () => {
    expect(formatTimeSeconds(14240)).toBe('14.2 წმ');
    expect(formatTimeSeconds(1805400)).toBe('30:05.4');
  });
});
