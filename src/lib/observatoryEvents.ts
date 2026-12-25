import type { ObservatoryScene } from '../data/crew';

export const OBS_SCENE_CHANGE_EVENT = 'obs:scene-change';
export const OBS_WARP_PREVIEW_EVENT = 'obs:warp-preview';
export const OBS_WARP_AIM_EVENT = 'obs:warp-aim';
export const OBS_FULLSCREEN_TOGGLE_EVENT = 'obs:fullscreen-toggle';
export const OBS_FULLSCREEN_STATE_EVENT = 'obs:fullscreen-state';
export const OBS_TRANSITION_STATE_EVENT = 'obs:transition-state';

let pendingFullscreenOnHome = false;

export function requestHomeFullscreen(): void {
  pendingFullscreenOnHome = true;
}

export function consumeHomeFullscreen(): boolean {
  if (!pendingFullscreenOnHome) return false;
  pendingFullscreenOnHome = false;
  return true;
}

export function dispatchSceneChange(scene: ObservatoryScene): void {
  window.dispatchEvent(new CustomEvent(OBS_SCENE_CHANGE_EVENT, { detail: { scene } }));
}

export function dispatchWarpPreview(): void {
  window.dispatchEvent(new CustomEvent(OBS_WARP_PREVIEW_EVENT));
}

export function dispatchWarpAim(aiming: boolean): void {
  window.dispatchEvent(new CustomEvent(OBS_WARP_AIM_EVENT, { detail: { aiming } }));
}

export function dispatchFullscreenToggle(value?: boolean): void {
  window.dispatchEvent(new CustomEvent(OBS_FULLSCREEN_TOGGLE_EVENT, { detail: { value } }));
}

export function dispatchFullscreenState(active: boolean): void {
  window.dispatchEvent(new CustomEvent(OBS_FULLSCREEN_STATE_EVENT, { detail: { active } }));
}

export function dispatchTransitionState(transitioning: boolean, previewing = false): void {
  window.dispatchEvent(
    new CustomEvent(OBS_TRANSITION_STATE_EVENT, { detail: { transitioning, previewing } }),
  );
}
