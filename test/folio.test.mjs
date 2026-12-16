import test from "node:test";
import assert from "node:assert/strict";
import { blank, example, professional, checks } from "../public/resume.js";
import { ask, localURL } from "../public/ai.js";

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

import { parseResume, modelResume } from "../public/import.js";
import { scores } from "../public/resume.js";

test("extracts multiple roles, education and contact details", () => {
  const r = parseResume(`Jordan Reed
Software Engineer
jordan@example.com | 415-555-0123 | Boston, MA
Professional Summary
Builds reliable applications.
Work Experience
Developer | Acme | Jan 2020 - Present
• Delivered 3 apps
Analyst
Data Co
2018 – 2019
- Created reports
Education
BS Computer Science | State University | 2017
Skills: Python | SQL`);
  assert.equal(r.phone, "415-555-0123");
  assert.equal(r.location, "Boston, MA");
  assert.equal(r.experience.length, 2);
  assert.equal(r.experience[0].description, "Delivered 3 apps");
  assert.equal(r.experience[1].company, "Data Co");
  assert.equal(r.education[0].school, "State University");
  assert.equal(r.skills, "Python, SQL");
  assert.equal(scores(r).ats, 100);
  assert.equal(scores(blank()).ats, 0);
});

test("model cannot set template, add invented skills, or inject a baseline", () => {
  const parsed = modelResume(
    JSON.stringify({
      full: "Jordan Reed",
      skills: "C++",
      title: "Pilot",
      template: "invalid",
      original: {},
      experience: [{ company: "Acme", role: "Invented" }],
    }),
    "Jordan Reed works at Acme",
  );
  assert.equal(parsed.full, "Jordan Reed");
  assert.equal(parsed.skills, "");
  assert.equal(parsed.title, "");
  assert.equal(parsed.experience[0].role, "");
  assert.equal(parsed.template, "Classic");
  assert.equal(parsed.original, undefined);
  assert.throws(() => modelResume("{}", "resume"));
});

test("local base URLs and Ollama routes use OpenAI-compatible chat", () => {
  for (const suffix of ["", "/", "/v1", "/v1/", "/api/chat", "/api/generate"]) {
    assert.equal(
      localURL("http://127.0.0.1:11434" + suffix),
      "http://127.0.0.1:11434/v1/chat/completions",
    );
  }
  assert.throws(() => localURL("http://localhost:11434/?key=secret"));
  assert.throws(() => localURL("http://user:pass@localhost:11434"));
});

test("AI extracts only known sections and source-backed lines", () => {
  const source =
    "Research\nStudied networks\nPublications\nNetwork Design, 2025";
  const result = modelResume(
    JSON.stringify({
      sections: {
        research: "Studied networks\nInvented a new protocol",
        publications: "Network Design, 2025",
        grants: "Awarded $100,000",
        unknown: "Studied networks",
        teaching: { body: "Studied networks" },
      },
    }),
    source,
  );
  assert.deepEqual(result.sections, {
    research: { title: "Research experience", body: "Studied networks" },
    publications: { title: "Publications", body: "Network Design, 2025" },
  });
  assert.throws(() =>
    modelResume('{"sections":{"skills":"Studied networks"}}', source),
  );
});

import { resumeParts, combineParts } from "../public/import.js";

test("split on section boundaries, keep Unicode and merge verified entries", () => {
  const intro = "Jordan Reed\n" + "Some text\n".repeat(160);
  const rest = "Research\nStudied networks\n" + "More text\n".repeat(140);
  assert.deepEqual(resumeParts(intro + rest), [intro.trim(), rest.trim()]);
  const long = "x".repeat(2399) + "🧑" + "z".repeat(2500);
  const parts = resumeParts(long);
  assert.ok(parts.every((p) => p.length <= 2400 && p.isWellFormed()));
  assert.equal(parts.join(""), long);
  const first = {
    ...blank(),
    full: "Jordan",
    skills: "SQL",
    experience: [{ role: "Dev" }],
    sections: { research: { title: "Research experience", body: "First" } },
  };
  const next = {
    ...first,
    full: "Other",
    skills: "SQL, Python",
    sections: { research: { title: "Research experience", body: "Second" } },
  };
  const merged = combineParts([first, next]);
  assert.equal(merged.full, "Jordan");
  assert.equal(merged.skills, "SQL, Python");
  assert.equal(merged.experience.length, 1);
  assert.equal(merged.sections.research.body, "First\nSecond");
});

test("distinguish Claude and Qwen truncation from an empty reply", async (t) => {
  let response;
  t.mock.method(globalThis, "fetch", async () => Response.json(response));
  for (const [provider, model] of [
    ["Claude", "haiku"],
    ["Local", "qwen3:8b"],
    ["Local", "qwen3.5"],
  ]) {
    const run = () =>
      ask(
        { provider, model, key: "mock", endpoint: "http://localhost:11434" },
        "extract",
        { text: "Test" },
      );
    response =
      provider === "Claude"
        ? { stop_reason: "max_tokens", content: [{ type: "text", text: "{" }] }
        : { choices: [{ finish_reason: "length", message: { content: "" } }] };
    await assert.rejects(run, /token limit/);
    response =
      provider === "Claude"
        ? { content: [] }
        : {
            choices: [
              { message: { content: "", reasoning_content: "private" } },
            ],
          };
    await assert.rejects(run, /no answer text/);
  }
});
