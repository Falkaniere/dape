/** Chromium's event, still missing from the DOM types. `prompt` works only once per event. */
export interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

export interface InstallPromptStore {
  connect(target: EventTarget): () => void;
  subscribe(listener: () => void): () => void;
  get(): InstallPromptEvent | null;
}

/** Keeps the browser's install offer, which may arrive on any page (e.g. sign-in), until the modal needs it. */
export function createInstallPromptStore(): InstallPromptStore {
  let offer: InstallPromptEvent | null = null;
  const listeners = new Set<() => void>();
  const update = (next: InstallPromptEvent | null) => {
    offer = next;
    listeners.forEach((listener) => listener());
  };
  const onOffer = (event: Event) => {
    event.preventDefault();
    update(event as InstallPromptEvent);
  };
  const onInstalled = () => update(null);

  return {
    connect(target) {
      target.addEventListener('beforeinstallprompt', onOffer);
      target.addEventListener('appinstalled', onInstalled);
      return () => {
        target.removeEventListener('beforeinstallprompt', onOffer);
        target.removeEventListener('appinstalled', onInstalled);
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => offer,
  };
}

export const installPromptStore = createInstallPromptStore();
