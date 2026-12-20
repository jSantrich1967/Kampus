import { describe, expect, it } from "vitest";
import { TRAINER, TRAINER_IDS, feedbackScore, measureVoice, needsFeedback, parseTrainerInput, parseTrainerReply, readAttempts, summarizeAttempts } from "./trainer";

const sample={reply:"Gracias",feedback:{scores:[1,2,3,4],strength:"Escuchaste",improve:"Pregunta por el plazo",nextStep:"Ensaya otra opción",example:"¿Qué plazo te conviene?"}};
describe("advanced trainer",()=>{
  it("has distinct fixed scenarios",()=>expect(new Set(TRAINER_IDS).size).toBe(6));
  it("requires valid turns and fixed opening",()=>{
    expect(parseTrainerInput({id:"__proto__",messages:[]})).toBeNull();
    expect(parseTrainerInput({id:"ventas",messages:[{role:"assistant",content:"Otra apertura"},{role:"user",content:"Hola"}]})).toBeNull();
    const first=parseTrainerInput({id:"ventas",messages:[{role:"assistant",content:TRAINER.ventas.opening},{role:"user",content:"¿Qué presupuesto tienes?"}]});
    expect(first).not.toBeNull();
    expect(needsFeedback(first!)).toBe(false);
    expect(needsFeedback(parseTrainerInput({id:"redaccion",messages:[{role:"user",content:"Estimado profesor..."}]})!)).toBe(true);
  });
  it("allows only integer rubric scores and waits until the final turn",()=>{
    expect(parseTrainerReply(sample,false)?.feedback).toBeNull();
    const final=parseTrainerReply(sample,true);
    expect(feedbackScore(final!.feedback!)).toBe(63);
    expect(parseTrainerReply({...sample,feedback:{...sample.feedback,scores:[5,2,3,4]}},true)).toBeNull();
    expect(parseTrainerReply({reply:"hola",feedback:null},true)).toBeNull();
  });
  it("keeps scores isolated by skill and ignores corrupt records",()=>{
    const attempts=readAttempts(JSON.stringify([{id:"ventas",score:50,at:1},{id:"ventas",score:75,at:2},{id:"voz",score:60,at:3},{id:"ventas",score:999,at:4}]));
    expect(summarizeAttempts(attempts,"ventas")).toEqual({count:2,first:50,latest:75});
    expect(summarizeAttempts(attempts,"idea")).toEqual({count:0,first:null,latest:null});
    expect(readAttempts("bad")).toEqual([]);
  });
  it("rejects silent audio and reports actual signal measures",()=>{
    const rate=8000, samples=new Float32Array(rate*3);
    expect(measureVoice(samples,rate)).toBeNull();
    for(let i=0;i<samples.length;i++){if(i<rate||i>rate*1.5)samples[i]=0.15*Math.sin(i/rate*Math.PI*2*(i<rate?180:240));}
    const m=measureVoice(samples,rate);
    expect(m?.seconds).toBe(3);
    expect(m?.pauses).toBeGreaterThanOrEqual(1);
    expect(m?.pitchSpread).not.toBeNull();
    expect(m?.clipping).toBe(false);
  });
});
