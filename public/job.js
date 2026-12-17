import { professional } from "./resume.js";

const sections = {
  required: "Required qualifications",
  preferred: "Preferred qualifications",
  evidence: "Matching experience",
  gaps: "Potential gaps",
  terminology: "ATS terminology",
};
export const jobInstruction = `Compare the resume with this posting. Return only a JSON object:
{"overview":"short position overview","required":[],"preferred":[],"evidence":[],"gaps":[],"terminology":[],"recommendations":[{"text":"specific truthful improvement","section":"experience","index":0}]}.
All arrays except recommendations contain concise strings. Distinguish explicit requirements from preferences. Cite resume evidence, including any additional sections. Use additional sections as evidence only. Describe gaps as missing evidence, never assume missing ability. Suggest ATS terminology only where supported. Give up to 5 actionable recommendations targeting summary, experience, skills, education or personal (professional title). For experience and education use the zero-based entry index in the resume. Use empty arrays when appropriate. No scores or invented facts.`;

// Compare the reviewed inputs without retaining a second copy of their text.
function fingerprint(value) {
  let hash = 2166136261;
  for (const char of JSON.stringify(value))
    hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  return hash;
}
function identity(entry) {
  return (
    entry &&
    fingerprint([
      entry.company,
      entry.role,
      entry.dates,
      entry.school,
      entry.degree,
    ])
  );
}
export function postingChanged(r) {
  return r.review && r.review.posting !== fingerprint(r.posting);
}
export function outdated(r) {
  if (!r.review) return "";
  if (postingChanged(r))
    return "Previous posting · This review is outdated. Run AI review for the current job.";
  if (r.review.resume !== fingerprint(professional(r)))
    return "Résumé changed · This review may be outdated. Run AI review to update it.";
  return "";
}
const validText = (s) => typeof s === "string" && s.trim().length > 0;
export function parseReview(raw, r) {
  const result = {
    date: Date.now(),
    posting: fingerprint(r.posting),
    resume: fingerprint(professional(r)),
    recommendations: [],
  };
  const text = raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, "");
  const invalid = new Error(
    "Incomplete job review. Try again or choose another model.",
  );
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    if (
      !validText(text) ||
      /[{}]/.test(text) ||
      text.startsWith("[") ||
      r.review
    )
      throw invalid;
    return { ...result, plain: text };
  }
  if (!validText(data?.overview) || !Array.isArray(data.recommendations))
    throw invalid;
  result.overview = data.overview;
  for (const key of Object.keys(sections)) {
    if (!Array.isArray(data[key]) || !data[key].every(validText)) throw invalid;
    result[key] = data[key];
  }
  result.recommendations = data.recommendations.map((item) => {
    if (
      !validText(item?.text) ||
      !["experience", "summary", "education", "skills", "personal"].includes(
        item.section,
      )
    )
      throw invalid;
    const { text, section, index } = item;
    const rec = { text, section, status: "open" };
    if (
      Array.isArray(r[section]) &&
      Number.isInteger(index) &&
      r[section][index]
    ) {
      rec.index = index;
      rec.identity = identity(r[section][index]);
    }
    return rec;
  });
  return result;
}

// Use the same permutation for entries and review links, even for duplicate titles.
export function moveEntry(r, section, from, to) {
  const entries = r[section];
  const indices = entries.map((_, i) => i);
  indices.splice(to, 0, ...indices.splice(from, 1));
  for (const rec of r.review?.recommendations ?? []) {
    if (rec.section === section && entries[rec.index])
      rec.index = indices.indexOf(rec.index);
  }
  r[section] = indices.map((i) => entries[i]);
}

export function target(r, rec) {
  const { section, index } = rec;
  const entry = r[section]?.[index];
  if (index !== undefined && entry && identity(entry) === rec.identity) {
    return (
      section +
      "." +
      index +
      (section === "experience" ? ".description" : ".degree")
    );
  }
  return { personal: "title", summary: "summary", skills: "skills" }[section];
}

export function progress(review) {
  const items = review.recommendations;
  if (!items.length) return "View review";
  return (
    items.filter((i) => i.status === "open").length +
    " of " +
    items.length +
    " open"
  );
}

export function recommendation(r, rec, escape) {
  const path = target(r, rec);
  const position = path?.startsWith("experience.");
  const entry = position && r.experience[rec.index];
  const label = entry
    ? [entry.role, entry.company].filter(Boolean).join(" · ")
    : rec.section;
  const canWrite = position
    ? entry.description.trim()
    : path === "summary" && r.summary.trim();
  const active = rec.status === "open";
  return `
 <b>${escape(label || rec.section)}</b>
 <p>${escape(rec.text)}</p>
 <div class="actions">${
   active
     ? `
 ${canWrite ? '<button class="ai" data-action="tailor">Improve writing</button>' : ""}
 ${position ? '<button class="ai" data-action="add">Add responsibility</button>' : ""}
 <button class="outline" data-action="edit">Edit section</button>
 <button data-action="resolved">Mark as resolved</button>
 <button data-action="dismissed">Dismiss</button>`
     : `<strong>${rec.status === "resolved" ? "Resolved" : "Dismissed"}</strong><button class="outline" data-action="open">Restore</button>`
 }</div>`;
}

export function renderReview(r, escape, chevron) {
  const review = r.review;
  if (!review) return "";
  function panel(title, body, open = false) {
    return `<details ${open ? "open" : ""}><summary>${title}<span class="spacer"></span>${chevron}</summary>${body}</details>`;
  }
  const cards = review.recommendations
    .map(
      (rec, i) =>
        `<div class="suggestion" data-index="${i}">${recommendation(r, rec, escape)}</div>`,
    )
    .join("");
  return (
    `<div class="row"><b>AI review</b><button data-action="clear">Clear review</button></div>
 <small>${new Date(review.date).toLocaleString()} · Local review</small>
 <p id="stale" role="status"></p>` +
    (review.plain
      ? panel(
          "Position analysis",
          '<p class="plain">' +
            escape(review.plain) +
            "</p><p>Text only. Try another model for interactive recommendations.</p>",
          true,
        )
      : panel(
          "Position overview",
          "<p>" + escape(review.overview) + "</p>",
          true,
        ) +
        panel(
          "Recommended improvements",
          cards
            ? `<b id="progress">${progress(review)}</b>${cards}`
            : "<p>No recommendations returned.</p>",
          true,
        ) +
        Object.entries(sections)
          .map(([key, title]) =>
            panel(
              title,
              review[key].length
                ? "<ul>" +
                    review[key]
                      .map((s) => "<li>" + escape(s) + "</li>")
                      .join("") +
                    "</ul>"
                : "<p>None identified.</p>",
            ),
          )
          .join(""))
  );
}
