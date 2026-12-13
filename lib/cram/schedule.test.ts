import { describe, expect, it } from "vitest";
import { addCalendarDays, buildStudySchedule, calendarDaysLeft, fitsStudyWindow } from "./schedule";

const base = { kind: "review" as const, title: "Repaso", why: "Practica", actions: ["Revisa"] };

describe("exam dates and time budget", () => {
  it("preserves a calendar date and accepts the same day, independent of DST", () => {
    expect(calendarDaysLeft("2026-12-13", "2026-12-18")).toBe(5);
    expect(calendarDaysLeft("2026-03-07", "2026-03-09")).toBe(2);
    expect(calendarDaysLeft("2026-12-13", "2026-12-13")).toBe(0);
    expect(calendarDaysLeft("2026-12-13", "2026-02-30")).toBeNull();
    expect(addCalendarDays("2026-12-13", 30)).toBe("2027-01-12");
  });

  it("rejects the audited 150-minute day and blocks after the deadline", () => {
    expect(fitsStudyWindow([{ ...base, day: 5, minutes: 120 }, { ...base, day: 5, minutes: 30 }], 5, 2)).toBe(false);
    expect(fitsStudyWindow([{ ...base, day: 6, minutes: 30 }], 5, 2)).toBe(false);
    expect(fitsStudyWindow([{ ...base, day: 5, minutes: 120 }], 5, 2)).toBe(true);
  });

  it("builds a compliant plan from rescored questions, without inventing weakness", () => {
    const updated = buildStudySchedule("Cálculo", "Integrales", [{ topic: "Sustitución", correct: 1, total: 1 }], 5, 2);
    expect(updated.blocks[0]?.title).toBe("Repaso: Sustitución");
    expect(updated.blocks[0]?.why).not.toMatch(/dudas|débil/);
    expect(updated.blocks.at(-1)).toMatchObject({ kind: "mock", day: 5 });
    expect(fitsStudyWindow(updated.blocks, 5, 2)).toBe(true);
    expect(buildStudySchedule("Cálculo", "", [], 1, 0.5).blocks).toMatchObject([{ day: 1, minutes: 30 }]);
  });
});
