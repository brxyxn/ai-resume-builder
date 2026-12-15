import { scores } from "./resume.js";
import { outdated, progress } from "./job.js";

export function dashboard(r) {
  const { ats } = scores(r);
  const before = r.original && scores(r.original).ats;
  const change = ats - before;
  return `<div class="metrics">
 <button class="metric" data-view="ats">
 <span>ATS readiness</span><b>${ats}/100</b>
 <progress max="100" value="${ats}" aria-label="ATS readiness"></progress>
 <small>${r.original ? `Original ${before}/100 <strong class="${change < 0 ? "loss" : "gain"}">${change > 0 ? "+" : ""}${change} pts</strong>` : "View details →"}</small>
 </button>
 <button class="metric" data-view="job"><span>Job match</span>
 <b>${r.review ? (outdated(r) ? "Outdated" : "Reviewed") : "AI review"}</b>
 <small>${r.review ? progress(r.review) : r.posting.trim() ? "Review position" : "Add job description"} →</small></button></div>`;
}
