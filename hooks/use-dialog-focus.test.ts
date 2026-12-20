import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useDialogFocus } from "./use-dialog-focus";

it("uses the newest Escape handler while a dialog is open", () => {
  const initial = vi.fn();
  const current = vi.fn();
  const { rerender, unmount } = renderHook(
    ({ onClose }) => useDialogFocus(true, onClose),
    { initialProps: { onClose: initial } },
  );
  rerender({ onClose: current });
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
  expect(initial).not.toHaveBeenCalled();
  expect(current).toHaveBeenCalledOnce();
  unmount();
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
  expect(current).toHaveBeenCalledOnce();
});
