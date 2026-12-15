import { dashboard, keywordChanges } from "./dashboard.js";
import { extract } from "./documents.js";
import { parseResume, modelResume, schemas } from "./import.js";
import { blank, example, professional, scores, compare } from "./resume.js";
import { defaults, ask, localURL, localModels } from "./ai.js";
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
  $("#scores").innerHTML = dashboard(r);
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
function read(path, source = r) {
  return path.split(".").reduce((v, k) => v[k], source);
}
function write(path, value) {
  const parts = path.split("."),
    last = parts.pop();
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
  $("#overview").hidden = name !== "edit";
  if (name === "ats") audit();
  if (name === "job" && r.original && r.posting.trim()) {
    matched = true;
    analyze();
  }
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
  const changes = keywordChanges(r);
  if (changes) {
    const p = document.createElement("p");
    p.className = "changes";
    p.textContent = changes;
    $("#results").prepend(p);
  }
  if (total) $("#skillsLink").onclick = () => go("skills");
}
$("#match").onclick = () => {
  matched = true;
  analyze();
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
    '<button class="outline" id="returnJob">Check job keywords</button>';
  all("[data-go]").forEach((b) => (b.onclick = () => go(b.dataset.go)));
  $("#returnJob").onclick = () => tab("job");
}
$("#settings").onclick = () => settings();
function settings(after) {
  open(
    "AI settings",
    '<p>Connect your own provider. Requests go directly from this tab to the chosen provider and may incur usage charges. Keys stay in memory until you disconnect or reload.</p><label>Provider<select id="provider"><option>OpenAI</option><option>Claude</option><option>Local</option></select></label><label id="urlLabel">OpenAI-compatible chat completions URL<input id="url"></label><label>Model ID<input id="model"></label><label><span id="keyLabel">API key</span><input id="secret" autocomplete="off" type="password"></label><div id="localTools" hidden>      <button class="outline" id="testLocal">Test connection</button>      <p id="localStatus" role="status"></p>      <label hidden id="available">Available models<select id="installed"></select></label>      <details id="setup"><summary>Set up Ollama</summary>      <p>Run Ollama on the computer where you opened Folio. Keep it bound to loopback. Allow local network access for this site if your browser asks.</p>      <p>Only allow a site you trust. Pages on that origin can call your local models. Add this origin to OLLAMA_ORIGINS and restart Ollama. Preserve existing trusted origins with commas.</p>      <pre id="origin"></pre>      <label>Ollama installation<select id="platform"><option>macOS app</option><option>Windows app</option><option>Linux systemd</option><option>Docker</option></select></label>      <p id="steps"></p><pre id="command"></pre>      <p>After restarting, test the connection and select an installed model. If none are listed, install a model in Ollama first.</p></details></div><p id="hint"></p><div class="actions"><button id="connect" class="primary">Use provider</button><button id="disconnect">Disconnect</button></div>',
  );
  const provider = $("#provider");
  provider.value = config?.provider || "OpenAI";
  const tools = $("#localTools"),
    status = $("#localStatus"),
    test = $("#testLocal"),
    installed = $("#installed");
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
  let check;
  function resetCheck() {
    check?.abort();
    check = null;
    test.disabled = false;
    $("#available").hidden = true;
    installed.replaceChildren();
    status.textContent = "Checks the model list without sending résumé data.";
  }
  $("#url").oninput = $("#secret").oninput = resetCheck;
  installed.onchange = () => {
    if (installed.value) $("#model").value = installed.value;
  };
  test.onclick = async () => {
    resetCheck();
    const controller = (check = request = new AbortController());
    const timer = setTimeout(() => controller.abort(), 15000);
    test.disabled = true;
    status.textContent = "Checking local models…";
    try {
      const ids = await localModels(
        $("#url").value.trim(),
        $("#secret").value.trim(),
        controller.signal,
      );
      if (check !== controller || !tools.isConnected) return;
      status.textContent = ids.length
        ? "Connected. Choose a model or enter its ID."
        : "Connected, but the server listed no models. Install a model and try again.";
      if (ids.length) {
        const model = $("#model");
        installed.add(new Option("Choose a model", ""));
        for (const id of ids) installed.add(new Option(id, id));
        const match =
          ids.find((id) => id === model.value) ||
          ids.find((id) => id === model.value + ":latest");
        if (match) {
          installed.value = match;
          model.value = match;
        } else if (model.value === defaults.Local.model) model.value = "";
        $("#available").hidden = false;
        $("#setup").open = false;
      }
    } catch (error) {
      if (check !== controller || !tools.isConnected) return;
      status.textContent = error.message;
      $("#setup").open = true;
    } finally {
      clearTimeout(timer);
      if (check === controller) test.disabled = false;
    }
  };
  $("#model").oninput = () => {
    installed.value = $("#model").value;
  };
  function fill() {
    resetCheck();
    const local = provider.value === "Local";
    const initial =
      provider.value === config?.provider ? config : defaults[provider.value];
    tools.hidden = $("#urlLabel").hidden = !local;
    $("#url").value = local ? initial.endpoint : "";
    $("#model").value = initial.model;
    $("#secret").value = initial.key || "";
    $("#keyLabel").textContent = "API key" + (local ? " (optional)" : "");
    $("#hint").textContent = local
      ? "Ollama or LM Studio on this device. A server base URL or full chat completions URL works."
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
      return ($("#hint").textContent =
        provider.value === "Local"
          ? "Choose or enter a model ID."
          : "Enter the model ID and API key.");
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
function review(path, draft) {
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
  if (!config) return settings(() => review(path));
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
        ? ""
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
    <pre></pre><p id="message" role="status"></p>
    <button id="send" class="primary">${icon("sparkles")}Generate suggestion</button>`,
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
      ? { text: original, posting: r.posting }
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
      ? "Identify required vs preferred qualifications, matching evidence, missing skills and 3 concrete truthful improvements to this resume for the posting. Include ATS wording advice. No score. Under 250 words."
      : adding
        ? "Turn the responsibility into one concise resume bullet starting with an action verb. Use only facts in the responsibility. Use the job posting only to prioritize relevant details and choose equivalent terminology. Never infer duties, tools, frequency, leadership or results from the posting. Return one line without a bullet marker or explanation."
        : goal.selectedOptions[0].textContent.trim() +
          ". Return only the revised " +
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
    };
    $("#send").disabled = true;
    if (goal) goal.disabled = true;
    if (adding) notes.disabled = target.disabled = true;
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
          $("#goal").value = "tailor";
          $("#goal").onchange();
        };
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
render();
tab("edit");
save();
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
  const draft = parseResume(text);
  if (draft.experience.length + draft.education.length > 100) {
    $("#status").textContent =
      "Too many entries detected. Paste a shorter version to review.";
    return;
  }
  draft.posting = r.posting;
  draft.template = r.template;
  draft.name =
    file?.name.replace(/\.[^.]+$/, "").slice(0, 70) ||
    draft.full ||
    "Imported résumé";
  showDraft({ draft, text, file, ocr, force });
}

function showDraft(state) {
  const { draft, text, file, ocr, force } = state;
  open(
    "Review import",
    `
    <p>${ocr ? "English OCR used. Check names and numbers carefully. " : ""}Verify all fields, especially employer, role and dates. Amber highlights empty fields and fields that need extra review. Only the fields below will be saved.</p>
    <div id="estimate"></div>
    <details id="source"><summary>Extracted text</summary><pre>${escape(text)}</pre></details>
    <div class="actions">
      <button id="assist" class="ai">${icon("sparkles")} Extract with AI</button>
      ${file && /\.pdf$/i.test(file.name) && !force ? '<button id="ocr">Retry with OCR</button>' : ""}
    </div>
    <div id="draft"></div>
    <p>Confirming replaces this browser’s saved résumé and original scores. Your template and job description stay the same.</p>
    <div class="actions"><button id="confirmImport" class="primary">Replace résumé</button><button id="cancelImport">Cancel</button></div>`,
  );
  function estimate() {
    const { ats, match } = scores(draft);
    $("#estimate").textContent =
      "Estimated ATS readiness " +
      ats +
      "/100" +
      (match === null ? "" : " · Job match " + match + "%");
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
    r = { ...draft, original: structuredClone(content) };
    matched = false;
    $("#results").replaceChildren();
    render();
    save();
    tab("edit");
    modal.close();
    if ($("#saved").textContent !== "Save failed")
      toast("Résumé imported. Original scores saved.");
  };
  if ($("#ocr"))
    $("#ocr").onclick = () => {
      pickDocument();
      loadFile(file, true);
    };
  $("#assist").onclick = () => assist(state);
}

function assist(state) {
  if (!config) return settings(() => assist(state));
  open(
    "Extract with AI",
    `
    <p>Send the full text below, including contact details, to ${escape(config.provider)} · ${escape(config.model)}? This may incur charges. A successful extraction replaces your review fields. Your saved résumé stays unchanged.</p>
    <pre>${escape(state.text)}</pre>
    <p id="message" role="status"></p>
    <div class="actions"><button id="sendImport" class="primary">Send and extract</button><button id="back">Back to review</button></div>`,
  );
  $("#back").onclick = () => {
    request?.abort();
    showDraft(state);
  };
  $("#sendImport").onclick = async () => {
    const controller = (request = new AbortController());
    const timer = setTimeout(() => controller.abort(), 90000);
    $("#sendImport").disabled = true;
    $("#message").textContent = "Matching fields…";
    try {
      const output = await ask(
        config,
        "Return only valid JSON. Copy exact text without rewriting. Use empty strings or arrays for missing data. Put each achievement on a separate line in description. Use this shape: " +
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
          }),
        { text: state.text },
        controller.signal,
      );
      if (controller.signal.aborted || request !== controller) return;
      const { name, template, posting } = state.draft;
      state.draft = {
        ...modelResume(output, state.text),
        name,
        template,
        posting,
      };
      showDraft(state);
    } catch (err) {
      if (!modal.open || request !== controller || !$("#sendImport")) return;
      $("#message").textContent =
        err instanceof SyntaxError
          ? "Invalid model response. Try again or review the local extraction."
          : err.message;
      $("#sendImport").disabled = false;
    } finally {
      clearTimeout(timer);
    }
  };
}
