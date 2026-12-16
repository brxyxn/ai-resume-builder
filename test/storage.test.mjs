import test from "node:test";
import assert from "node:assert/strict";
import { workspaceStorage } from "../public/storage.js";
import { example } from "../public/resume.js";
import { newLibrary, tailor } from "../public/library.js";
import { derive, vaultKey } from "../public/vault.js";

function fixture(initial = null) {
  let raw = initial;
  const storage = {
    getItem: () => raw,
    setItem(name, value) {
      assert.equal(name, vaultKey);
      raw = value;
    },
    removeItem() {
      raw = null;
    },
  };
  const open = () =>
    workspaceStorage(storage, { request: async (_, fn) => fn() });
  return { open, storage };
}
const library = newLibrary({
  ...example,
  key: "private credential",
  posting: "private job",
});
const plain = { mode: "plain", consent: true };

test("session writes nothing and plaintext requires explicit consent", async () => {
  const { open, storage } = fixture();
  const store = open();
  assert.equal(store.mode(), "session");
  await store.save(library, { mode: "session" });
  await assert.rejects(store.save(library, { mode: "plain" }));
  await assert.rejects(store.save(library, { mode: "protected" }));
  assert.equal(storage.getItem(), null);
  await store.save(library, plain);
  assert.doesNotMatch(storage.getItem(), /private job|private credential/);
  assert.equal(open().loadPlain().library.documents[1].full, example.full);
});

test("protecting a saved workspace preserves copies and cannot silently downgrade", async () => {
  const { open, storage } = fixture();
  const store = open();
  const copy = structuredClone(library);
  tailor(copy, 1, "Another role");
  await store.save(copy, { ...plain, jobs: true });
  const saved = open().loadPlain();
  assert.equal(saved.jobs, true);
  assert.doesNotMatch(storage.getItem(), /private credential/);
  const pass = "sample test password";
  const key = await derive(pass);
  await store.save(saved.library, { mode: "protected", key, jobs: true });
  const encrypted = storage.getItem();
  assert.doesNotMatch(encrypted, /Another role|private job/);
  await open().save(library, { mode: "session" });
  await assert.rejects(open().save(library, plain));
  assert.throws(() => open().loadPlain());
  assert.equal(storage.getItem(), encrypted);
  const result = await open().unlock(pass);
  assert.equal(result.library.active, 2);
  assert.equal(result.library.documents[1].posting, "private job");
  assert.equal(result.library.documents[2].name, "Another role");
});

test("corrupt and unknown records require deliberate removal", async () => {
  for (const raw of ["{", "null", '{"mode":"plain","version":3}']) {
    const { open, storage } = fixture(raw);
    const store = open();
    assert.equal(store.mode(), "invalid");
    await assert.rejects(store.save(library, plain));
    assert.equal(storage.getItem(), raw);
    await store.erase();
    assert.equal(store.mode(), "session");
  }
});

test("quota failures and stale tabs cannot replace the saved copy", async () => {
  const { open, storage } = fixture();
  const stale = open(),
    store = open();
  await store.save(library, plain);
  const before = storage.getItem();
  await assert.rejects(stale.erase(), /another tab/);
  storage.setItem = () => {
    throw new DOMException("Full", "QuotaExceededError");
  };
  await assert.rejects(store.save(library, { ...plain, jobs: true }), {
    name: "QuotaExceededError",
  });
  assert.equal(storage.getItem(), before);
  assert.equal(store.loadPlain().jobs, false);
});

test("removing protection needs both consent and the correct passphrase", async () => {
  const { open, storage } = fixture();
  const password = "a test passphrase";
  const key = await derive(password);
  await open().save(library, { mode: "protected", key, jobs: true });
  const before = storage.getItem();
  await assert.rejects(open().save(library, { mode: "plain", password }));
  await assert.rejects(open().save(library, { ...plain, password: "wrong" }));
  assert.equal(storage.getItem(), before);
  await open().save(library, { ...plain, password });
  assert.equal(open().loadPlain().jobs, false);
  assert.equal(open().loadPlain().library.documents[1].full, example.full);
  assert.doesNotMatch(
    storage.getItem(),
    /private job|private credential|a test passphrase/,
  );
});

test("lock preferences stay encrypted and invalid intervals cannot replace a saved copy", async () => {
  const { open, storage } = fixture();
  const password = "a test passphrase";
  const key = await derive(password);
  await open().save(library, { mode: "protected", key, idleMinutes: 5 });
  const before = storage.getItem();
  assert.doesNotMatch(before, /idleMinutes/);
  assert.equal((await open().unlock(password)).idleMinutes, 5);
  for (const idleMinutes of [0, 999, "5", null]) {
    await assert.rejects(
      open().save(library, { mode: "protected", key, idleMinutes }),
    );
    assert.equal(storage.getItem(), before);
  }
});

test("a pending unlock cannot restore a workspace deleted in another tab", async () => {
  const { open, storage } = fixture();
  const password = "test unlock in progress";
  const key = await derive(password);
  await open().save(library, { mode: "protected", key });
  const pending = open().unlock(password);
  await open().erase();
  await assert.rejects(pending, /another tab/);
  assert.equal(storage.getItem(), null);
});

test("a quota failure during protection removal leaves the encrypted copy usable", async () => {
  const { open, storage } = fixture();
  const password = "test quota during transition";
  const key = await derive(password);
  await open().save(library, { mode: "protected", key, jobs: true });
  const before = storage.getItem();
  storage.setItem = () => {
    throw new DOMException("Full", "QuotaExceededError");
  };
  await assert.rejects(open().save(library, { ...plain, password }), {
    name: "QuotaExceededError",
  });
  assert.equal(storage.getItem(), before);
  const restored = await open().unlock(password);
  assert.equal(restored.library.documents[1].posting, "private job");
});
