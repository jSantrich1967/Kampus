"use client";

import katex from "katex";
import "katex/dist/katex.min.css";

import { splitMathSegments } from "@/lib/study/math-segments";

function mathHtml(value: string): string {
  return katex.renderToString(value, {
    throwOnError: true,
    strict: "ignore",
    output: "htmlAndMathml",
    trust: false,
  });
}

function MathPart({ value }: { value: string }) {
  let html: string | null = null;
  try {
    html = mathHtml(value);
  } catch {
    // Preserve the content if KaTeX cannot handle a command.
  }
  return html ? <span dangerouslySetInnerHTML={{ __html: html }} /> : <span>{value}</span>;
}

/** Shows a diagnosis line with formulas drawn, not as raw commands. */
export function MathText({ text }: { text: string }) {
  const parts = splitMathSegments(text);
  return (
    <span>
      {parts.map((part, index) =>
        part.kind === "math" ? (
          <MathPart key={index} value={part.value} />
        ) : (
          <span key={index}>{part.value}</span>
        ),
      )}
    </span>
  );
}
