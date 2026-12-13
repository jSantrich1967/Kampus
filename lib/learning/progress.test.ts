import { describe, expect, it } from "vitest";
import { LEARNING_CATALOG } from "./catalog";
import { learningSkillSchema } from "./model";
import { applyAnswer, emptyWorkspace, lockForReview, misconception, newRun, phaseFor, readWorkspace, selectDue, writeWorkspace } from "./progress";

const start="2026-12-13";
const finish="2026-12-20";
const skill=LEARNING_CATALOG[0];

function ready(which=skill) {
  let r=applyAnswer(newRun("r-test"),which,0,start);
  r=applyAnswer(r,which,which.practice.correctIndex,start);
  return lockForReview(r,start);
}

describe("mapa de aprendizaje",()=>{
  it("has distinct content in ten different subjects with valid answer choices",()=>{
    expect(new Set(LEARNING_CATALOG.map(s=>s.subject)).size).toBe(10);
    expect(new Set(LEARNING_CATALOG.map(s=>s.id)).size).toBe(LEARNING_CATALOG.length);
    for(const entry of LEARNING_CATALOG) expect(learningSkillSchema.safeParse(entry).success).toBe(true);
    expect(learningSkillSchema.safeParse({...skill,review:{...skill.review,prompt:skill.practice.prompt}}).success).toBe(false);
  });

  it("keeps the first diagnostic and never treats a wrong practice as proof",()=>{
    const initial=newRun("trial");
    expect(applyAnswer(initial,skill,8,start)).toBe(initial);
    const diagnostic=applyAnswer(initial,skill,0,start);
    expect(misconception(skill,diagnostic)).toBe("Usaste el precio inicial como base.");
    const wrong=applyAnswer(diagnostic,skill,1,start);
    expect(wrong.diagnosis).toBe(0);
    expect(wrong.attempts).toBe(1);
    expect(lockForReview(wrong,start)).toBe(wrong);
  });

  it("requires seven calendar days and counts just one first unaided response",()=>{
    const waiting=ready();
    expect(waiting.due).toBe(finish);
    expect(phaseFor(waiting,"2026-12-19")).toBe("waiting");
    expect(applyAnswer(waiting,skill,skill.review.correctIndex,"2026-12-19")).toBe(waiting);
    const checked=applyAnswer(waiting,skill,0,finish);
    expect(checked.checked).toBe(0);
    expect(phaseFor(checked,finish)).toBe("checked");
    expect(applyAnswer(checked,skill,skill.review.correctIndex,finish)).toBe(checked);
  });

  it("interleaves subjects only among reviews already due",()=>{
    const [mathA,mathB,science,physics]=LEARNING_CATALOG;
    const runs={[mathA.id]:ready(mathA),[mathB.id]:ready(mathB),[science.id]:ready(science),
      [physics.id]:{...ready(physics),due:"2026-12-21"}};
    expect(selectDue([mathA,mathB,science,physics],runs,finish).map(s=>s.id)).toEqual([mathA.id,science.id,mathB.id]);
  });

  it("does not read local progress from another account and detects blocked storage",()=>{
    const memory=new Map<string,string>();
    const storage={getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,value:string)=>{memory.set(key,value);}};
    expect(writeWorkspace("student:one",{...emptyWorkspace(),runs:{[skill.id]:ready()}},storage)).toBe(true);
    expect(readWorkspace("student:one",storage).runs[skill.id].due).toBe(finish);
    expect(readWorkspace("student:two",storage)).toEqual(emptyWorkspace());
    expect(writeWorkspace("demo",emptyWorkspace(),{setItem:()=>{throw new Error("blocked");}})).toBe(false);
  });
});
