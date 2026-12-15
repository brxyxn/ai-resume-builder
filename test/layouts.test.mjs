import test from "node:test";
import assert from "node:assert/strict";
import {
  layouts,
  current,
  orderFor,
  extras,
  heading,
} from "../public/layouts.js";
import { example, professional } from "../public/resume.js";

test("legacy résumés retain Folio order and all 14 sample layouts preserve every section", () => {
  const core = ["summary", "experience", "education", "skills"];
  assert.deepEqual(orderFor(example), core);
  assert.equal(current(example).id, "folio");
  assert.deepEqual(
    layouts.slice(1).map((x) => x.page),
    [2, 4, 6, 8, 10, 12, 14, 16, 18, 21, 23, 28, 33, 35],
  );
  const sections = Object.fromEntries(
    extras.map((k) => [k, { body: "Example" }]),
  );
  for (const { id, order } of layouts) {
    const r = { ...example, layout: id, sections };
    assert.deepEqual(orderFor(r).slice(0, order.length), order);
    assert.deepEqual(orderFor(r).sort(), [...core, ...extras].sort());
  }
});
test("order overrides stay with their template and custom titles survive switching", () => {
  const r = {
    ...example,
    layout: "post1",
    sections: { research: { title: "Field work", body: "Tested sensors" } },
    orders: { post1: ["research", "education"] },
  };
  assert.equal(orderFor(r)[0], "research");
  r.layout = "under2";
  assert.equal(orderFor(r)[0], "education");
  assert.equal(heading(r, "research"), "Field work");
  assert.deepEqual(professional(r).sections, [r.sections.research]);
  assert.equal(professional(r).orders, undefined);
});
test("references and unfilled sections stay out of job review requests", () => {
  const sections = {
    references: { title: "References", body: "private phone number" },
    grants: { title: "Grants", body: "" },
  };
  assert.deepEqual(
    professional({ ...example, sections }),
    professional(example),
  );
});
test("every sample exposes its own editable fields before any content is added", () => {
  for (const layout of layouts.slice(1)) {
    const r = { ...example, layout: layout.id };
    assert.deepEqual(orderFor(r).slice(0, layout.order.length), layout.order);
    assert.deepEqual(professional(r), professional(example));
  }
});
test("removed fields stay hidden only for their layout", () => {
  const r = {
    ...example,
    layout: "post1",
    hiddenFields: { post1: ["research"] },
  };
  assert.ok(!orderFor(r).includes("research"));
  r.layout = "post2";
  assert.ok(orderFor(r).includes("research"));
});
