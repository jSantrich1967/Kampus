import { matchesDiagnosisKey } from "./diagnose-equivalence";

export type DiagnoseReviewItem = {
  index: number;
  topic: string;
  selected: string | null;
  key: string | null;
  matched: boolean;
};

type Question = {
  topic: string;
  options: string[];
  answerIndex: number;
};

/**
 * Compares the chosen option with the stored key, including supported exact equivalents.
 * A mismatch is this item only; it is not by itself a proof the student was wrong.
 */
export function reviewDiagnosis(questions: Question[], answers: Array<number | null>): DiagnoseReviewItem[] {
  return questions.map((question, index) => {
    const selectedIndex = answers[index];
    const selected =
      typeof selectedIndex === "number" ? (question.options[selectedIndex] ?? null) : null;
    const key = question.options[question.answerIndex] ?? null;
    return {
      index,
      topic: question.topic,
      selected,
      key,
      matched: matchesDiagnosisKey(question.options, question.answerIndex, selectedIndex),
    };
  });
}

export function scoreDiagnosis(items: DiagnoseReviewItem[], excluded: ReadonlySet<number> = new Set()) {
  const counted = items.filter((item) => !excluded.has(item.index));
  return {
    correct: counted.filter((item) => item.matched).length,
    total: counted.length,
  };
}

export type DiagnosisTopicScore = { topic: string; correct: number; total: number };

export function scoreDiagnosisTopics(items: DiagnoseReviewItem[], excluded: ReadonlySet<number>): DiagnosisTopicScore[] {
  const topics = new Map<string, DiagnosisTopicScore>();
  for (const item of items) {
    if (excluded.has(item.index)) continue;
    const score = topics.get(item.topic) ?? { topic: item.topic, correct: 0, total: 0 };
    score.total++;
    if (item.matched) score.correct++;
    topics.set(item.topic, score);
  }
  return [...topics.values()];
}
