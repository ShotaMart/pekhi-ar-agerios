import { KEY_TO_LEG } from '../config/physicsConfig';
import type { LegId, LegKeyCode } from '../types/game';

export interface InputCallbacks {
  onReset?: () => void;
  onFullRestart?: () => void;
  onToggleMute?: () => void;
  onAnyLegAction?: () => void;
}

const LEG_KEY_CODES = new Set<string>(['KeyQ', 'KeyW', 'KeyO', 'KeyP']);

/**
 * Tracks physical keyboard keys via KeyboardEvent.code so Q/W/O/P and R work
 * identically regardless of Georgian, English, or other active OS layouts.
 */
export class InputController {
  private readonly heldLegs = new Set<LegId>();
  private readonly callbacks: InputCallbacks;
  private boundTarget: Window | null = null;
  private pendingJump = false;

  constructor(callbacks: InputCallbacks = {}) {
    this.callbacks = callbacks;
  }

  attach(target: Window): void {
    if (this.boundTarget) {
      this.detach();
    }
    this.boundTarget = target;
    target.addEventListener('keydown', this.handleKeyDown);
    target.addEventListener('keyup', this.handleKeyUp);
    target.addEventListener('blur', this.handleBlur);
    target.document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  detach(): void {
    if (!this.boundTarget) return;
    this.boundTarget.removeEventListener('keydown', this.handleKeyDown);
    this.boundTarget.removeEventListener('keyup', this.handleKeyUp);
    this.boundTarget.removeEventListener('blur', this.handleBlur);
    this.boundTarget.document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.boundTarget = null;
    this.clearAll();
  }

  isLegPressed(legId: LegId): boolean {
    return this.heldLegs.has(legId);
  }

  getPressedLegs(): Record<LegId, boolean> {
    return {
      FL: this.heldLegs.has('FL'),
      BL: this.heldLegs.has('BL'),
      FR: this.heldLegs.has('FR'),
      BR: this.heldLegs.has('BR'),
    };
  }

  setLegPressed(legId: LegId, pressed: boolean): void {
    if (pressed) {
      const wasHeld = this.heldLegs.has(legId);
      this.heldLegs.add(legId);
      if (!wasHeld) {
        this.callbacks.onAnyLegAction?.();
      }
    } else {
      this.heldLegs.delete(legId);
    }
  }

  consumeJump(): boolean {
    if (!this.pendingJump) {
      return false;
    }
    this.pendingJump = false;
    return true;
  }

  clearAll(): void {
    this.heldLegs.clear();
    this.pendingJump = false;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (LEG_KEY_CODES.has(event.code)) {
      event.preventDefault();
      if (event.repeat) {
        return;
      }
      const legId = KEY_TO_LEG[event.code as LegKeyCode];
      if (!this.heldLegs.has(legId)) {
        this.heldLegs.add(legId);
        this.callbacks.onAnyLegAction?.();
      }
      return;
    }

    if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) {
        this.pendingJump = true;
        this.callbacks.onAnyLegAction?.();
      }
      return;
    }

    if (event.code === 'KeyR') {
      event.preventDefault();
      if (!event.repeat) {
        this.clearAll();
        if (event.shiftKey) {
          this.callbacks.onFullRestart?.();
        } else {
          this.callbacks.onReset?.();
        }
      }
      return;
    }

    if (event.code === 'KeyM') {
      if (!event.repeat) {
        this.callbacks.onToggleMute?.();
      }
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (!LEG_KEY_CODES.has(event.code)) {
      return;
    }
    const legId = KEY_TO_LEG[event.code as LegKeyCode];
    this.heldLegs.delete(legId);
  };

  private readonly handleBlur = (): void => {
    this.clearAll();
  };

  private readonly handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      this.clearAll();
    }
  };
}
