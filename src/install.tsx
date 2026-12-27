/**
 * Putting the app on the home screen. Chrome and Edge offer it to the page (`beforeinstallprompt`),
 * so the row can do it in one tap; an iPhone never does, so there it says how. Installed already,
 * there is nothing to show.
 */
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { SpaceIcon } from './icons';
import { Sheet } from './ui';

interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}

let offer: InstallPrompt | undefined;
let installed =
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

/** Listen from the very start: the browser makes its offer once, often before any screen is drawn. */
export function watchInstall(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer = e as InstallPrompt;
    changed();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    changed();
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useInstalled = (): boolean => useSyncExternalStore(subscribe, () => installed);

/** An iPhone or iPad (an iPad calls itself a Mac, but a Mac has no touch screen). */
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** "Put it on your home screen", as the screen it sits in draws its rows. Nothing once installed. */
export function InstallRow({ children }: { children: (onTap: () => void) => ReactNode }) {
  const done = useInstalled();
  const [how, setHow] = useState(false);
  if (done) return null;
  const tap = () => {
    if (!offer) return setHow(true);
    const o = offer;
    // Each offer can be used once.
    offer = undefined;
    void o.prompt();
  };
  return (
    <>
      {children(tap)}
      {how && (
        <Sheet title="Add to home screen" onClose={() => setHow(false)}>
          {isApple() ? (
            <>
              <p>In Safari, tap Share, then Add to Home Screen.</p>
              <p className="sub">Do this before you log anything: the one on your home screen keeps its own log.</p>
            </>
          ) : (
            <p>Open your browser’s menu, then tap Install app or Add to home screen.</p>
          )}
        </Sheet>
      )}
    </>
  );
}

export const installIcon = SpaceIcon.home;
