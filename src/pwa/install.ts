export interface DeferredInstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
}

declare global {
  interface Window {
    __borderlineInstallPrompt?: DeferredInstallPrompt;
  }
}

export function initializeInstallPromptCapture(): void {
  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    window.__borderlineInstallPrompt = event as DeferredInstallPrompt;
    window.dispatchEvent(new Event('borderline-install-available'));
  });

  window.addEventListener('appinstalled', () => {
    delete window.__borderlineInstallPrompt;
    window.dispatchEvent(new Event('borderline-install-available'));
  });
}

export function isStandaloneDisplay(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & {standalone?: boolean}).standalone === true;
}

export function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  const isAppleMobile = /iPhone|iPad|iPod/i.test(ua)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua)
    && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isAppleMobile && isSafari;
}
