import { afterEach, describe, expect, it, vi } from "vitest";
import {
  currentKampusTheme, KAMPUS_THEME_KEY, parseKampusTheme, setKampusTheme, subscribeKampusTheme,
} from "./theme";

afterEach(() => {
  delete document.documentElement.dataset.kampusTheme;
  localStorage.clear();
});

describe("Kampus light and dark preference", () => {
  it("keeps dark by default and treats invalid stored values as dark", () => {
    expect(currentKampusTheme()).toBe("dark");
    expect(parseKampusTheme("sepia")).toBe("dark");
  });

  it("applies to the current tab and publishes cross-tab preference changes", () => {
    const onTheme = vi.fn();
    const stop = subscribeKampusTheme(onTheme);
    try {
      setKampusTheme("light");
      expect(currentKampusTheme()).toBe("light");
      expect(localStorage.getItem(KAMPUS_THEME_KEY)).toBe("light");
      window.dispatchEvent(new StorageEvent("storage", { key: KAMPUS_THEME_KEY, newValue: "dark" }));
      expect(currentKampusTheme()).toBe("dark");
      expect(onTheme).toHaveBeenCalledTimes(2);
    } finally {
      stop();
    }
  });
});
