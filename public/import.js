import { extras, labels } from "./layouts.js";
import { blank } from "./resume.js";

const headings = {
  summary:
    /^(?:(?:professional|career|personal|executive) )?(?:summary|profile|objective|about me|overview)$/,
  experience:
    /^(?:(?:professional|relevant|work|employment|career) )?(?:experience|history|employment|positions)$/,
  education: /^(?:education|academic background|qualifications)$/,
  skills:
    /^(?:(?:technical|key|core|professional|additional) )?(?:skills|competencies|technologies|tools|expertise)$/,
  extra:
    /^(?:certifications?|projects?|languages|references|awards|interests|volunteering|publications|activities)$/,
};
const date = /\b(?:19|20)\d\d\b/;
const range =
  /\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+|\d{1,2}\/)?(?:19|20)\d\d\s*(?:[-–—]|to)\s*(?:present|current|now|(?:(?:[a-z]{3,9}\.?\s+|\d{1,2}\/))?(?:19|20)\d\d)\b/i;
const bullet = /^[-*•▪●·]\s*/;
const split = (s) =>
  s
    .split(/\s*[|•·]\s*|\s+[-–—@]\s+|\s+at\s+/i)
    .map((v) => v.trim())
    .filter(Boolean);
function entries(lines, jobs) {
  if (!lines.length) return [];
  const positions = [];
  lines.forEach((line, i) => {
    if (!bullet.test(line) && (range.test(line) || (!jobs && date.test(line))))
      positions.push(i);
  });
  const starts = positions.map((i, n) => {
    if (!n) return 0;
    let start = i;
    const count = split(
      lines[i].replace(range, "").replace(/\b(?:19|20)\d\d\b/, ""),
    ).length;
    while (
      start > positions[n - 1] + 1 &&
      i - start < 2 - count &&
      !bullet.test(lines[start - 1]) &&
      !/[.!?]$/.test(lines[start - 1])
    )
      start--;
    return start;
  });
  if (!starts.length) starts.push(0);
  return starts.map((start, n) => {
    const block = lines.slice(start, starts[n + 1]);
    let dates = "";
    const header = [];
    const body = [];
    for (const line of block) {
      const match =
        line.match(range) || (!jobs && line.match(/\b(?:19|20)\d\d\b/));
      if (!dates && match) dates = match[0];
      const value = (match ? line.replace(match[0], "") : line).replace(
        /^[, |–—-]+|[, |–—-]+$/g,
        "",
      );
      if (!value) continue;
      if (!bullet.test(line) && !body.length && header.length < 2)
        header.push(...split(value));
      else if (
        body.length &&
        !bullet.test(line) &&
        /^[a-z]/.test(value) &&
        !/[.!?]$/.test(body.at(-1))
      ) {
        // PDF text extraction can break a single achievement across visual lines.
        body[body.length - 1] += " " + value;
      } else body.push(value.replace(bullet, ""));
    }
    const [first = "", second = "", ...other] = header;
    if (!jobs) {
      const reversed = /university|college|school|institute/i.test(first);
      return {
        degree: reversed ? second : first,
        school: reversed ? first : second,
        dates,
      };
    }
    return {
      role: first,
      company: second,
      location: other.join(", "),
      dates,
      description: body.join("\n"),
    };
  });
}

export function parseResume(text) {
  const r = blank();
  const sections = {
    header: [],
    summary: [],
    skills: [],
    experience: [],
    education: [],
    extra: [],
  };
  let section = "header";
  for (const line of text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)) {
    const [label, ...rest] = line.split(":");
    const found = Object.keys(headings).find((key) =>
      headings[key].test(label.trim().toLowerCase()),
    );
    if (found) {
      section = found;
      if (rest.join(":").trim()) sections[section].push(rest.join(":").trim());
    } else sections[section].push(line);
  }
  const names = [];
  for (const line of sections.header) {
    const contact =
      /@|https?:|www\.|linkedin\.|github\.|\d{3}[-. )]+\d{3}/i.test(line);
    for (let part of split(line)) {
      for (const [key, pattern] of [
        ["email", /[\w.+-]+@[\w.-]+\.\w+/],
        ["phone", /\+?\(?\d[\d\s().-]{5,}\d/],
        ["website", /(?:https?:\/\/|www\.)\S+|[\w-]+\.[a-z]{2,}(?:\/\S*)?/i],
      ]) {
        const match = part.match(pattern);
        if (match && !r[key]) {
          r[key] = match[0];
          part = part.replace(match[0], "").trim();
        }
      }
      if (
        !part ||
        /^(?:phone|tel|email|website|linkedin|mobile|resume|curriculum vitae):?$/i.test(
          part,
        )
      )
        continue;
      if ((contact && names.length) || /,\s*[A-Z]{2}$/.test(part))
        r.location ||= part;
      else names.push(part);
    }
  }
  [r.full = "", r.title = ""] = names;
  r.location ||= names[2] || "";
  r.summary = sections.summary.join(" ");
  r.skills = sections.skills
    .map((s) => s.replace(bullet, ""))
    .join(", ")
    .replace(/\s*[•|;]\s*/g, ", ");
  r.experience = entries(sections.experience, true);
  r.education = entries(sections.education, false);
  return r;
}

export const schemas = {
  experience: {
    role: "",
    company: "",
    location: "",
    dates: "",
    description: "",
  },
  education: { degree: "", school: "", dates: "" },
};
const sectionKeys = extras.filter((key) => key !== "custom");
export const extractionInstruction =
  "Return only valid JSON. Copy exact text without rewriting. Use empty strings or arrays for missing data. Put each achievement on a separate line in description. Put specialized entries under sections as verbatim lines separated by newlines. Do not repeat entries across sections. Omit empty sections. Use this shape: " +
  JSON.stringify({
    full: "",
    title: "",
    email: "",
    phone: "",
    location: "",
    website: "",
    summary: "",
    skills: "",
    experience: [schemas.experience],
    education: [schemas.education],
    sections: Object.fromEntries(sectionKeys.map((key) => [key, ""])),
  });

export function modelResume(output, source) {
  const raw = JSON.parse(
    output.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""),
  );
  // Keep programming language suffixes and word boundaries when checking source evidence.
  const norm = (s) =>
    " " +
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}+#]+/gu, " ")
      .trim() +
    " ";
  const original = norm(source);
  const r = blank();
  let count = 0;
  function copy(target, obj) {
    for (const k of Object.keys(target)) {
      if (
        ["name", "posting", "template"].includes(k) ||
        Array.isArray(target[k])
      )
        continue;
      const value = obj?.[k];
      if (
        typeof value === "string" &&
        value.trim() &&
        value
          .split(/\n|, /)
          .every(
            (v) => !v.trim() || (norm(v).trim() && original.includes(norm(v))),
          )
      ) {
        target[k] = value.trim();
        count++;
      }
    }
  }
  copy(r, raw);
  for (const [key, shape] of Object.entries(schemas)) {
    if (!Array.isArray(raw?.[key])) continue;
    for (const entry of raw[key].slice(0, 60)) {
      const row = { ...shape };
      copy(row, entry);
      if (Object.values(row).some(Boolean)) r[key].push(row);
    }
  }
  for (const key of sectionKeys) {
    const value = raw?.sections?.[key];
    if (typeof value !== "string") continue;
    const lines = value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => norm(line).trim() && original.includes(norm(line)));
    if (!lines.length) continue;
    r.sections ??= {};
    r.sections[key] = { title: labels[key], body: lines.join("\n") };
    count++;
  }
  if (!count)
    throw Error("No matching fields returned. Review the local extraction.");
  return r;
}

// Keep headings with their section and prefer breaking between entries.
export function resumeParts(text) {
  text = text.trim();
  const parts = [];
  const limit = 2400;
  while (text.length > limit) {
    const window = text.slice(0, limit);
    const breaks = [...window.matchAll(/\n(?=\S)/g)]
      .map((m) => m.index + 1)
      .filter((i) => i >= limit / 2);
    const boundary = breaks
      .filter((i) => {
        const next = window.slice(i).split(/[\n:]/, 1)[0].trim().toLowerCase();
        return (
          window[i - 2] === "\n" ||
          extras.includes(next) ||
          Object.values(headings).some((pattern) => pattern.test(next)) ||
          Object.values(labels).some((label) => label.toLowerCase() === next)
        );
      })
      .pop();
    let end = boundary || breaks.pop() || window.lastIndexOf(" ");
    if (end < limit / 2) end = limit;
    if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    const part = text.slice(0, end).trim();
    if (part) parts.push(part);
    text = text.slice(end).trimStart();
  }
  if (text) parts.push(text);
  return parts;
}

export function combineParts(parts) {
  const merged = blank();
  for (const part of parts) {
    for (const key of [
      "full",
      "title",
      "email",
      "phone",
      "location",
      "website",
    ])
      merged[key] ||= part[key];
    for (const key of ["summary", "skills"]) {
      const separator = key === "skills" ? ", " : "\n";
      merged[key] = [
        ...new Set(
          [merged[key], part[key]]
            .flatMap((value) => value.split(separator))
            .filter(Boolean),
        ),
      ].join(separator);
    }
    for (const key of Object.keys(schemas)) {
      for (const row of part[key]) {
        if (
          !merged[key].some((existing) =>
            Object.keys(row).every((k) => existing[k] === row[k]),
          )
        )
          merged[key].push(row);
      }
    }
    for (const [key, section] of Object.entries(part.sections || {})) {
      merged.sections ??= {};
      const prior = merged.sections[key]?.body || "";
      merged.sections[key] = {
        title: labels[key],
        body: [prior, section.body].filter(Boolean).join("\n"),
      };
    }
  }
  return merged;
}
