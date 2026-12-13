export type KampusTheme = "light" | "dark";
export const KAMPUS_THEME_KEY = "kampus.appearance.v1";
export const KAMPUS_THEME_EVENT = "kampus:appearance";
export const DEFAULT_KAMPUS_THEME: KampusTheme = "dark";

export function parseKampusTheme(value: string | null | undefined): KampusTheme {
  return value === "light" ? "light" : "dark";
}

/** Constant bootstrap early in the document. Only the two literal themes can be applied. */
export const KAMPUS_THEME_BOOTSTRAP =
  'try{document.documentElement.dataset.kampusTheme=' +
  'localStorage.getItem(' + JSON.stringify(KAMPUS_THEME_KEY) + ')==="light"?"light":"dark"}catch{}';

export function currentKampusTheme(): KampusTheme {
  if (typeof document === "undefined") return DEFAULT_KAMPUS_THEME;
  return parseKampusTheme(document.documentElement.dataset.kampusTheme);
}

export function setKampusTheme(theme: KampusTheme) {
  document.documentElement.dataset.kampusTheme = theme;
  // A blocked browser store should not stop the user from toggling this tab.
  try { localStorage.setItem(KAMPUS_THEME_KEY, theme); } catch { /* private browsing */ }
  window.dispatchEvent(new Event(KAMPUS_THEME_EVENT));
}

export function subscribeKampusTheme(listener: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key !== KAMPUS_THEME_KEY && event.key !== null) return;
    document.documentElement.dataset.kampusTheme = parseKampusTheme(event.newValue);
    listener();
  }

  window.addEventListener(KAMPUS_THEME_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(KAMPUS_THEME_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}
