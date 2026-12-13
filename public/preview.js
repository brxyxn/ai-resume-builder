const pages = document.querySelector("#pages");
const viewport = document.querySelector("#viewport");
const scale = document.querySelector("#scale");
let manual;
function resize() {
  const fit = Math.max(
    0.25,
    Math.min(1, (viewport.clientWidth - (innerWidth < 600 ? 28 : 80)) / 794),
  );
  const zoom = manual ?? fit;
  pages.style.zoom = zoom;
  scale.textContent = Math.round(100 * zoom) + "%";
  document.querySelector("#minus").disabled = zoom <= 0.25;
  document.querySelector("#plus").disabled = zoom >= 1.5;
}
function zoomBy(amount) {
  manual = Math.min(
    1.5,
    Math.max(0.25, parseInt(scale.textContent) / 100 + amount),
  );
  resize();
}
document.querySelector("#minus").onclick = () => zoomBy(-0.1);
document.querySelector("#plus").onclick = () => zoomBy(0.1);
scale.onclick = () => {
  manual = null;
  resize();
};
new ResizeObserver(resize).observe(viewport);
export function preview(r) {
  pages.style.zoom = 1;
  const hidden = !viewport.clientWidth;
  if (hidden) document.querySelector("#preview").classList.add("measuring");
  pages.className = r.template.toLowerCase();
  pages.replaceChildren();
  let page;
  function nextPage() {
    page = document.createElement("article");
    pages.append(page);
  }
  nextPage();
  function add(tag, text, side) {
    if (!text && !side) return;
    const node = document.createElement(tag);
    node.textContent = text;
    if (side) {
      const date = document.createElement("span");
      date.textContent = side;
      node.append(date);
    }
    page.append(node);
    if (
      node.getBoundingClientRect().bottom >
        page.getBoundingClientRect().bottom -
          (r.template === "Compact" ? 46 : 62) &&
      page.children.length > 1
    ) {
      let start = node;
      while (start.previousElementSibling?.matches("h2,h3,h4"))
        start = start.previousElementSibling;
      if (start !== page.firstElementChild) {
        const tail = Array.from(page.children).slice(
          Array.from(page.children).indexOf(start),
        );
        nextPage();
        page.append(...tail);
      }
    }
  }
  const join = (...v) => v.filter(Boolean).join("  •  ");
  add("h1", r.full);
  add("div", r.title);
  add("address", join(r.email, r.phone, r.location, r.website));
  if (r.summary.trim()) {
    add("h2", "Professional summary");
    add("p", r.summary);
  }
  const jobs = r.experience.filter((x) => Object.values(x).some(Boolean));
  if (jobs.length) add("h2", "Work experience");
  for (const x of jobs) {
    add("h3", x.role, x.dates);
    add("h4", join(x.company, x.location));
    for (const b of x.description.split("\n"))
      add("li", b.replace(/^\s*[-•*]\s*/, "").trim());
  }
  const schools = r.education.filter((x) => Object.values(x).some(Boolean));
  if (schools.length) add("h2", "Education");
  for (const x of schools) {
    add("h3", x.degree, x.dates);
    add("p", x.school);
  }
  if (r.skills.trim()) {
    add("h2", "Skills");
    add("p", r.skills);
  }
  if (!page.children.length) add("p", "Start typing to preview your resume.");
  if (hidden) document.querySelector("#preview").classList.remove("measuring");
  resize();
}
