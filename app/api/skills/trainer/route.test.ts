import { expect, it, vi, afterEach } from "vitest";
const fetchModel=vi.hoisted(()=>vi.fn());
vi.mock("@/lib/observability/openai-sentry",()=>({fetchOpenAi:fetchModel,runOpenAiRoute:(_name:string,run:()=>unknown)=>run()}));
vi.mock("@/lib/supabase/env",()=>({isSupabaseConfigured:()=>false}));
vi.mock("@/lib/demo/demo-request",()=>({isDemoCookieRequest:(r:Request)=>r.headers.get("cookie")==="kampus_demo=1",consumeDemoIpToken:()=>true}));
vi.mock("@/lib/rate-limit/ip-bucket",()=>({getClientIpKey:()=>"test",tryConsumeRateToken:()=>({ok:true})}));
vi.mock("@/lib/rate-limit/user-quota",()=>({consumeDailyUserQuota:vi.fn()}));
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:vi.fn()}));
import { POST } from "./route";
afterEach(()=>{vi.unstubAllEnvs();fetchModel.mockReset();});
function req(body:unknown,cookie="kampus_demo=1"){
  return new Request("https://kampus.test/api/skills/trainer",{method:"POST",headers:{"Content-Type":"application/json",Cookie:cookie},body:JSON.stringify(body)});
}
it("rejects anonymous requests and malformed inputs",async()=>{
  vi.stubEnv("OPENAI_API_KEY","test");
  expect((await POST(req({},""))).status).toBe(401);
  expect((await POST(req({id:"redaccion",messages:[]}))).status).toBe(400);
  expect(fetchModel).not.toHaveBeenCalled();
});
it("requests structured JSON, returning real feedback for a valid draft",async()=>{
  vi.stubEnv("OPENAI_API_KEY","test");
  fetchModel.mockResolvedValueOnce(Response.json({output_text:JSON.stringify({reply:"Revisemos",feedback:{scores:[3,2,4,3],strength:"Petición clara",improve:"Incluye asunto",nextStep:"Revisa",example:"Asunto: prórroga"}})}));
  const response=await POST(req({id:"redaccion",messages:[{role:"user",content:"Profesor, ¿podemos entregar el jueves?"}]}));
  expect(response.status).toBe(200);
  expect((await response.json()).feedback.scores).toEqual([3,2,4,3]);
  const payload=JSON.parse(fetchModel.mock.calls[0][2].body);
  expect(payload.text.format.type).toBe("json_object");
  expect(payload.input[0].content).toMatch(/Rúbrica/);
});
it("does not fabricate a grade on invalid model output",async()=>{
  vi.stubEnv("OPENAI_API_KEY","test");
  fetchModel.mockResolvedValueOnce(Response.json({output_text:'{"reply":"Hola","feedback":null}'}));
  expect((await POST(req({id:"voz",messages:[{role:"user",content:"Explico una idea con ejemplos."}]}))).status).toBe(502);
});
