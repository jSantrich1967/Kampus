import { afterEach, describe, expect, it } from "vitest";
import { readCramRun, writeCramRun, type CramRun } from "./plan-session";
import { buildStudySchedule } from "./schedule";

const run: CramRun = {
  subject: "Cálculo", examDate: "2026-12-18", hoursPerDay: 2, planDays: 5, topics: "Integrales",
  questions: [{ topic: "Integrales", question: "2 + 2", options: ["4", "2", "3", "9"], answerIndex: 0 }],
  answers: [0], excluded: [], plan: buildStudySchedule("Cálculo", "Integrales", [], 5, 2),
  checked: { 0: true },
};

afterEach(() => sessionStorage.clear());
describe("exam session", () => {
  it("restores the plan and progress after a page remount without sharing demo data with an account", () => {
    writeCramRun("demo", run);
    expect(readCramRun("demo", "2026-12-13")).toEqual(run);
    expect(readCramRun("account:student", "2026-12-13")).toBeNull();
    expect(readCramRun("demo", "2026-12-19")).toBeNull();
    writeCramRun("demo", null);
    expect(readCramRun("demo", "2026-12-13")).toBeNull();
  });
});
