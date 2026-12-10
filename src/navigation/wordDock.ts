import { useSyncExternalStore } from 'react';
import type { ItemId } from '../domain/ids';
import { stored } from '../platform/storage';

/**
 * The word panel pinned beside the page: on a screen wide enough (an iPad on
 * its side, a computer) the word or character a tap opens stands in a column
 * of its own to the right, with search at its top, instead of a drawer over
 * the page. The pin switches it, on this device; narrower than that it is
 * the drawer, and on a phone the bottom sheet, whatever the pin says.
 */

const KEY = 'hanzi.wordDock';
/** Under this the middle column would be too narrow to read beside a panel. */
export const DOCK_MIN_WIDTH = 1024;

/** Where words are what the page is about (reading, the library): the pages the panel stands beside. */
export const dockablePath = (pathname: string): boolean => /^\/(read|library)(\/|$)/.test(pathname);

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const pinned = () => stored.get(KEY) !== 'off';

export function setWordDockPinned(on: boolean): void {
  stored.set(KEY, on ? 'on' : 'off');
  emit();
}

/** What the pin says, whatever the screen. */
export function useWordDockPinned(): boolean {
  return useSyncExternalStore(subscribe, pinned, () => true);
}

const query = () => (typeof window === 'undefined' ? null : window.matchMedia(`(min-width: ${DOCK_MIN_WIDTH}px)`));
const subscribeWide = (l: () => void) => {
  const q = query();
  q?.addEventListener('change', l);
  return () => q?.removeEventListener('change', l);
};

/** Whether this screen has room for the panel beside the page. */
export function useDockRoom(): boolean {
  return useSyncExternalStore(subscribeWide, () => query()?.matches ?? false, () => false);
}

/** The panel is beside the page now: pinned, and the room for it. */
export function useWordDock(): boolean {
  // Both hooks, always: React counts them.
  const pinned = useWordDockPinned();
  const room = useDockRoom();
  return pinned && room;
}

/* -------------------------------------------------------- looked at lately */

const LOOKED_MAX = 8;
let looked: ItemId[] = [];
const lookedListeners = new Set<() => void>();

/** A word or character opened in the panel, kept for this visit: the latest first, each once. */
export function noteLooked(id: ItemId): void {
  if (looked[0] === id) return;
  looked = [id, ...looked.filter((x) => x !== id)].slice(0, LOOKED_MAX);
  lookedListeners.forEach((l) => l());
}

export function useLooked(): readonly ItemId[] {
  return useSyncExternalStore(
    (l) => {
      lookedListeners.add(l);
      return () => lookedListeners.delete(l);
    },
    () => looked,
    () => looked,
  );
}
