import { blank, example, professional, checks, compare } from "./resume.js";
import { defaults, ask, localURL } from "./ai.js";
import { preview } from "./preview.js";
const $ = (s) => document.querySelector(s);
const all = (s) => document.querySelectorAll(s);
const icon = (name) =>
  '<svg class="icon" aria-hidden="true"><use href="assets/icons.svg#' +
  name +
  '"/></svg>';
all("[data-i]").forEach((el) => (el.outerHTML = icon(el.dataset.i)));
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const key = "folio-resume-v1";
let r = structuredClone(example);
try {
  r = JSON.parse(localStorage.getItem(key)) || r;
} catch {}
let config,
  toastTimer,
  request,
  matched = false;
const modal = $("#modal");
function toast(text) {
  $("#toast").hidden = false;
  $("#toast").textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#toast").hidden = true), 4200);
}
function open(title, html) {
  $("#heading").textContent = title;
  $("#body").innerHTML = html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
$("#close").onclick = () => modal.close();
modal.onclose = () => {
  request?.abort();
  $("#body").replaceChildren();
};
function refresh() {
  $("#rename span").textContent = r.name;
  document.title = r.name + " — Folio";
  $("#template").value = r.template;
  preview(r);
  if (matched) analyze();
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(r));
    $("#saved").innerHTML = icon("check") + "Saved locally";
  } catch {
    $("#saved").textContent = "Save failed";
    toast("Storage unavailable. Your changes only exist in this tab.");
  }
  refresh();
}
$("#template").onchange = (e) => {
  r.template = e.target.value;
  save();
};
$("#pdf").onclick = async () => {
  if (!r.full.trim()) return toast("Enter your name before exporting.");
  await document.fonts.ready;
  preview(r);
  window.print();
};
function togglePreview() {
  const full = document.body.classList.toggle("expanded");
  $("#expand").innerHTML = icon(full ? "minimize-2" : "maximize-2");
  $("#expand").setAttribute(
    "aria-label",
    full ? "Close preview" : "Expand preview",
  );
  $("#mobile").innerHTML =
    icon(full ? "square-pen" : "eye") + (full ? "Edit" : "Preview");
}
$("#expand").onclick = $("#mobile").onclick = togglePreview;
$("#mobile").innerHTML = icon("eye") + "Preview";
document.addEventListener("keydown", (e) => {
  if (
    e.key === "Escape" &&
    !modal.open &&
    document.body.classList.contains("expanded")
  )
    togglePreview();
});
const groups = {
  personal: [
    "Personal details",
    "user-round",
    {
      full: "Full name",
      title: "Professional title",
      email: "Email address",
      phone: "Phone number",
      location: "Location",
      website: "Website or LinkedIn",
    },
  ],
  summary: ["Professional summary", "align-left", { summary: "Summary" }],
  experience: [
    "Work experience",
    "briefcase-business",
    {
      role: "Job title",
      company: "Company",
      location: "Location",
      dates: "Dates",
      description: "Achievements (one per line)",
    },
  ],
  education: [
    "Education",
    "graduation-cap",
    { degree: "Degree", school: "School", dates: "Dates" },
  ],
  skills: ["Skills", "shapes", { skills: "Skills, separated by commas" }],
};
function read(path) {
  return path.split(".").reduce((v, k) => v[k], r);
}
function write(path, value) {
  const parts = path.split("."),
    last = parts.pop();
  parts.reduce((v, k) => v[k], r)[last] = value;
  save();
}
function fields(group, index) {
  const prefix = index === undefined ? "" : group + "." + index + ".";
  const html = Object.entries(groups[group][2])
    .map(([id, label]) => {
      const path = prefix + id;
      const value = escape(read(path));
      if (["description", "summary", "skills"].includes(id)) {
        const ai =
          id === "skills"
            ? ""
            : '<button class="ai" data-rewrite="' +
              path +
              '">' +
              icon("sparkles") +
              "Improve with AI</button>";
        return (
          '<div class="wide">' +
          (id === "summary"
            ? ""
            : '<label for="' + path + '">' + label + "</label>") +
          '<textarea id="' +
          path +
          '" aria-label="' +
          label +
          '" rows="' +
          (id === "skills" ? 3 : 5) +
          '" data-path="' +
          path +
          '" placeholder="Write here…">' +
          value +
          '</textarea><div class="row feedback"><span data-count="' +
          path +
          '"></span>' +
          ai +
          "</div></div>"
        );
      }
      return (
        "<label>" +
        label +
        '<input data-path="' +
        path +
        '" value="' +
        value +
        '" placeholder="' +
        label +
        '"></label>'
      );
    })
    .join("");
  return '<div class="grid">' + html + "</div>";
}
function render(opened = ["personal", "summary"]) {
  $("#edit").innerHTML =
    Object.entries(groups)
      .map(([id, [title, symbol]]) => {
        const multiple = Array.isArray(r[id]);
        let content = multiple
          ? r[id]
              .map(
                (x, i) =>
                  '<div class="entry"><div class="row"><b>' +
                  escape(
                    x.role ||
                      x.degree ||
                      (id === "education" ? "Education" : "Position") +
                        " " +
                        (i + 1),
                  ) +
                  '</b><button aria-label="Remove entry" data-remove="' +
                  id +
                  "." +
                  i +
                  '">' +
                  icon("trash-2") +
                  "</button></div>" +
                  fields(id, i) +
                  "</div>",
              )
              .join("") +
            '<button class="outline add" data-add="' +
            id +
            '">' +
            icon("plus") +
            "Add " +
            (id === "education" ? "education" : "position") +
            "</button>"
          : fields(id);
        return (
          '<details id="section-' +
          id +
          '" ' +
          (opened.includes(id) ? "open" : "") +
          "><summary>" +
          icon(symbol) +
          title +
          (multiple ? '<span class="count">' + r[id].length + "</span>" : "") +
          '<span class="spacer"></span>' +
          icon("chevron-down") +
          "</summary>" +
          content +
          "</details>"
        );
      })
      .join("") +
    '<button class="new" id="new">' +
    icon("file-plus-2") +
    "Start a new resume</button>";
  $("#new").onclick = newResume;
  $("#posting").value = r.posting;
  counts();
}
function counts() {
  all("[data-count]").forEach(
    (x) =>
      (x.textContent =
        (read(x.dataset.count).trim().match(/\S+/g) || []).length + " words"),
  );
}
const opened = () => Array.from(all("details[open]"), (e) => e.id.slice(8));
$("#edit").oninput = (e) => {
  if (e.target.dataset.path) {
    write(e.target.dataset.path, e.target.value);
    counts();
    if (/\.(role|degree)$/.test(e.target.dataset.path))
      e.target.closest(".entry").querySelector("b").textContent =
        e.target.value || "Untitled";
  }
};
$("#edit").onclick = (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const { rewrite, add, remove } = btn.dataset;
  if (rewrite) return review(rewrite);
  if (add) {
    r[add].push(
      Object.fromEntries(Object.keys(groups[add][2]).map((k) => [k, ""])),
    );
    save();
    render(opened());
    document
      .querySelector("#section-" + add + " .entry:last-of-type input")
      .focus();
  }
  if (remove) {
    const [id, i] = remove.split(".");
    if (confirm("Remove this entry from your resume?")) {
      r[id].splice(i, 1);
      save();
      render(opened());
    }
  }
};
function tab(name) {
  for (const btn of all("[data-tab]")) {
    const active = btn.dataset.tab === name;
    btn.setAttribute("aria-pressed", active);
    $("#" + btn.dataset.tab).hidden = !active;
  }
  $("#content").scrollTop = 0;
  if (name === "ats") audit();
}
all("[data-tab]").forEach((btn) => (btn.onclick = () => tab(btn.dataset.tab)));
function go(id) {
  tab("edit");
  const section = $("#section-" + id);
  section.open = true;
  section.scrollIntoView({ block: "start" });
  section
    .querySelector("input,textarea,button")
    ?.focus({ preventScroll: true });
}
function newResume() {
  if (
    confirm(
      "Replace this resume and job description with a blank one? This clears the saved copy on this device.",
    )
  ) {
    r = blank();
    matched = false;
    $("#results").replaceChildren();
    save();
    render();
    modal.close();
    go("personal");
  }
}
$("#rename").onclick = () => {
  open(
    "Resume settings",
    '<label>Resume name<input id="name" maxlength="70" value="' +
      escape(r.name) +
      '"></label><p>This resume and job description are saved in this browser. Anyone using this browser profile can see them.</p><div class="actions"><button class="primary" id="update">Save name</button><button id="reset">Start a new resume</button></div>',
  );
  $("#update").onclick = () => {
    r.name = $("#name").value.trim() || "Untitled resume";
    save();
    modal.close();
  };
  $("#reset").onclick = newResume;
};
$("#posting").oninput = (e) => {
  r.posting = e.target.value;
  matched = false;
  $("#results").replaceChildren();
  save();
};
function analyze() {
  const { found, missing } = compare(r);
  const total = found.length + missing.length;
  const tags = (arr) =>
    arr.map((t) => "<span>" + escape(t) + "</span>").join("");
  $("#results").innerHTML = total
    ? "<h3>" +
      found.length +
      " of " +
      total +
      ' terms matched</h3><p>Based on frequent words in the posting. This is a keyword comparison, not an ATS score.</p><b>Missing terms</b><div class="tags">' +
      (tags(missing) || "None") +
      '</div><b>Already included</b><div class="tags good">' +
      (tags(found) || "None") +
      '</div><button class="outline" id="skillsLink">Edit skills ' +
      icon("arrow-right") +
      "</button>"
    : "<p>Enter a job description with specific skills or requirements.</p>";
  if (total) $("#skillsLink").onclick = () => go("skills");
}
$("#match").onclick = () => {
  matched = true;
  analyze();
};
$("#aiMatch").onclick = () => review("job");
function audit() {
  const list = checks(r);
  $("#ats").innerHTML =
    "<h2>ATS readiness</h2><p>These checks help make your resume easier to parse. Employers use different systems, so passing them cannot guarantee selection.</p><h3>" +
    list.filter((x) => x[1]).length +
    " of " +
    list.length +
    " checks passed</h3>" +
    list
      .map(
        ([label, pass, hint, id]) =>
          '<button class="audit ' +
          (pass ? "pass" : "") +
          '" data-go="' +
          id +
          '">' +
          icon(pass ? "circle-check" : "circle-alert") +
          "<span>" +
          label +
          "<small>" +
          (pass && label !== "Readable layout" ? "Passed" : hint) +
          "</small></span>" +
          icon("arrow-right") +
          "</button>",
      )
      .join("") +
    '<button class="outline" id="returnJob">Check job keywords</button>';
  all("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go)));
  $("#returnJob").onclick = () => tab("job");
}
$("#settings").onclick = () => settings();
function settings(after) {
  open(
    "AI settings",
    '<p>Connect your own provider. Requests go directly from this tab to the chosen provider and may incur usage charges. Keys stay in memory until you disconnect or reload.</p><label>Provider<select id="provider"><option>OpenAI</option><option>Claude</option><option>Local</option></select></label><label id="urlLabel">OpenAI-compatible chat completions URL<input id="url"></label><label>Model ID<input id="model"></label><label><span id="keyLabel">API key</span><input id="secret" autocomplete="off" type="password"></label><p id="hint"></p><div class="actions"><button id="connect" class="primary">Use provider</button><button id="disconnect">Disconnect</button></div>',
  );
  const provider = $("#provider");
  provider.value = config?.provider || "OpenAI";
  function fill() {
    const local = provider.value === "Local";
    const initial =
      provider.value === config?.provider ? config : defaults[provider.value];
    $("#urlLabel").hidden = !local;
    $("#url").value = local ? initial.endpoint : "";
    $("#model").value = initial.model;
    $("#secret").value = initial.key || "";
    $("#keyLabel").textContent = "API key" + (local ? " (optional)" : "");
    $("#hint").textContent = local
      ? "Run Ollama or LM Studio on this device. Allow this site’s origin in your server’s CORS settings."
      : "Use only a personal, limited key on a trusted device. Your browser and its extensions can access it.";
  }
  provider.onchange = fill;
  fill();
  $("#disconnect").hidden = !config;
  $("#disconnect").onclick = () => {
    config = null;
    modal.close();
    toast("Provider disconnected");
  };
  $("#connect").onclick = () => {
    const key = $("#secret").value.trim(),
      model = $("#model").value.trim();
    if (!model || (!key && provider.value !== "Local"))
      return ($("#hint").textContent = "Enter the model ID and API key.");
    try {
      const endpoint =
        provider.value === "Local"
          ? localURL($("#url").value)
          : defaults[provider.value].endpoint;
      config = { provider: provider.value, key, model, endpoint };
      if (after) after();
      else {
        modal.close();
        toast(config.provider + " selected for this tab");
      }
    } catch {
      $("#hint").textContent = "Enter a valid localhost or 127.0.0.1 URL.";
    }
  };
}
function review(path) {
  const job = path === "job";
  if (job && !r.posting.trim()) {
    toast("Paste a job description first.");
    return;
  }
  if (!job && !read(path).trim()) {
    toast("Add some text to improve first.");
    return;
  }
  if (!config) return settings(() => review(path));
  const original = job ? "" : read(path);
  const data = job
    ? { resume: professional(r), posting: r.posting }
    : { text: original };
  open(
    job ? "Review this position" : "Improve writing",
    "<p>Send the text below to " +
      escape(config.provider) +
      " · " +
      escape(config.model) +
      "? Review it for personal information first.</p>" +
      (job
        ? ""
        : '<label>Writing goal<select id="goal"><option>Fix grammar and clarity</option><option>Make more concise</option><option>Emphasize impact with action verbs</option><option>Tailor to job description</option></select></label>') +
      '<pre></pre><p id="message" role="status"></p><button id="send" class="primary">' +
      icon("sparkles") +
      "Generate suggestion</button>",
  );
  function payload() {
    if (!job) {
      if ($("#goal").selectedIndex === 3) data.posting = r.posting;
      else delete data.posting;
    }
    $("pre").textContent = job
      ? JSON.stringify(data, null, 2).replaceAll("\\n", "\n")
      : original +
        ("posting" in data ? "\n\nJob description\n" + r.posting : "");
  }
  payload();
  if (!job) $("#goal").onchange = payload;
  $("#send").onclick = async () => {
    if ("posting" in data && !r.posting.trim())
      return ($("#message").textContent =
        "Add a job description in Job match first.");
    const instruction = job
      ? "Identify required vs preferred qualifications, matching evidence, missing skills and 3 concrete truthful improvements to this resume for the posting. Include ATS wording advice. No score. Under 250 words."
      : $("#goal").value +
        ". Return only the revised " +
        (path === "summary"
          ? "summary in one paragraph."
          : "achievements, one per line without bullet markers.") +
        " Keep all names, dates and numbers unchanged.";
    const controller = (request = new AbortController());
    const timer = setTimeout(() => controller.abort(), 90000);
    $("#send").disabled = true;
    if (!job) $("#goal").disabled = true;
    $("#message").textContent = "Waiting for " + config.provider + "…";
    try {
      const result = await ask(config, instruction, data, controller.signal);
      if (!modal.open || controller !== request) return;
      if (job) {
        open(
          "Position analysis",
          '<div class="answer"></div><button id="tailor" class="ai">Tailor summary</button>',
        );
        $(".answer").textContent = result;
        $("#tailor").onclick = () => {
          if (!r.summary.trim()) {
            modal.close();
            go("summary");
            return;
          }
          review("summary");
          $("#goal").selectedIndex = 3;
          $("#goal").onchange();
        };
      } else {
        open(
          "Review suggestion",
          '<b>Original</b><pre></pre><label>Suggested text<textarea rows="7"></textarea></label><p>Check every fact before applying.</p><div class="actions"><button class="primary" id="apply">Apply change</button><button id="reject">Discard</button></div>',
        );
        $("pre").textContent = original;
        $("#body textarea").value = result;
        $("#apply").onclick = () => {
          const value = $("#body textarea").value.trim();
          if (!value) return;
          write(path, value);
          render(opened());
          modal.close();
          toast("Suggestion applied");
        };
        $("#reject").onclick = () => modal.close();
      }
    } catch (error) {
      if (!modal.open || request !== controller) return;
      $("#message").textContent = controller.signal.aborted
        ? "Request timed out. Try again."
        : error.message;
      $("#send").disabled = false;
      if (!job) $("#goal").disabled = false;
    } finally {
      clearTimeout(timer);
    }
  };
}
render();
tab("edit");
save();
document.fonts.ready.then(() => preview(r));
