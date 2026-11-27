import { COURSE_CONFIG, LEG_ORDER } from '../config/physicsConfig';
import { COURSE_DATA } from '../course/courseLayout';
import { formatTimeSeconds } from '../storage/records';
import type { GamePhase, LegId, LegTelemetry } from '../types/game';

export interface HudCallbacks {
  onCheckpointResetClick: () => void;
  onFullRestartClick: () => void;
  onMuteToggle: () => void;
  onVirtualLegPress: (legId: LegId, pressed: boolean) => void;
}

/**
 * Updates HUD telemetry: distance + biome zone name, timer, checkpoint counter,
 * slime/wind hazard status badge, Q O / W P keycaps, and finish dialog.
 */
export class HudView {
  private readonly distanceEl: HTMLElement;
  private readonly timerEl: HTMLElement;
  private readonly cpEl: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly resetBtn: HTMLButtonElement;
  private readonly fullRestartBtn: HTMLButtonElement;
  private readonly finishOverlay: HTMLElement;
  private readonly finishBadge: HTMLElement;
  private readonly finishTimeEl: HTMLElement;
  private readonly finishBestEl: HTMLElement;
  private readonly playAgainBtn: HTMLButtonElement;
  private readonly keyEls: Record<LegId, HTMLButtonElement>;

  private lastDistText = '';
  private lastTimerText = '';
  private lastCpText = '';
  private lastBestText = '';
  private toastTimeoutId: number | null = null;

  constructor(callbacks: HudCallbacks) {
    this.distanceEl = document.getElementById('hud-distance')!;
    this.timerEl = document.getElementById('hud-timer')!;
    this.cpEl = document.getElementById('hud-cp')!;
    this.bestEl = document.getElementById('hud-best')!;
    this.statusEl = document.getElementById('hud-status')!;
    this.toastEl = document.getElementById('cp-toast')!;
    this.muteBtn = document.getElementById('btn-mute') as HTMLButtonElement;
    this.resetBtn = document.getElementById('btn-reset') as HTMLButtonElement;
    this.fullRestartBtn = document.getElementById('btn-full-restart') as HTMLButtonElement;
    this.finishOverlay = document.getElementById('finish-overlay')!;
    this.finishBadge = document.getElementById('finish-badge')!;
    this.finishTimeEl = document.getElementById('finish-time')!;
    this.finishBestEl = document.getElementById('finish-best')!;
    this.playAgainBtn = document.getElementById('btn-play-again') as HTMLButtonElement;

    this.keyEls = {
      FL: document.getElementById('key-FL') as HTMLButtonElement,
      BL: document.getElementById('key-BL') as HTMLButtonElement,
      FR: document.getElementById('key-FR') as HTMLButtonElement,
      BR: document.getElementById('key-BR') as HTMLButtonElement,
    };

    this.resetBtn.addEventListener('click', () => {
      this.resetBtn.blur();
      callbacks.onCheckpointResetClick();
    });

    this.fullRestartBtn.addEventListener('click', () => {
      this.fullRestartBtn.blur();
      callbacks.onFullRestartClick();
    });

    this.playAgainBtn.addEventListener('click', () => {
      this.playAgainBtn.blur();
      callbacks.onFullRestartClick();
    });

    this.muteBtn.addEventListener('click', () => {
      this.muteBtn.blur();
      callbacks.onMuteToggle();
    });

    for (const legId of LEG_ORDER) {
      const btn = this.keyEls[legId];
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        callbacks.onVirtualLegPress(legId, true);
      });
      const release = () => callbacks.onVirtualLegPress(legId, false);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
    }
  }

  updateMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '🔇 უხმო' : '🔊 ხმა';
  }

  showCheckpointToast(cpIndex: number, zoneName: string): void {
    this.toastEl.textContent = `ჩექპოინტი #${cpIndex} • ${zoneName}!`;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimeoutId !== null) {
      window.clearTimeout(this.toastTimeoutId);
    }
    this.toastTimeoutId = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
      this.toastTimeoutId = null;
    }, 2400);
  }

  update(params: {
    distanceMeters: number;
    zoneName: string;
    checkpointIndex: number;
    elapsedMs: number;
    bestTimeMs: number | null;
    phase: GamePhase;
    isNewRecord: boolean;
    onSlimePuddle: boolean;
    inWindZone: boolean;
    legs: Record<LegId, LegTelemetry>;
  }): void {
    const totalMeters = Math.round(COURSE_CONFIG.startZ - COURSE_CONFIG.finishZ);
    const distRounded = Math.min(totalMeters, Math.max(0, Math.round(params.distanceMeters)));
    const distText = `${distRounded} m • ${params.zoneName}`;
    if (distText !== this.lastDistText) {
      this.distanceEl.textContent = distText;
      this.lastDistText = distText;
    }

    const timerText = formatTimeSeconds(params.elapsedMs);
    if (timerText !== this.lastTimerText) {
      this.timerEl.textContent = timerText;
      this.lastTimerText = timerText;
    }

    const maxCp = COURSE_DATA.checkpoints.length - 1;
    const cpText = `ჩექპოინტი: ${params.checkpointIndex}/${maxCp}`;
    if (cpText !== this.lastCpText) {
      this.cpEl.textContent = cpText;
      this.lastCpText = cpText;
    }

    const bestText =
      params.bestTimeMs !== null ? `რეკორდი: ${formatTimeSeconds(params.bestTimeMs)}` : 'რეკორდი: —';
    if (bestText !== this.lastBestText) {
      this.bestEl.textContent = bestText;
      this.lastBestText = bestText;
    }

    if (params.onSlimePuddle) {
      this.statusEl.textContent = 'სრიალა ლორწო!';
      this.statusEl.classList.remove('hidden', 'is-wind');
    } else if (params.inWindZone) {
      this.statusEl.textContent = 'ძლიერი გვერდითი ქარი!';
      this.statusEl.classList.remove('hidden');
      this.statusEl.classList.add('is-wind');
    } else {
      this.statusEl.classList.add('hidden');
    }

    for (const legId of LEG_ORDER) {
      const leg = params.legs[legId];
      const el = this.keyEls[legId];
      el.classList.toggle('is-pressed', leg.pressed);
      el.classList.toggle('is-airborne', !leg.grounded);
    }

    if (params.phase === 'finished') {
      this.finishOverlay.classList.remove('hidden');
      this.finishTimeEl.textContent = formatTimeSeconds(params.elapsedMs);
      this.finishBestEl.textContent = formatTimeSeconds(params.bestTimeMs ?? params.elapsedMs);
      if (params.isNewRecord) {
        this.finishBadge.textContent = 'ახალი რეკორდი!';
        this.finishBadge.classList.add('is-record');
      } else {
        this.finishBadge.textContent = 'ფინიში!';
        this.finishBadge.classList.remove('is-record');
      }
    } else {
      this.finishOverlay.classList.add('hidden');
    }
  }
}
