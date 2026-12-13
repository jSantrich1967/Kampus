import { NextResponse } from "next/server";

import { SOURCE_MAX_BYTES, SOURCE_MAX_PAGE_CHARS, SOURCE_MAX_PAGES } from "@/lib/learning/source-practice";
import { getClientIpKey, tryConsumeRateToken } from "@/lib/rate-limit/ip-bucket";
import { CanvasFactory, loadPdfParseClass } from "@/lib/rescue/pdf-parse-node-setup";

export const runtime = "nodejs";
export const maxDuration = 25;

const noStore = { "Cache-Control": "private, no-store" };

function error(message: string, status: number, headers: Record<string, string> = {}) {
  return NextResponse.json({ error: message }, { status, headers: { ...noStore, ...headers } });
}

async function readBoundedPdf(req: Request): Promise<Uint8Array | null> {
  const contentLength = Number(req.headers.get("content-length"));
  if (contentLength > SOURCE_MAX_BYTES) return null;
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > SOURCE_MAX_BYTES) {
        await reader.cancel();
        return null;
      }
      parts.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  const input = new Uint8Array(bytes);
  let at = 0;
  for (const part of parts) {
    input.set(part, at);
    at += part.byteLength;
  }
  return input;
}

export async function POST(req: Request) {
  // Browser requests from outside Kampus don't need access to this CPU-bound public demo tool.
  if (req.headers.get("sec-fetch-site") === "cross-site") {
    return error("Abre esta herramienta desde Kampus.", 403);
  }
  if (req.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/pdf") {
    return error("Envía un archivo PDF con texto seleccionable.", 415);
  }
  const rate = tryConsumeRateToken(`learning_source:${getClientIpKey(req)}`, 6, 60_000);
  if (!rate.ok) return error("Espera un momento antes de procesar otro PDF.", 429, { "Retry-After": String(rate.retryAfterSec) });

  try {
    const data = await readBoundedPdf(req);
    if (!data) return error("El PDF supera los 3 MB. Exporta un fragmento más pequeño.", 413);
    if (new TextDecoder().decode(data.slice(0, 5)) !== "%PDF-") {
      return error("El archivo no parece un PDF válido.", 415);
    }

    const PdfParse = await loadPdfParseClass();
    const parser = new PdfParse({
      data,
      CanvasFactory,
      isEvalSupported: false,
      useWasm: false,
      disableFontFace: true,
      disableRange: true,
      disableStream: true,
      disableAutoFetch: true,
      enableXfa: false,
    });
    try {
      const parsed = await parser.getText({ first: SOURCE_MAX_PAGES, parseHyperlinks: false, pageJoiner: "" });
      if (parsed.total > SOURCE_MAX_PAGES) {
        return error(`El PDF tiene más de ${SOURCE_MAX_PAGES} páginas. Exporta las páginas del tema y vuelve a intentar.`, 422);
      }

      const pages = parsed.pages.map(p => ({
        page: p.num,
        text: p.text.trim().slice(0, SOURCE_MAX_PAGE_CHARS),
      }));
      if (!pages.some(p => (p.text.match(/\p{L}/gu) ?? []).length >= 45)) {
        return error("No encontramos texto seleccionable. Si es un escaneo o foto, usa un PDF con texto que puedas copiar.", 422);
      }
      // Only the requester receives the extracted pages. No PDF, page text, or user identity is persisted.
      return NextResponse.json({ pages, total: parsed.total }, { headers: noStore });
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  } catch {
    return error("No pude leer ese PDF. Si tiene contraseña, exporta una copia sin protección y vuelve a intentar.", 422);
  }
}
