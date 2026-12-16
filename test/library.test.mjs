import test from "node:test";
import assert from "node:assert/strict";
import { example } from "../public/resume.js";
import {
  newLibrary,
  tailor,
  removeCopy,
  saveLibrary,
  restoreLibrary,
} from "../public/library.js";

function fixture() {
  return {
    ...structuredClone(example),
    posting: "Private posting",
    review: { date: 1, posting: 2, resume: 3, plain: "Private review" },
    layout: "post1",
    sections: { research: { title: "Lab", body: "Analysis" } },
    orders: { post1: ["education", "research", "experience"] },
    hiddenFields: { post1: ["interests"] },
    original: structuredClone(example),
    key: "Private credential",
  };
}

test("Saved libraries retain a job-free profile and a working copy with its review", () => {
  const library = restoreLibrary(saveLibrary(newLibrary(fixture()), true));
  const [base, working] = library.documents;
  assert.equal(library.active, 1);
  assert.equal(base.posting, "");
  assert.equal(base.review, undefined);
  assert.equal(working.review.plain, "Private review");
  tailor(library, 1, "New role");
  const copy = library.documents[2];
  assert.deepEqual(
    { ...copy, review: copy.review },
    { ...base, name: "New role" },
  );
  copy.sections.research.body = "Edited";
  copy.experience[0].description = "Changed";
  copy.original.full = "Changed";
  copy.orders.post1.reverse();
  assert.deepEqual(
    base,
    restoreLibrary(saveLibrary(newLibrary(fixture()), true)).documents[0],
  );
  assert.equal(working.sections.research.body, "Analysis");
});

test("All copies respect job consent and the field allowlist", () => {
  const library = newLibrary(fixture());
  library.documents.push(fixture());
  library.active = 2;
  const data = saveLibrary(library, false);
  assert.ok(!JSON.stringify(data).includes("Private"));
  assert.equal(restoreLibrary(data).active, 2);
  const allowed = saveLibrary(library, true);
  assert.ok(!JSON.stringify(allowed).includes("credential"));
  assert.equal(restoreLibrary(allowed).documents[2].posting, "Private posting");
  for (const active of [-1, 3, 0.5])
    assert.throws(() => restoreLibrary({ ...data, active }));
  assert.throws(() => restoreLibrary({ ...data, version: 4 }));
});

test("Deleting another copy preserves selection and the base cannot be deleted", () => {
  const library = newLibrary(structuredClone(example));
  tailor(library, 0, "Role");
  removeCopy(library, 1);
  assert.equal(library.documents[library.active].name, "Role");
  removeCopy(library, 1);
  assert.equal(library.active, 0);
  assert.throws(() => removeCopy(library, 0));
});
