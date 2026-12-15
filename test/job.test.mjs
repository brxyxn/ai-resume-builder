import test from "node:test";
import assert from "node:assert/strict";
import { example, professional, scores } from "../public/resume.js";
import { parseReview, target, outdated, progress } from "../public/job.js";

const data = {
  overview: "Designer",
  required: ["Research"],
  preferred: [],
  evidence: [],
  gaps: [],
  terminology: [],
  recommendations: [
    {
      text: "Show research",
      section: "experience",
      index: 1,
      status: "resolved",
    },
  ],
};
test("validate the job review and only save recognized fields", () => {
  const review = parseReview(
    "\x60\x60\x60json\n" +
      JSON.stringify({ ...data, key: "unused" }) +
      "\n\x60\x60\x60",
    example,
  );
  assert.equal(progress(review), "1 of 1 open");
  assert.equal(review.key, undefined);
  assert.equal(
    target(example, review.recommendations[0]),
    "experience.1.description",
  );
  assert.equal(
    target(
      { ...example, experience: example.experience.slice(1) },
      review.recommendations[0],
    ),
    undefined,
  );
  for (const bad of [
    "",
    "{",
    "null",
    "[]",
    JSON.stringify({ ...data, required: [1] }),
    JSON.stringify({
      ...data,
      recommendations: [{ section: "__proto__", text: "bad" }],
    }),
  ]) {
    assert.throws(() => parseReview(bad, example), /Incomplete/);
  }
});
test("keep a readable fallback without replacing an existing review", () => {
  const review = parseReview("Review in prose", example);
  assert.equal(review.plain, "Review in prose");
  assert.throws(
    () => parseReview("error", { ...example, review }),
    /Incomplete/,
  );
});
test("only reviewed inputs affect freshness, and reviews never affect ATS or professional data", () => {
  const r = {
    ...example,
    review: parseReview(JSON.stringify(data), example),
    template: "Compact",
    full: "New name",
  };
  assert.equal(outdated(r), "");
  assert.deepEqual(professional(r), professional(example));
  assert.deepEqual(scores(r), scores(example));
  assert.match(outdated({ ...r, skills: "Rust" }), /Résumé changed/);
  assert.match(outdated({ ...r, posting: "New posting" }), /Previous posting/);
});
