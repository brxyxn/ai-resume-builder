import { scores } from "./resume.js";

export function dashboard(r) {
  const now = scores(r);
  const before = r.original && scores(r.original, r.posting);
  function metric(key, label, unit, tab) {
    const value = now[key];
    const change = before ? value - before[key] : 0;
    return `<button class="metric" data-view="${tab}">
      <span>${label}</span><b>${value === null ? "Add job" : value + unit}</b>
      ${
        value === null
          ? "<small>Compare keywords →</small>"
          : `
      <progress max="100" value="${value}" aria-label="${label}"></progress>
      <small>${before ? `Original ${before[key]}${unit} <strong class="${change < 0 ? "loss" : "gain"}">${change > 0 ? "+" : ""}${change} pts</strong>` : "View details →"}</small>`
      }
    </button>`;
  }
  return (
    '<div class="metrics">' +
    metric("ats", "ATS readiness", "/100", "ats") +
    metric("match", "Job match", "%", "job") +
    "</div>"
  );
}

export function keywordChanges(r) {
  if (!r.original) return "";
  const now = scores(r),
    before = scores(r.original, r.posting);
  if (now.match === null) return "";
  const added = now.found.filter((t) => !before.found.includes(t));
  const lost = before.found.filter((t) => !now.found.includes(t));
  return [
    "Original " + before.match + "% → Current " + now.match + "%",
    added.length ? "New matches · " + added.join(", ") : "",
    lost.length ? "Lost matches · " + lost.join(", ") : "",
  ]
    .filter(Boolean)
    .join("\n");
}
