import { COURSE_CONFIG } from '../config/physicsConfig';

export function loadBestTimeMs(): number | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(COURSE_CONFIG.storageBestTimeKey);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveBestTimeMs(timeMs: number): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!Number.isFinite(timeMs) || timeMs <= 0) return;
    window.localStorage.setItem(COURSE_CONFIG.storageBestTimeKey, String(Math.round(timeMs)));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function formatTimeSeconds(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSec = safeMs / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec - mins * 60;
  if (mins > 0) {
    return `${String(mins).padStart(2, '0')}:${secs.toFixed(1).padStart(4, '0')}`;
  }
  return `${secs.toFixed(1)} წმ`;
}
