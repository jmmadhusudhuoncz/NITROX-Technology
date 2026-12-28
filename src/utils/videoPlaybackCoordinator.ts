/**
 * Global single-active-video coordinator & viewport/network playback policy.
 * Ensures:
 *  - Videos never download before entering viewport or explicit user action
 *  - Only one <video> element plays across the page at any time
 *  - Mobile Data-Saver / 2G / reduced-motion policies are respected cleanly
 */

export interface VideoLoadDecisionInput {
  hasEnteredView: boolean;
  explicitlyRequested?: boolean;
  saveData?: boolean;
  effectiveType?: string;
  reducedMotion?: boolean;
  isAmbient?: boolean;
}

export interface VideoPlaybackDecisionInput {
  isInViewport: boolean;
  isTabVisible: boolean;
  hasSource: boolean;
  explicitlyRequested?: boolean;
  saveData?: boolean;
  effectiveType?: string;
  reducedMotion?: boolean;
  isAmbient?: boolean;
}

type PauseHandler = () => void;

const activeListeners = new Map<string, PauseHandler>();
let currentActiveVideoId: string | null = null;

/**
 * Pure decision helper: determines whether a <video> element should attach
 * its `src` / `<source>` URLs to the DOM yet.
 */
export function shouldLoadVideoSource(input: VideoLoadDecisionInput): boolean {
  if (input.explicitlyRequested) return true;
  if (!input.hasEnteredView) return false;

  const isSlowNetwork =
    input.effectiveType === 'slow-2g' || input.effectiveType === '2g';

  if (input.isAmbient) {
    if (input.saveData || isSlowNetwork || input.reducedMotion) {
      return false;
    }
  } else if (input.saveData || isSlowNetwork) {
    // Non-ambient showcase videos require explicit click under Save-Data / 2G
    return false;
  }

  return true;
}

/**
 * Pure decision helper: determines whether a video should actively play right now.
 */
export function shouldAutoplayVideo(input: VideoPlaybackDecisionInput): boolean {
  if (!input.hasSource) return false;
  if (!input.isTabVisible) return false;
  if (!input.isInViewport && !input.explicitlyRequested) return false;

  const isSlowNetwork =
    input.effectiveType === 'slow-2g' || input.effectiveType === '2g';

  if (!input.explicitlyRequested) {
    if (input.saveData || isSlowNetwork) return false;
    if (input.isAmbient && input.reducedMotion) return false;
  }

  return true;
}

/**
 * Registers a video instance and pauses any other currently playing video
 * so multiple videos never compete for decoder/network bandwidth simultaneously.
 */
export function activateExclusiveVideo(id: string, onPause: PauseHandler): void {
  activeListeners.set(id, onPause);
  if (currentActiveVideoId && currentActiveVideoId !== id) {
    const prevPause = activeListeners.get(currentActiveVideoId);
    if (prevPause) {
      try {
        prevPause();
      } catch {
        // Ignore stale callback errors during unmount
      }
    }
  }
  currentActiveVideoId = id;
}

/**
 * Registers a video pause callback without stealing active playback yet.
 */
export function registerVideoParticipant(id: string, onPause: PauseHandler): () => void {
  activeListeners.set(id, onPause);
  return () => {
    activeListeners.delete(id);
    if (currentActiveVideoId === id) {
      currentActiveVideoId = null;
    }
  };
}

/**
 * Clears active marker when a video pauses or leaves the viewport.
 */
export function notifyVideoPaused(id: string): void {
  if (currentActiveVideoId === id) {
    currentActiveVideoId = null;
  }
}

export function getActiveVideoId(): string | null {
  return currentActiveVideoId;
}

export function __resetVideoCoordinatorForTests(): void {
  activeListeners.clear();
  currentActiveVideoId = null;
}

/**
 * Safely calls videoElement.play() complying with mobile/autoplay browser policies.
 */
export function safePlayMutedVideo(videoEl: HTMLVideoElement | null): void {
  if (!videoEl) return;
  try {
    videoEl.muted = true;
    videoEl.playsInline = true;
    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Autoplay policy blocked playback gracefully; poster remains visible.
      });
    }
  } catch {
    // Ignore synchronous playback errors on restricted environments
  }
}
