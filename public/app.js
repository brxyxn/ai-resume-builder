import { reorderable } from "./reorder.js";
import { workspaceTour } from "./tour.js";
import { newLibrary } from "./library.js";
import { libraryUI } from "./library-ui.js";
import { onboarding } from "./onboarding.js";
import { privacy } from "./privacy.js";
import { gallery, arrange } from "./gallery.js";
import {
  current,
  orderFor,
  heading,
  extras,
  hints,
  labels,
  templateFields,
} from "./layouts.js";
import {
  jobInstruction,
  moveEntry,
  parseReview,
  renderReview,
  recommendation,
  postingChanged,
  target as reviewTarget,
  outdated,
  progress,
} from "./job.js";
import { modelPicker } from "./model-picker.js";
import { dashboard } from "./dashboard.js";
import { extract } from "./documents.js";
import {
  parseResume,
  modelResume,
  schemas,
  extractionInstruction,
  resumeParts,
  combineParts,
} from "./import.js";
import { blank, professional, scores } from "./resume.js";
import { defaults, ask, localURL, discoverModels } from "./ai.js";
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
let r = blank();
let library = newLibrary(r);
let config, toastTimer, request;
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
  const base = library?.active === 0;
  $("#rename span").textContent = base ? "Base profile" : r.name;
  $("#baseNote").hidden = !base;
  document.title = "Folio — Resume builder";
  $("#template").value = r.template;
  $("#layoutName").textContent = current(r).name;
  preview(r);
  $("#scores").innerHTML = dashboard(r);
  updateReviewStatus();
}
function save() {
  persist();
  refresh();
}
$("#template").onchange = (e) => {
  r.template = e.target.value;
  tour.action();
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
    !document.querySelector("dialog[open]") &&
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
  skills: ["Skills", "shapes", { skills: "Skills" }],
};
function read(path, source = r) {
  return path.split(".").reduce((v, k) => v[k], source);
}
function write(path, value) {
  const parts = path.split("."),
    last = parts.pop();
  if (parts[0] === "sections") {
    const key = parts[1];
    r.sections ??= {};
    r.sections[key] ??= { title: labels[key], body: "" };
  }
  parts.reduce((v, k) => v[k], r)[last] = value;
  save();
}
function fields(group, index, source = r) {
  const prefix = index === undefined ? "" : group + "." + index + ".";
  const html = Object.entries(groups[group][2])
    .map(([id, label]) => {
      const path = prefix + id;
      const value = escape(read(path, source));
      if (["description", "summary", "skills"].includes(id)) {
        const helpId = source === r ? "skills-help" : "draft-skills-help";
        const ai =
          id === "skills" || source !== r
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
          (id === "skills"
            ? `" aria-describedby="${helpId}" placeholder="Programming: JavaScript, Python, Go\nFrameworks: React, Next.js\nCloud: AWS, Docker">`
            : '" placeholder="Write here…">') +
          value +
          "</textarea>" +
          (id === "skills"
            ? `<div class="feedback" id="${helpId}">Enter one category per line. The label and its first colon will appear in bold.</div>`
            : "") +
          '<div class="row feedback"><span data-count="' +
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
  $("#edit").innerHTML = ["personal", ...orderFor(r)]
    .map((id) => {
      if (extras.includes(id)) {
        const data = r.sections?.[id] ?? { title: labels[id], body: "" };
        return `<details id="section-${id}" ${opened.includes(id) ? "open" : ""}><summary>${icon("align-left")}<span class="spacer">${escape(heading(r, id))}</span>${icon("chevron-down")}</summary>
        <label>Section name<input maxlength="65" data-path="sections.${id}.title" value="${escape(data.title)}"></label>
        <label>${labels[id]} entries<textarea rows="5" data-path="sections.${id}.body" placeholder="${escape(hints[id])}">${escape(data.body)}</textarea></label>
        <p>Use a new line for each entry. Write a heading and date separated by “ | ” or start a bullet with “- ”.</p>
        <button data-drop="${id}" class="removeSection">Remove section</button></details>`;
      }
      const [title, symbol] = groups[id];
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
    .join("");
  for (const id of ["experience", "education"]) {
    const root = $("#section-" + id);
    reorderable(root, [...root.querySelectorAll(".entry")], (from, to) => {
      moveEntry(r, id, from, to);
      updateLayout();
    });
  }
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
const opened = () =>
  Array.from(all("#edit details[open]"), (e) => e.id.slice(8));
$("#edit").oninput = (e) => {
  if (e.target.dataset.path) {
    write(e.target.dataset.path, e.target.value);
    counts();
    if (
      e.target.dataset.path.startsWith("sections.") &&
      e.target.dataset.path.endsWith(".title")
    ) {
      const key = e.target.dataset.path.split(".")[1];
      e.target.closest("details").querySelector("summary .spacer").textContent =
        heading(r, key);
    }
    if (/\.(role|degree)$/.test(e.target.dataset.path)) {
      const entry = e.target.closest(".entry");
      const title = e.target.value || "Untitled";
      entry.querySelector("b").textContent = title;
      entry.querySelector(".grip")?.setAttribute("aria-label", "Move " + title);
    }
  }
};
$("#edit").onclick = (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const { rewrite, add, remove } = btn.dataset;
  const key = btn.dataset.drop;
  if (key && confirm("Remove this section and all its entries?")) {
    delete r.sections?.[key];
    const layout = current(r);
    if (templateFields(r).includes(key)) {
      r.hiddenFields ??= {};
      (r.hiddenFields[layout.id] ??= []).push(key);
    }
    for (const id in r.orders)
      r.orders[id] = r.orders[id].filter((k) => k !== key);
    save();
    render(opened());
    $("#sections").focus();
    return;
  }
  if (rewrite) {
    review(rewrite);
    if (modal.open) tour.action();
    return;
  }
  if (add) {
    tour.action();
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
function displayTab(name) {
  for (const btn of all("[data-tab]")) {
    const active = btn.dataset.tab === name;
    btn.setAttribute("aria-pressed", active);
    $("#" + btn.dataset.tab).hidden = !active;
  }
  $("#content").scrollTop = 0;
  $("#overview").hidden = name !== "edit";
}
function tab(name) {
  if (name === "job" && library?.active === 0) return collection.create();
  const changed = $("#" + name).hidden;
  displayTab(name);
  if (changed && name !== "edit") tour.action();
  if (name === "ats") audit();
  if (name === "job") showReview();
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
function updateLayout(key) {
  render(opened());
  save();
  if (key) {
    go(key);
    $("#section-" + key + " input").select();
  }
}
$("#templates").onclick = () =>
  gallery(r, open, () => {
    tour.action();
    const first = templateFields(r)[0];
    render(first ? [first] : ["personal", "summary"]);
    save();
    if (first) {
      const section = $("#section-" + first);
      section.scrollIntoView({ block: "start" });
      section.querySelector("summary").focus({ preventScroll: true });
    } else $("#content").scrollTop = 0;
  });
$("#sections").onclick = () => arrange(r, open, escape, updateLayout);
$("#posting").oninput = (e) => {
  r.posting = e.target.value;
  save();
};
function updateReviewStatus() {
  if (!$("#stale")) return;
  $("#stale").textContent = outdated(r);
  const changed = postingChanged(r);
  for (const button of all(
    "#results [data-action=tailor], #results [data-action=add]",
  ))
    button.disabled = changed;
}
function showReview() {
  $("#results").innerHTML = renderReview(r, escape, icon("chevron-down"));
  updateReviewStatus();
}
$("#results").onclick = (e) => {
  const button = e.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  if (action === "clear") {
    if (confirm("Clear this review and recommendation progress?")) {
      delete r.review;
      showReview();
      save();
      $("#aiMatch").focus();
    }
    return;
  }
  const card = button.closest(".suggestion");
  const rec = r.review.recommendations[card.dataset.index];
  const path = reviewTarget(r, rec);
  if (action === "edit") {
    go(rec.section);
    const input = path && $('#edit [data-path="' + path + '"]');
    if (input) {
      input.focus();
      input.scrollIntoView({ block: "center" });
    }
    return;
  }
  if (action === "add" || action === "tailor") {
    if (path) review(path, { goal: action, recommendation: rec.text });
    return;
  }
  rec.status = action;
  card.innerHTML = recommendation(r, rec, escape);
  $("#progress").textContent = progress(r.review);
  save();
  card.querySelector("button:enabled").focus();
};
$("#aiMatch").onclick = () => review("job");
function audit() {
  const { items: list, ats } = scores(r);
  const before = r.original && scores(r.original);
  $("#ats").innerHTML =
    "<h2>ATS readiness · " +
    ats +
    "/100</h2><p>" +
    (before ? "Original " + before.ats + "/100. " : "") +
    "Seven equally weighted content checks. The original file layout is excluded. These checks help make your resume easier to parse. Employers use different systems, so passing them cannot guarantee selection.</p><h3>" +
    list.filter((x) => x[1]).length +
    " of " +
    list.length +
    " checks passed</h3>" +
    list
      .map(
        ([label, pass, hint, id], i) =>
          '<button class="audit ' +
          (pass ? "pass" : "") +
          '" data-go="' +
          id +
          '">' +
          icon(pass ? "circle-check" : "circle-alert") +
          "<span>" +
          label +
          "<small>" +
          (before && before.items[i][1] !== pass
            ? pass
              ? "Improved · "
              : "Needs attention again · "
            : "") +
          (pass ? "Passed" : hint) +
          "</small></span>" +
          icon("arrow-right") +
          "</button>",
      )
      .join("") +
    '<button class="outline" id="returnJob">Open Job match</button>';
  all("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go)));
  $("#returnJob").onclick = () => tab("job");
}
const preferences = $("#preferencesPanel");
preferences.addEventListener(
  "click",
  (event) => {
    if (
      preferences.hidePopover &&
      preferences.matches(":popover-open") &&
      event.target.closest("button")
    )
      preferences.hidePopover();
  },
  true,
);
$("#settings").onclick = () => settings();
function settings(after, restoreModels = false) {
  open(
    "AI settings",
    `<p>Connect your own provider. Requests go directly from this tab to the chosen provider and may incur usage charges. Keys stay in memory until you disconnect or reload.</p>
    <label>Provider<select id="provider"><option>OpenAI</option><option>Claude</option><option>Local</option></select></label>
    <label id="urlLabel">OpenAI-compatible chat completions URL<input id="url"></label>
    <label><span id="keyLabel">API key</span><input id="secret" autocomplete="off" type="password"></label>
    <button class="outline" id="loadModels">Load models</button>
    <p id="modelStatus" role="status"></p>
    <div hidden id="available">
      <label for="model">Available models</label>
      <input id="model" role="combobox" aria-controls="modelList" aria-expanded="false" aria-autocomplete="list" aria-describedby="modelStatus" autocomplete="off" spellcheck="false" placeholder="Search models…">
      <div id="modelList" role="listbox" aria-label="Available models" hidden></div></div>
    <div id="localTools" hidden><details id="ollamaSetup"><summary>Set up Ollama</summary>
      <p>Run Ollama on the computer where you opened Folio. Keep it bound to loopback. Allow local network access for this site if your browser asks.</p>
      <p>Only allow a site you trust. Pages on that origin can call your local models. Add this origin to OLLAMA_ORIGINS and restart Ollama. Preserve existing trusted origins with commas.</p>
      <pre id="origin"></pre>
      <label>Ollama installation<select id="platform"><option>macOS app</option><option>Windows app</option><option>Linux systemd</option><option>Docker</option></select></label>
      <p id="steps"></p><pre id="command"></pre>
      <p>After restarting, load models and select an installed model. If none are listed, install a model in Ollama first.</p></details></div>
    <p id="hint"></p>
    <div class="actions"><button id="connect" class="primary">Use provider</button><button id="disconnect">Disconnect</button></div>`,
  );
  const provider = $("#provider");
  provider.value = config?.provider || "OpenAI";
  const tools = $("#localTools"),
    status = $("#modelStatus"),
    load = $("#loadModels"),
    picker = modelPicker($("#model"), $("#modelList"), status, $("#connect"));
  const origin = location.origin;
  $("#origin").textContent = origin;
  const platform = $("#platform");
  platform.selectedIndex = /Win/.test(navigator.platform)
    ? 1
    : /Linux/.test(navigator.platform)
      ? 2
      : 0;
  platform.onchange = () => {
    const [steps, command] = [
      [
        "Quit Ollama, run this in Terminal, then reopen the app.",
        'launchctl setenv OLLAMA_ORIGINS "' + origin + '"',
      ],
      [
        "Quit Ollama from the tray, run this in PowerShell, then reopen the app.",
        'setx OLLAMA_ORIGINS "' + origin + '"',
      ],
      [
        "Run sudo systemctl edit ollama.service and add the lines below. Save, then run sudo systemctl daemon-reload and sudo systemctl restart ollama.",
        '[Service]\nEnvironment="OLLAMA_ORIGINS=' + origin + '"',
      ],
      [
        "Set this variable in your Ollama container configuration and recreate the container. Publish port 11434 on 127.0.0.1 only.",
        "OLLAMA_ORIGINS=" + origin,
      ],
    ][platform.selectedIndex];
    $("#steps").textContent = steps;
    $("#command").textContent = command;
  };
  platform.onchange();
  let check, models;
  function resetCheck() {
    check?.abort();
    check = null;
    load.disabled = provider.value !== "Local" && !$("#secret").value.trim();
    $("#available").hidden = true;
    models = [];
    picker.setModels(models);
    status.textContent = load.disabled
      ? "Enter your API key to load models."
      : "Loading models sends no résumé data.";
  }
  $("#url").oninput = $("#secret").oninput = resetCheck;
  load.onclick = async () => {
    resetCheck();
    const controller = (check = request = new AbortController());
    const timer = setTimeout(() => controller.abort(), 15000);
    load.disabled = true;
    status.textContent = "Loading models…";
    try {
      const ids = await discoverModels(
        {
          provider: provider.value,
          endpoint: $("#url").value.trim(),
          key: $("#secret").value.trim(),
        },
        controller.signal,
      );
      if (check !== controller || !tools.isConnected) return;
      if (!ids.length) {
        status.textContent =
          provider.value === "Local"
            ? "No chat models found. Install a chat model and load models again."
            : "No chat models found. Check model access for your API key.";
        return;
      }
      $("#available").hidden = false;
      $("#ollamaSetup").open = false;
      models = ids;
      picker.setModels(models);
    } catch (error) {
      if (check !== controller || !tools.isConnected) return;
      status.textContent = error.message;
      $("#ollamaSetup").open = provider.value === "Local";
    } finally {
      clearTimeout(timer);
      if (check === controller) load.disabled = false;
    }
  };
  function fill() {
    const local = provider.value === "Local";
    const initial =
      provider.value === config?.provider ? config : defaults[provider.value];
    tools.hidden = $("#urlLabel").hidden = !local;
    $("#url").value = local ? initial.endpoint : "";
    $("#secret").value = initial.key || "";
    resetCheck();
    $("#keyLabel").textContent = "API key" + (local ? " (optional)" : "");
    $("#hint").textContent = local
      ? "Ollama or LM Studio on this device. A server base URL or full chat completions URL works."
      : "Use only a personal, limited key on a trusted device. Your browser and its extensions can access it.";
  }
  provider.onchange = fill;
  fill();
  if (restoreModels && config) {
    models = config.models;
    $("#available").hidden = false;
    picker.setModels(models, config.model);
  }
  $("#disconnect").hidden = !config;
  $("#disconnect").onclick = () => {
    config = null;
    modal.close();
    toast("Provider disconnected");
  };
  $("#connect").onclick = () => {
    const key = $("#secret").value.trim(),
      model = picker.value();
    if (!model || (!key && provider.value !== "Local"))
      return (status.textContent = "Load models and choose one from the list.");
    try {
      const endpoint =
        provider.value === "Local"
          ? localURL($("#url").value)
          : defaults[provider.value].endpoint;
      config = { provider: provider.value, key, model, endpoint, models };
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
function review(path, draft) {
  if (library?.active === 0) return collection.create(false);
  const position = path.startsWith("experience.");
  const job = path === "job";
  if (job && !r.posting.trim()) {
    toast("Paste a job description first.");
    return;
  }
  if (!job && !position && !read(path).trim()) {
    toast("Add some text to improve first.");
    return;
  }
  if (!config) return settings(() => review(path, draft));
  const original = job ? "" : read(path);
  const addOnly = position && !original.trim();
  const goals = addOnly
    ? ""
    : `
    <option>Fix grammar, spelling and clarity</option>
    <option>Make more concise and professional</option>
    <option>Emphasize impact with action verbs</option>
    <option value="tailor">Tailor to job description using only supported keywords</option>
    <option>Improve ATS readability with clear, standard terminology</option>`;
  open(
    job ? "Review this position" : "Improve writing",
    `<p>Review the information below before sending it to ${escape(config.provider)} · ${escape(config.model)}.</p>
    ${
      job
        ? "<p>A successful review replaces the previous analysis and progress in this browser. Verify suggestions before making changes.</p>"
        : `<label>Writing goal<select id="goal">${goals}
      ${position ? '<option value="add">Add a responsibility</option>' : ""}
    </select></label>`
    }
    ${
      position
        ? `<div id="responsibility" hidden>
      <label>What did you do?<textarea id="notes" rows="4" placeholder="I took turns being on call, investigated alerts and handed off unresolved issues to the next shift."></textarea></label>
      <label>Job description (optional)<textarea id="target" rows="4" placeholder="Paste the job description to tailor your bullet."></textarea></label>
      <p>Only these two fields are sent. Edits here won’t change Job match.</p>
    </div>`
        : ""
    }
    ${draft?.recommendation ? "<p>Recommendation · " + escape(draft.recommendation) + "</p>" : ""}
    <pre></pre><p id="message" role="status"></p>
    <button id="send" class="primary">${icon("sparkles")}${job ? "Send and review" : "Generate suggestion"}</button>`,
  );
  const goal = $("#goal");
  const notes = $("#notes");
  const target = $("#target");
  if (position) {
    notes.value = draft?.notes ?? "";
    target.value = draft?.target ?? r.posting;
  }
  if (draft) goal.value = draft.goal;
  function payload() {
    if (job) return { resume: professional(r), posting: r.posting };
    if (goal.value === "add") {
      const data = { responsibility: notes.value.trim() };
      if (target.value.trim()) data.posting = target.value.trim();
      return data;
    }
    return goal.value === "tailor"
      ? {
          text: original,
          posting: r.posting,
          recommendation: draft?.recommendation,
        }
      : { text: original };
  }
  function showGoal() {
    const adding = goal?.value === "add";
    if (position) $("#responsibility").hidden = !adding;
    $("#message").textContent = "";
    $("pre").hidden = adding;
    $("pre").textContent = job
      ? JSON.stringify(payload(), null, 2).replaceAll("\\n", "\n")
      : original +
        (goal.value === "tailor" ? "\n\nJob description\n" + r.posting : "");
  }
  showGoal();
  if (goal) goal.onchange = showGoal;
  $("#send").onclick = async function () {
    const data = payload();
    const adding = goal?.value === "add";
    if (adding && !data.responsibility) {
      $("#message").textContent = "Describe your responsibility first.";
      notes.focus();
      return;
    }
    if ("posting" in data && !data.posting.trim())
      return ($("#message").textContent =
        "Add a job description in Job match first.");
    const instruction = job
      ? jobInstruction
      : adding
        ? "Turn the responsibility into one concise resume bullet starting with an action verb. Use only facts in the responsibility. Use the job posting only to prioritize relevant details and choose equivalent terminology. Never infer duties, tools, frequency, leadership or results from the posting. Return one line without a bullet marker or explanation."
        : goal.selectedOptions[0].textContent.trim() +
          ". Treat a recommendation as an editing suggestion only, never evidence. Return only the revised " +
          (path === "summary"
            ? "summary in one paragraph."
            : "achievements, one per line without bullet markers.") +
          " Keep all names, dates and numbers unchanged.";
    const controller = (request = new AbortController());
    const timer = setTimeout(() => controller.abort(), 90000);
    const inputs = {
      goal: goal?.value,
      notes: notes?.value,
      target: target?.value,
      recommendation: draft?.recommendation,
    };
    $("#send").disabled = true;
    if (goal) goal.disabled = true;
    if (adding) notes.disabled = target.disabled = true;
    $("#message").textContent = "Waiting for " + config.provider + "…";
    try {
      const result = await ask(config, instruction, data, controller.signal);
      if (!modal.open || controller !== request) return;
      if (job) {
        r.review = parseReview(result, r);
        showReview();
        save();
        modal.close();
        $("#results").focus();
        $("#results").scrollIntoView({ block: "start" });
      } else {
        open(
          "Review suggestion",
          '<div class="comparison"><div><b>Original</b><pre></pre></div><label>Suggested text<textarea rows="9"></textarea></label></div><p>Verify every claim, qualification and number before accepting.</p><div class="actions"><button class="primary" id="apply">Accept</button><button id="reject">Reject</button><button id="again">Regenerate</button></div>',
        );
        $("pre").textContent = adding ? data.responsibility : original;
        if (adding) {
          $("#heading").textContent = "Review new responsibility";
          $(".comparison b").textContent = "Your notes";
          $("#apply").textContent = "Add to position";
          $("#reject").textContent = "Edit notes";
        }
        $("#body textarea").value = adding
          ? result
              .trim()
              .replace(/^(?:[-*•]|1[.)])\s+/, "")
              .replace(/\s*\n\s*/g, " ")
          : result;
        $("#apply").onclick = () => {
          const value = $("#body textarea").value.trim();
          if (!value) return;
          if (adding && value.includes("\n"))
            return toast("Keep the new bullet on one line.");
          write(
            path,
            adding && original.trim()
              ? original.trimEnd() + "\n" + value
              : value,
          );
          render(opened());
          modal.close();
          toast("Suggestion applied");
        };
        $("#again").onclick = () => {
          review(path, inputs);
          $("#send").click();
        };
        $("#reject").onclick = () =>
          adding ? review(path, inputs) : modal.close();
      }
    } catch (error) {
      if (!modal.open || request !== controller) return;
      $("#message").textContent = controller.signal.aborted
        ? "Request timed out. Try again."
        : error.message;
      $("#send").disabled = false;
      if (goal) goal.disabled = false;
      if (adding) notes.disabled = target.disabled = false;
    } finally {
      clearTimeout(timer);
    }
  };
}
function loadResume(resume) {
  r = resume;
  $("#results").replaceChildren();
  render();
  tab("edit");
  refresh();
}
function openLibrary(next) {
  library = next;
  loadResume(library.documents[library.active]);
}
const collection = libraryUI({
  read: () => library,
  open,
  save,
  icon,
  escape,
  select(index, job) {
    modal.close();
    library.active = index;
    if (document.body.classList.contains("expanded")) togglePreview();
    openLibrary(library);
    persist();
    if (job) {
      tab("job");
      $("#posting").focus();
    }
  },
});
loadResume(r);
const {
  save: persist,
  stored,
  storageDetails,
  chooseStorage,
} = privacy({
  open,
  read: () => library ?? newLibrary(r),
  replace: openLibrary,
  toast,
  disconnect: () => {
    config = null;
    request?.abort();
  },
});
const tour = workspaceTour({ open, displayTab, togglePreview, toast });
const setup = onboarding({
  stored,
  storageDetails,
  chooseStorage,
  configureAI: () => settings(undefined, true),
  read: () => r,
  load(resume) {
    tour.leaveWorkspace();
    library = null;
    loadResume(resume);
  },
  start(resume) {
    openLibrary(newLibrary(resume));
    tour.enterWorkspace();
  },
  open,
  updateLayout,
  icon,
  bindImport,
  assist,
  provider: () => config && config.provider + " · " + config.model,
  cancel: () => request?.abort(),
});
document.fonts.ready.then(() => preview(r));

$("#recommend").onclick = () => tab("ats");
$("#scores").onclick = (e) => {
  const view = e.target.closest("[data-view]")?.dataset.view;
  if (view) tab(view);
};

function pickDocument() {
  open(
    "Import résumé",
    `
    <p>Read a PDF or DOCX on this device. Scanned pages use English OCR. Up to 10 MB and 20 PDF pages.</p>
    <button class="drop" id="choose">${icon("file-plus-2")} Drop a file here or browse</button>
    <input id="file" type="file" hidden accept=".pdf,.docx">
    <label>Or paste résumé text<textarea id="paste" rows="5"></textarea></label>
    <button id="parse" class="primary">Review text</button>
    <p role="status" id="status"></p>`,
  );
  bindImport();
}
function bindImport() {
  $("#choose").onclick = () => $("#file").click();
  $("#file").onchange = (e) => loadFile(e.target.files[0]);
  $("#parse").onclick = () => draftFrom($("#paste").value);
  dropTarget($("#choose"));
}
function dropTarget(node) {
  node.ondragover = (e) => {
    e.preventDefault();
    node.classList.add("over");
  };
  node.ondragleave = () => node.classList.remove("over");
  node.ondrop = (e) => {
    e.preventDefault();
    node.classList.remove("over");
    if (node.id === "import") pickDocument();
    loadFile(e.dataTransfer.files[0]);
  };
}
$("#import").onclick = pickDocument;
dropTarget($("#import"));

async function loadFile(file, force = false) {
  if (!file) return;
  request?.abort();
  const controller = (request = new AbortController());
  const status = $("#status");
  status.textContent = "Reading document…";
  $("#parse").disabled = true;
  try {
    const result = await extract(
      file,
      (msg) => (status.textContent = msg),
      controller.signal,
      force,
    );
    if (!controller.signal.aborted)
      draftFrom(result.text, file, result.ocr, force);
  } catch (error) {
    if (!controller.signal.aborted)
      status.textContent = /^(Use a PDF|Choose a|Document reader)/.test(
        error.message,
      )
        ? error.message
        : "Cannot read this document. Check for damage or password protection, or paste the text.";
  } finally {
    if (!controller.signal.aborted && $("#parse")) {
      $("#parse").disabled = false;
      $("#file").value = "";
    }
  }
}

function draftFrom(text, file, ocr, force) {
  text = text.trim();
  if (!text || text.length > 60000) {
    $("#status").textContent =
      "Use a document with readable text up to 60,000 characters, or paste a shorter version.";
    return;
  }
  const filename = file?.name.replace(/\.[^.]+$/, "").slice(0, 70);
  if ($("#setup #choose"))
    return setup.imported({ text, filename, fileLabel: file?.name, ocr });
  const draft = parseResume(text);
  if (draft.experience.length + draft.education.length > 100) {
    $("#status").textContent =
      "Too many entries detected. Paste a shorter version to review.";
    return;
  }
  draft.posting = r.posting;
  draft.template = r.template;
  draft.name = filename || draft.full || "Imported résumé";
  showDraft({ draft, text, file, ocr, force });
}

function showDraft(state) {
  const { draft, text, file, ocr, force } = state;
  open(
    "Review import",
    `
    <p>${state.partial ? "Partial extraction. Check missing entries against your document. " : ""}${ocr ? "English OCR used. Check names and numbers carefully. " : ""}Verify all fields, especially employer, role and dates. Amber highlights empty fields and fields that need extra review. Only the fields below will be saved.</p>
    <div id="estimate"></div>
    <details id="source"><summary>Extracted text</summary><pre>${escape(text)}</pre></details>
    <div class="actions">
      <button id="assist" class="ai">${icon("sparkles")} Extract with AI</button>
      ${file && /\.pdf$/i.test(file.name) && !force ? '<button id="ocr">Retry with OCR</button>' : ""}
    </div>
    <div id="draft"></div>
    <p>Confirming replaces the current résumé and original scores and clears its job review. Previous extra sections are replaced by the ones shown here. Your template, theme and job description stay the same.</p>
    <div class="actions"><button id="confirmImport" class="primary">Replace résumé</button><button id="cancelImport">Cancel</button></div>`,
  );
  function estimate() {
    const { ats } = scores(draft);
    $("#estimate").textContent = "Estimated ATS readiness " + ats + "/100";
  }
  function draw() {
    $("#draft").innerHTML = Object.entries(groups)
      .map(
        ([key, [label]]) =>
          "<h3>" +
          label +
          "</h3>" +
          (schemas[key]
            ? draft[key]
                .map(
                  (_, i) =>
                    `<div class="draft-entry">
                      <div class="row">
                        <b>${key === "experience" ? "Position" : "Education"} ${i + 1}</b>
                        <button data-delete="${key}.${i}">Remove entry</button>
                      </div>
                      ${fields(key, i, draft)}
                    </div>`,
                )
                .join("") +
              '<button class="outline" data-more="' +
              key +
              '">Add ' +
              (key === "experience" ? "position" : "education") +
              "</button>"
            : fields(key, undefined, draft)),
      )
      .join("");
    for (const [key, section] of Object.entries(draft.sections || {})) {
      $("#draft").insertAdjacentHTML(
        "beforeend",
        `<label>${labels[key]}<textarea rows="4" data-path="sections.${key}.body">${escape(section.body)}</textarea></label>`,
      );
    }
    all("#draft [data-path]").forEach((input) => {
      if (ocr || /\.(company|role|degree|school)$/.test(input.dataset.path)) {
        input.classList.add("verify");
        input.title = "Verify against the extracted text";
      }
      if (input.tagName === "TEXTAREA")
        input.placeholder = "Review or leave blank";
      if (input.id) input.id = "draft-" + input.id;
      input.setAttribute(
        "aria-label",
        input.getAttribute("aria-label") || input.placeholder,
      );
    });
    all("#draft label[for]").forEach(
      (label) => (label.htmlFor = "draft-" + label.htmlFor),
    );
    estimate();
  }
  draw();
  $("#draft").oninput = (e) => {
    const input = e.target;
    input.classList.remove("verify");
    const parts = input.dataset.path.split("."),
      key = parts.pop();
    parts.reduce((obj, k) => obj[k], draft)[key] = input.value;
    estimate();
  };
  $("#draft").onclick = (e) => {
    const { more, delete: remove } = e.target.dataset;
    if (more) draft[more].push({ ...schemas[more] });
    else if (remove) {
      const [key, i] = remove.split(".");
      draft[key].splice(i, 1);
    } else return;
    draw();
  };
  $("#cancelImport").onclick = () => modal.close();
  $("#confirmImport").onclick = () => {
    const { posting, template, name, ...content } = draft;
    r = library.documents[library.active] = {
      ...draft,
      layout: r.layout,
      orders: r.orders,
      original: structuredClone(content),
    };
    $("#results").replaceChildren();
    render();
    save();
    tab("edit");
    modal.close();
    if ($("#saved").textContent !== "Save failed")
      toast("Résumé imported. Original scores available.");
  };
  if ($("#ocr"))
    $("#ocr").onclick = () => {
      pickDocument();
      loadFile(file, true);
    };
  $("#assist").onclick = () => assist(state);
}

function assist(state, acceptProfile, completed = []) {
  const configure = () =>
    settings(() => assist(state, acceptProfile, completed), !!acceptProfile);
  if (!config) return configure();
  const parts = resumeParts(state.text);
  const resume = completed.length > 0;
  open(
    "Extract with AI",
    `
    <p>Send ${resume ? "the remaining parts below, which may include contact details," : "the full text below, including contact details,"} to ${escape(config.provider)} · ${escape(config.model)}? This may incur charges. ${acceptProfile ? "Review the extracted profile before finishing setup." : "A successful extraction replaces your review fields. Your current résumé stays unchanged."}</p>
    <pre>${escape(resume ? parts.slice(completed.length).join("\n") : state.text)}</pre>
    <p id="message" role="status"></p>
    ${parts.length > 1 ? `<p id="splitNote">${resume ? `${completed.length} of ${parts.length} parts complete. Continue with ${parts.length - completed.length} remaining.` : `For smaller models, send ${parts.length} shorter requests in sequence. This may cost more.`} Check entries that span parts.</p>` : ""}
    <div class="actions"><button id="sendImport" class="primary">Send and extract</button>
    <button class="outline" id="splitImport" ${parts.length > 1 ? "" : "hidden"}>Send in ${parts.length} parts</button>
    <button id="partialImport" hidden>Review partial results</button>
    <button id="back">${acceptProfile ? "Back to model selection" : "Back to review"}</button>
    <button id="importOptions" hidden>Back to options</button></div>`,
  );
  function reviewResult(result, partial = false) {
    if (acceptProfile) {
      modal.close();
      acceptProfile(result, partial);
      return;
    }
    const { name, template, posting } = state.draft;
    state.draft = { ...result, name, template, posting };
    state.partial = partial;
    showDraft(state);
  }
  const send = $("#sendImport");
  const split = $("#splitImport");
  const partial = $("#partialImport");
  const message = $("#message");
  const back = $("#back");
  const backLabel = back.textContent;
  const options = $("#importOptions");
  options.hidden = !acceptProfile;
  options.onclick = () => modal.close();
  back.onclick = () => {
    const running = send.disabled;
    request?.abort();
    if (acceptProfile) return running ? modal.close() : configure();
    showDraft(state);
  };
  if (resume) {
    send.hidden = true;
    split.textContent = `Continue from part ${completed.length + 1}`;
    partial.hidden = false;
  }
  send.onclick = () => run([state.text]);
  split.onclick = () => run(parts);
  partial.onclick = () => reviewResult(combineParts(completed), true);

  async function run(inputs) {
    send.disabled = split.disabled = options.disabled = true;
    partial.hidden = true;
    back.textContent = "Cancel";
    const multiple = inputs.length > 1;
    while (completed.length < inputs.length) {
      const index = completed.length;
      const text = inputs[index];
      message.textContent = multiple
        ? `Extracting part ${index + 1} of ${inputs.length}…`
        : "Matching fields…";
      const controller = (request = new AbortController());
      const timer = setTimeout(
        () => controller.abort(),
        config.provider === "Local" ? 300000 : 90000,
      );
      const active = () =>
        modal.open && send.isConnected && request === controller;
      try {
        const instruction = multiple
          ? extractionInstruction +
            " This is one fragment. Omit missing keys and empty values. Only extract personal details if explicitly identified in this fragment."
          : extractionInstruction;
        const output = await ask(
          config,
          instruction,
          { text },
          controller.signal,
        );
        if (!active()) return;
        controller.signal.throwIfAborted();
        completed.push(modelResume(output, text));
      } catch (err) {
        if (!active()) return;
        const reason = controller.signal.aborted
          ? "Extraction timed out. Retry or go back to use local extraction."
          : err instanceof SyntaxError
            ? "Invalid model response. Try again or review the local extraction."
            : err.message;
        message.textContent = multiple
          ? `Part ${index + 1} of ${inputs.length} failed. ${reason} ${index} completed. Retry resumes here.`
          : reason;
        send.disabled = split.disabled = options.disabled = false;
        if (multiple) {
          send.hidden = index > 0;
          split.textContent = `Retry from part ${index + 1}`;
          partial.hidden = !index;
        } else send.textContent = "Retry extraction";
        back.textContent = backLabel;
        return;
      } finally {
        clearTimeout(timer);
      }
    }
    reviewResult(multiple ? combineParts(completed) : completed[0]);
  }
}
