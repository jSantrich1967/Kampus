import { afterEach, describe, expect, it } from "vitest";
import {
  advanceLifeRun, aggregateLifeReports, lifeReport, newLifeRun, parseCents, QUESTIONS,
  readLifeRun, saveLifeRun, type LifeRun,
} from "./percentages";

const date = "2026-12-13";
const id = "00000000-0000-4000-8000-000000000001";

function doPractice(): LifeRun {
  let run = newLifeRun(id);
  for (const [i, q] of QUESTIONS.entries()) {
    run = advanceLifeRun(run, {type: "answer", option: i === 0 ? 0 : q.correct});
    run = advanceLifeRun(run, {type: "continue", today: date});
  }
  for (const q of QUESTIONS) {
    const rate = q.rates[0];
    const answer = q.practice(rate).answer;
    expect(advanceLifeRun(run, {type: "practice", rate, cents: answer + 100})).toEqual(run);
    run = advanceLifeRun(run, {type: "practice", rate, cents: answer});
    expect(run.feedback).toBe(true);
    run = advanceLifeRun(run, {type: "continue", today: date});
  }
  return run;
}

afterEach(() => window.localStorage.clear());

describe("Vida real, porcentajes pilot", () => {
  it("uses distinct choices, verifies the applied base and accepts decimal comma or dot", () => {
    expect(QUESTIONS.map((q) => new Set(q.options.map((a) => a.value)).size)).toEqual([4, 4, 4]);
    expect(QUESTIONS[0].options[QUESTIONS[0].correct].value).toBe(9_600);
    expect(QUESTIONS[0].practice(15).answer).toBe(19_550);
    expect(QUESTIONS[0].practice(20).answer).toBe(19_200);
    expect(QUESTIONS[1].practice(25).answer).toBe(6_000);
    expect(QUESTIONS[2].practice(40).answer).toBe(24_000);
    expect(parseCents("195,50")).toBe(19_550);
    expect(parseCents("195.5")).toBe(19_550);
    expect(parseCents("-195")).toBeNull();
    expect(parseCents("1.234,50")).toBeNull();
  });

  it("persists completed checkpoints, waits a week, and counts first unaided answers", () => {
    const ready = doPractice();
    expect(ready).toMatchObject({ stage: "wait", due: "2026-12-20", retention: [] });
    expect(advanceLifeRun(ready, {type: "start-retention", today: "2026-12-19"})).toBe(ready);
    expect(saveLifeRun("demo", ready)).toBe(true);
    expect(readLifeRun("demo")).toEqual(ready);
    expect(readLifeRun("student:other")).toBeNull();
    let run = advanceLifeRun(ready, {type: "start-retention", today: "2026-12-20"});
    for (const q of QUESTIONS) run = advanceLifeRun(run, {type: "retain", cents: q.transfer.answer});
    expect(run).toMatchObject({ stage: "done", retention: [true, true, true] });
  });

  it("aggregates only anonymous academic fields and combines the two submissions", () => {
    let run = advanceLifeRun(doPractice(), {type: "start-retention", today: "2026-12-20"});
    for (const q of QUESTIONS) run = advanceLifeRun(run, {type: "retain", cents: q.transfer.answer});
    const early = lifeReport(doPractice());
    const later = lifeReport(run);
    const rejected = JSON.stringify({ ...JSON.parse(early), name: "Do not include a name" });
    const conflict = JSON.stringify({ ...JSON.parse(early), baseline: [1, 2, 3] });
    const result = aggregateLifeReports([early, later, rejected, conflict].join("\n"));
    expect(result).toMatchObject({ total: 1, invalid: 2, duplicates: 1 });
    expect(result.metrics[0]).toMatchObject({ followUps: 1, followUpCorrect: 1, corrected: 1 });
    expect(result.metrics[1].corrected).toBe(0);
    expect(Object.keys(JSON.parse(later)).sort()).toEqual(["baseline", "checked", "pilot", "run"]);
  });
});
