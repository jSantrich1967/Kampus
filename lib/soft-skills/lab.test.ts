import { describe, expect, it } from "vitest";
import { isLabId, LABS, SCENARIOS } from "./lab";

describe("laboratorio de habilidades", () => {
  it("exposes five distinct exercises and accepts only their ids", () => {
    expect(new Set(LABS.map(lab => lab.id)).size).toBe(5);
    expect(LABS.every(lab => isLabId(lab.id))).toBe(true);
    expect(isLabId("__proto__")).toBe(false);
    expect(isLabId("")).toBe(false);
  });

  it("has two different cases per guided exercise and one valid recommended option", () => {
    for (const [first, check] of Object.values(SCENARIOS)) {
      expect(first.context).not.toBe(check.context);
      expect(first.question).not.toBe(check.question);
      for (const scene of [first, check]) {
        expect(scene.choices[scene.best]?.feedback.length).toBeGreaterThan(0);
        expect(new Set(scene.choices.map(choice => choice.text)).size).toBe(3);
      }
    }
  });
});
