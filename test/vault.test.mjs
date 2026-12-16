import test from "node:test";
import assert from "node:assert/strict";
import { example } from "../public/resume.js";
import { derive, seal, decrypt, snapshot, restore } from "../public/vault.js";

test("Résumé-only storage excludes jobs, keys and transient fields at every level", () => {
  const extras = {
    posting: "secret",
    key: "secret",
    review: { plain: "secret" },
  };
  const r = {
    ...example,
    ...extras,
    original: { ...example, ...extras },
    experience: [{ ...example.experience[0], ...extras }],
  };
  const data = snapshot(r, false);
  assert.ok(!JSON.stringify(data).includes("secret"));
  assert.equal(restore(data).posting, "");
  assert.equal(restore(data).original.full, r.full);
});

test("Encrypted saves use unique IVs, reject tampering and preserve Unicode", async () => {
  const key = await derive("a long test passphrase");
  assert.equal(key.key.extractable, false);
  const data = snapshot(
    { ...example, full: "Zoë 李", posting: "Private posting" },
    true,
  );
  const first = await seal(key, data);
  const second = await seal(key, data);
  assert.notEqual(JSON.parse(first).iv, JSON.parse(second).iv);
  assert.ok(!first.includes("Private posting"));
  assert.deepEqual(await decrypt(key, first), data);
  const altered = { ...JSON.parse(first), iv: JSON.parse(second).iv };
  await assert.rejects(decrypt(key, JSON.stringify(altered)));
});
