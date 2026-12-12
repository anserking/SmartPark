import { useSyncExternalStore } from 'react';

// Chrome fires `beforeinstallprompt` once, early; it must be caught at module load and kept.
type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as InstallEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
  });
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** An "Install app" action, available only while the browser offers one. */
export function useInstallPrompt() {
  const available = useSyncExternalStore(
    subscribe,
    () => deferred !== null,
    () => false,
  );
  const install = async () => {
    const event = deferred;
    if (!event) return;
    // The saved event can be used once, whatever the user answers.
    deferred = null;
    notify();
    await event.prompt();
    await event.userChoice;
  };
  return { available, install };
}
