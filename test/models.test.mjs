import test from "node:test";
import assert from "node:assert/strict";
import { discoverModels } from "../public/ai.js";

const signal = new AbortController().signal;
test("OpenAI discovery filters incompatible models without sending resume data", async (t) => {
  const get = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      data: [
        "whisper-1",
        "text-embedding-3-small",
        "gpt-image-1",
        "gpt-4o-mini-tts",
        "gpt-realtime",
        "gpt-4.1-mini",
        "gpt-4.1-mini",
        "o3-pro",
        "  ",
      ].map((id) => ({ id })),
    }),
  );
  const models = await discoverModels(
    { provider: "OpenAI", key: "fake", endpoint: "https://example.org" },
    signal,
  );
  assert.deepEqual(models, ["gpt-4.1-mini"]);
  const [url, options] = get.mock.calls[0].arguments;
  assert.equal(url, "https://api.openai.com/v1/models");
  assert.equal(options.headers.Authorization, "Bearer fake");
  assert.equal(options.body, undefined);
  assert.equal(options.redirect, "error");
  assert.equal(options.credentials, "omit");
});

test("Claude follows after_id and authenticates each page", async (t) => {
  const get = t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(
      url.includes("?")
        ? { data: [{ id: "claude-a" }] }
        : { data: [{ id: "claude-b" }], has_more: true, last_id: "claude-b" },
    ),
  );
  assert.deepEqual(
    await discoverModels({ provider: "Claude", key: "fake" }, signal),
    ["claude-a", "claude-b"],
  );
  assert.deepEqual(
    get.mock.calls.map((c) => c.arguments[0]),
    [
      "https://api.anthropic.com/v1/models",
      "https://api.anthropic.com/v1/models?after_id=claude-b",
    ],
  );
  for (const call of get.mock.calls) {
    const headers = call.arguments[1].headers;
    assert.equal(headers["x-api-key"], "fake");
    assert.equal(headers["anthropic-dangerous-direct-browser-access"], "true");
    assert.equal(headers.Authorization, undefined);
  }
});

test("empty lists, failures and timeouts never provide a fallback ID", async (t) => {
  const config = {
    provider: "Local",
    endpoint: "http://localhost:11434/api/chat",
  };
  const get = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: [] }),
  );
  assert.deepEqual(await discoverModels(config, signal), []);
  get.mock.mockImplementation(async () => Response.json({}));
  await assert.rejects(discoverModels(config, signal), /Invalid model list/);
  get.mock.mockImplementation(async () => new Response(null, { status: 403 }));
  await assert.rejects(discoverModels(config, signal), /permissions/);
  get.mock.mockImplementation(async () => {
    throw Error("offline");
  });
  await assert.rejects(
    discoverModels(config, AbortSignal.abort()),
    /timed out/,
  );
  await assert.rejects(
    discoverModels({ provider: "Claude" }, signal),
    /API key/,
  );
  assert.equal(get.mock.calls.length, 4);
});
