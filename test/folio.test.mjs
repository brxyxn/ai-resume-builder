import test from "node:test";
import assert from "node:assert/strict";
import {
  compare,
  blank,
  example,
  professional,
  checks,
} from "../public/resume.js";
import { ask, localURL } from "../public/ai.js";

test("keyword comparison distinguishes tools and repeated words", () => {
  const result = compare({
    ...blank(),
    skills: "C++, Figma, SQL",
    posting: "C# C++ Figma Figma PostgreSQL React",
  });
  assert.deepEqual(result.found, ["figma", "c++"]);
  assert.deepEqual(result.missing, ["c#", "postgresql", "react"]);
});
test("contact fields are omitted from the AI job review", () => {
  const data = JSON.stringify(professional(example));
  for (const field of ["email", "phone", "website", "full"])
    assert.ok(!data.includes(example[field]));
});
test("missing fields fail checks and a full sample passes", () => {
  assert.equal(checks(blank()).filter(([, ok]) => ok).length, 1);
  assert.ok(checks(example).every(([, ok]) => ok));
});
test("custom model URL only accepts loopback", () => {
  for (const url of [
    "https://example.com",
    "http://localhost.example.com",
    "http://localhost@evil.test",
    "file:///tmp/test",
  ])
    assert.throws(() => localURL(url));
  assert.equal(
    localURL("http://127.0.0.1:1234/v1/chat/completions"),
    "http://127.0.0.1:1234/v1/chat/completions",
  );
});
test("error does not expose credentials or provider response", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers.Authorization, "Bearer dummy");
    return new Response("private message", { status: 401 });
  });
  await assert.rejects(
    ask(
      {
        provider: "OpenAI",
        model: "model",
        key: "dummy",
        endpoint: "https://example.org",
      },
      "rewrite",
      "hi",
    ),
    (e) => e.message.includes("401") && !/private|dummy/.test(e.message),
  );
});
