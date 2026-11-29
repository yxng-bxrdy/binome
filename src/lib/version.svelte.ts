// Which version is running, and is there a newer one online?
// Every release writes version.json next to the app; we compare it with the version built into this page.

export interface Release {
  build: string;
  builtAt: string;
  note?: string;
}

class Version {
  current: Release = { build: __BUILD__, builtAt: __BUILT_AT__ };
  latest = $state<Release | null>(null);
  checkedAt = $state<number | null>(null);
  checking = $state(false);
  failed = $state(false);

  /** true once we know a newer version is online */
  outdated = $derived(!!this.latest && this.current.build !== 'dev' && this.latest.build !== this.current.build && this.latest.build > this.current.build);
  upToDate = $derived(!!this.latest && this.latest.build === this.current.build);

  async check() {
    if (this.current.build === 'dev' || this.checking) return;
    this.checking = true;
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}version.json?ts=${Date.now()}`, { cache: 'no-store' });
      if (r.ok) {
        this.latest = await r.json();
        this.failed = false;
      } else this.failed = true;
    } catch {
      this.failed = true;
    }
    this.checkedAt = Date.now();
    this.checking = false;
  }

  start() {
    this.check();
    setInterval(() => this.check(), 10 * 60_000);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && this.check());
  }

  /** Load the new version now. */
  async update() {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
    } catch {
      /* the page reload is what matters */
    }
    // a new address makes sure the browser fetches the new page instead of a kept copy
    location.replace(`${import.meta.env.BASE_URL}?v=${this.latest?.build ?? Date.now()}`);
  }
}

export const version = new Version();

/** "29 novembre à 21h40" */
export function releaseDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const day = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
  return `${day} à ${time}`;
}
