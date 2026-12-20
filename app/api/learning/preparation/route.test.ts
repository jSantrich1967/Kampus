import { expect, it, vi } from "vitest";
import { LEARNING_CATALOG } from "@/lib/learning/catalog";

const fetchModel = vi.hoisted(() => vi.fn());
vi.mock("@/lib/observability/openai-sentry", () => ({
  fetchOpenAi: fetchModel,
  runOpenAiRoute: (_name: string, run: () => unknown) => run(),
}));
vi.mock("@/lib/supabase/env", () => ({ isSupabaseConfigured: () => false }));

import { POST } from "./route";

it("requests JSON explicitly and accepts a fresh scope from the demo", async () => {
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  try {
    const skills = LEARNING_CATALOG.slice(0, 3).map(skill => ({
      title: skill.title, lesson: skill.miniLesson,
      diagnosis: skill.diagnosis, practice: skill.practice, check: skill.review,
    }));
    fetchModel.mockResolvedValueOnce(Response.json({ output_text: JSON.stringify({ skills }) }));
    const subject = "Fotografía de producto con el celular";
    const response = await POST(new Request("https://kampus.test/api/learning/preparation", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: "kampus_demo=1" },
      body: JSON.stringify({ subject }),
    }));
    expect(response.status).toBe(200);
    expect((await response.json()).skills).toHaveLength(3);
    const requestBody = JSON.parse(fetchModel.mock.calls[0][2].body);
    expect(requestBody.text.format.type).toBe("json_object");
    expect(requestBody.input[0].content).toMatch(/objeto JSON válido/);
    expect(JSON.parse(requestBody.input[1].content).subject).toBe(subject);
  } finally {
    vi.unstubAllEnvs();
  }
});
