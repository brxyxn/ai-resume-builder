import { current, orderFor, heading } from "./layouts.js";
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
  drawPages(pages, r);
  if (hidden) document.querySelector("#preview").classList.remove("measuring");
  resize();
}

export function drawPages(root, r, thumbnail = false) {
  const layout = current(r);
  root.className = [
    r.template.toLowerCase(),
    layout.page ? "sample" : "",
    layout.id,
    layout.style,
  ].join(" ");
  root.replaceChildren();
  let page;
  const join = (...v) => v.filter(Boolean).join("  •  ");
  function nextPage() {
    page = document.createElement("article");
    root.append(page);
    if (root.childElementCount > 1 && layout.page) {
      const running = document.createElement("aside");
      running.textContent = r.full;
      page.append(running);
    }
  }
  nextPage();
  function fits(node) {
    return (
      node.getBoundingClientRect().bottom <=
      page.getBoundingClientRect().bottom - (r.template === "Compact" ? 46 : 62)
    );
  }
  function add(tag, text, side, boldLength = 0) {
    if (!text && !side) return;
    const node = document.createElement(tag);
    // Measure the same styled text that will be printed, even during page splits.
    function render(length) {
      if (!boldLength) {
        node.textContent = text.slice(0, length);
        return;
      }
      const label = document.createElement("strong");
      label.textContent = text.slice(0, Math.min(length, boldLength));
      node.replaceChildren(label, text.slice(boldLength, length));
    }
    render(text.length);
    if (side) {
      const date = document.createElement("span");
      date.textContent = side;
      node.append(date);
    }
    page.append(node);
    if (thumbnail || fits(node)) return;
    let start = node;
    // Keep a heading with its first line, but don't chain adjacent dated entries.
    if (start.matches("li,p") && start.previousElementSibling?.matches("h4"))
      start = start.previousElementSibling;
    if (!start.matches("h3") && start.previousElementSibling?.matches("h3"))
      start = start.previousElementSibling;
    if (start.previousElementSibling?.matches("h2"))
      start = start.previousElementSibling;
    if (
      start.previousElementSibling &&
      !start.previousElementSibling.matches("aside") &&
      !start.previousElementSibling.matches("hr:first-child,aside + hr")
    ) {
      const tail = Array.from(page.children).slice(
        Array.from(page.children).indexOf(start),
      );
      nextPage();
      page.append(...tail);
    }
    // Break oversized paragraphs and citations at a word boundary.
    if (!fits(node) && !side && text.length > 1) {
      let lo = 0,
        hi = text.length;
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        render(mid);
        if (fits(node)) lo = mid;
        else hi = mid;
      }
      const space = text.lastIndexOf(" ", lo);
      const cut = space > lo / 2 ? space : lo;
      if (!cut) {
        render(text.length);
        return;
      }
      render(cut);
      const rest = text.slice(cut).trimStart();
      const offset = text.length - rest.length;
      nextPage();
      add("p", rest, undefined, Math.max(0, boldLength - offset));
    }
  }
  if (layout.style.includes("split")) {
    const header = document.createElement("section");
    header.className = "splitHead";
    for (const [tag, text] of [
      ["address", [r.location, r.website].filter(Boolean).join("\n")],
      ["h1", r.full],
      ["address", [r.email, r.phone].filter(Boolean).join("\n")],
    ]) {
      const el = document.createElement(tag);
      el.textContent = text;
      header.append(el);
    }
    if (r.title) {
      const title = document.createElement("div");
      title.textContent = r.title;
      header.children[1].append(title);
    }
    if (header.textContent) page.append(header);
  } else {
    add("h1", r.full);
    add("div", r.title);
    add("address", join(r.email, r.phone, r.location, r.website));
  }
  for (const key of orderFor(r)) {
    const value = r.sections?.[key]?.body ?? r[key];
    const entries = Array.isArray(value)
      ? value.filter((x) => Object.values(x).some(Boolean))
      : null;
    if (entries ? !entries.length : !value?.trim()) continue;
    if (layout.style.includes("rail"))
      page.append(document.createElement("hr"));
    add("h2", heading(r, key));
    if (key === "experience") {
      for (const x of entries) {
        add("h3", layout.page ? x.company : x.role, x.dates);
        add("h4", join(layout.page ? x.role : x.company, x.location));
        for (const b of x.description.split("\n"))
          add("li", b.replace(/^\s*[-•*]\s*/, "").trim());
      }
    } else if (key === "education") {
      for (const x of entries) {
        add("h3", layout.page ? x.school : x.degree, x.dates);
        add("p", layout.page ? x.degree : x.school);
      }
    } else if (key === "skills") {
      for (const line of value.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const colon = line.indexOf(":");
        const hasLabel = colon > 0 && line.slice(0, colon).trim();
        add("p", line, undefined, hasLabel ? colon + 1 : 0);
      }
    } else if (r.sections?.[key]) {
      for (const line of value.split("\n")) {
        const bullet = /^[-•*]\s+/.test(line);
        const [title, ...date] = line.split(" | ");
        if (bullet) add("li", line.slice(2));
        else if (date.length) add("h3", title, date.join(" | "));
        else add("p", line);
      }
    } else add("p", value);
  }
  if (!thumbnail && !page.children.length) add("p", "Start typing to preview your resume.");
  if (layout.page)
    for (const [i, sheet] of [...root.children].entries()) {
      const label = i + 1 + " / " + root.children.length;
      if (layout.id === "post2") {
        const footer = document.createElement("footer");
        footer.textContent = join(r.full, label);
        sheet.append(footer);
      } else if (i) {
        const number = document.createElement("span");
        number.textContent = label;
        sheet.firstElementChild.append(number);
      }
    }
}
