import { storageLabels } from "./privacy.js";
import { blank, example, scores } from "./resume.js";
import { layouts, current } from "./layouts.js";
import { parseResume } from "./import.js";
import { gallery } from "./gallery.js";

const $ = (selector) => document.querySelector(selector);
const steps = ["Résumé/CV", "Profile", "Preferences", "Done"];

export function onboarding({
  stored,
  storageDetails,
  chooseStorage,
  configureAI,
  read,
  load,
  start,
  open,
  updateLayout,
  icon,
  bindImport,
  assist,
  provider,
  cancel,
}) {
  const setup = $("#setup");
  const welcomeTitle = $("#setup h1").textContent;
  const introduction = $("#setup p").textContent.trim();
  setup.replaceChildren();
  const editor = $("#edit");
  const banner = $("#demoBanner");
  let source, stage, ocr, method;

  function screen(index, title, subtitle, body) {
    if (setup.contains(editor)) $("#overview").after(editor);
    setup.innerHTML = `
      <ol aria-label="Setup progress">${steps
        .map(
          (label, i) =>
            `<li ${i === index ? 'aria-current="step"' : ""}>${i < index ? icon("check") : ""}${label}</li>`,
        )
        .join("")}</ol>
      <section class="setupCard">
        <h1 tabindex="-1"></h1><p>${subtitle}</p>
        ${body}
      </section>`;
    const heading = $("#setup h1");
    heading.textContent = title;
    heading.focus({ preventScroll: true });
    setup.scrollTop = 0;
  }

  function enter(demo = false) {
    cancel();
    if (setup.contains(editor)) $("#overview").after(editor);
    setup.replaceChildren();
    source = null;
    document.body.classList.remove("settingUp", "expanded");
    banner.hidden = !demo;
    $("#storage").disabled = demo;
    $("#import").hidden = demo;
    start(demo ? structuredClone(example) : read());
    $("#rename").focus();
  }

  function welcome() {
    cancel();
    banner.hidden = true;
    $("#storage").disabled = false;
    $("#import").hidden = false;
    document.body.classList.add("settingUp");
    source = stage = ocr = null;
    load(blank());
    screen(
      0,
      welcomeTitle,
      introduction,
      `
      <button class="drop" id="choose">
        ${icon("file-plus-2")}<strong>Drop your résumé here or <u>browse files</u></strong>
        <small>PDF or DOCX · Up to 10 MB · Up to 20 PDF pages</small>
      </button>
      <input id="file" type="file" hidden accept=".pdf,.docx">
      <div id="status" role="status"></div>
      <details><summary>${icon("file-text")}Paste résumé text ${icon("chevron-down")}</summary>
        <label>Résumé text<textarea id="paste" rows="5"></textarea></label>
        <button class="primary" id="parse">Continue</button>
      </details>
      <div class="setupActions">
        <button id="scratch" class="outline">Start from scratch</button>
        <button id="demo">Explore the demo ${icon("arrow-right")}</button>
      </div>
      <small class="localNote">${icon("lock-keyhole")} Your document is read on this device. No account required.</small>`,
    );
    bindImport();
    $("#scratch").onclick = () => {
      cancel();
      profile();
    };
    $("#demo").onclick = () => enter(true);
  }

  function imported({ text, filename, fileLabel, ocr: scanned }) {
    source = text;
    ocr = scanned;
    screen(
      0,
      "How should we build your profile?",
      "Choose how to fill your profile. You’ll review the details in the next step.",
      `
      <details class="sourcePreview"><summary>${icon("file-text")}<span></span>${icon("chevron-down")}</summary>
        <pre></pre></details>
      <button class="extractChoice" id="buildAI">
        ${icon("sparkles")}
        <span><strong>Build with AI</strong><small>Recommended for projects, research and other specialized sections.</small></span>
        ${icon("arrow-right")}
      </button>
      <button class="extractChoice" id="buildLocal">
        ${icon("lock-keyhole")}
        <span><strong>Use local extraction</strong><small>Fill standard fields on this device. No API key required.</small></span>
        ${icon("arrow-right")}
      </button>
      <div id="status" role="status"></div>
      <button id="replaceSource">Replace résumé</button>
      <small class="localNote">${icon("lock-keyhole")} Your text stays on this device until you confirm sending it to a model.</small>`,
    );
    $(".sourcePreview span").textContent =
      (fileLabel || "Pasted résumé") + (ocr ? " · OCR" : "") + " · View text";
    $(".sourcePreview pre").textContent = text;
    function accept(draft, extraction) {
      method = extraction;
      draft.name = filename || draft.full || "Imported résumé";
      load({ ...draft, original: structuredClone(draft) });
      profile();
    }
    $("#buildAI").onclick = () =>
      assist({ text }, (draft, partial) =>
        accept(
          draft,
          partial
            ? "Partial AI extraction · Check for missing entries"
            : "AI extraction",
        ),
      );
    $("#buildLocal").onclick = () => {
      const draft = parseResume(text);
      if (draft.experience.length + draft.education.length > 100) {
        $("#status").textContent =
          "Too many entries detected. Try AI or paste a shorter version.";
        return;
      }
      accept(draft, "Local extraction");
    };
    $("#replaceSource").onclick = welcome;
  }

  function navigation(back, next, label = "Continue") {
    const actions = document.createElement("div");
    actions.className = "setupActions";
    actions.innerHTML = `<button id="setupBack">Back</button>
      <button class="primary" id="setupNext">${label} ${icon("arrow-right")}</button>`;
    $(".setupCard").append(actions);
    $("#setupBack").onclick = back;
    $("#setupNext").onclick = next;
  }

  function templates() {
    gallery(
      read(),
      open,
      () => {
        updateLayout();
        profile();
      },
      stage || "All stages",
      true,
    );
  }

  function profile() {
    const resume = read();
    screen(
      1,
      "Your profile",
      source
        ? method +
            (ocr ? " with OCR" : "") +
            " · Check the highlighted fields against your document, especially names and dates."
        : "Add what you know. You can finish any section in the editor.",
      `
      ${source ? "<details><summary>Extracted text</summary><pre></pre></details>" : ""}
      <label>Where are you in your career?
        <select id="career"><option value="">Choose a stage (optional)</option></select>
      </label>
      <p>Select a recommended template inspired by MIT résumé samples. Each layout highlights the education, experience or research most relevant to your career stage.</p>
      <button id="recommended" class="outline"></button>
      <p id="chosen"></p>
      <div id="profileFields"></div>
      <button id="customize">${icon("plus")}Manage sections</button>`,
    );
    if (source) $("#setup pre").textContent = source;
    $("#profileFields").append(editor);
    for (const item of new Set(layouts.slice(1).map((x) => x.stage)))
      $("#career").add(new Option(item, item));
    $("#career").value = stage || "";
    function recommend() {
      stage = $("#career").value;
      $("#recommended").textContent = stage
        ? "Preview recommended templates"
        : "Browse all templates";
    }
    recommend();
    $("#career").onchange = recommend;
    $("#recommended").onclick = templates;
    $("#chosen").textContent = "Current template · " + current(resume).name;
    $("#customize").onclick = () => $("#sections").click();
    if (source) {
      $("#profileFields").classList.add(ocr ? "scanned" : "imported");
    }
    navigation(
      () => {
        if (confirm("Discard this profile and return to the upload screen?"))
          welcome();
      },
      preferences,
      "Preferences",
    );
    $("#setupBack").hidden = stored();
  }

  const modes = {
    session: {
      hint: "Clear on reload or close. Best for shared computers.",
      symbol: "eye-off",
      id: "setupSession",
    },
    plain: {
      hint: "Reopen automatically in this browser without encryption.",
      symbol: "monitor-check",
      id: "setupPlain",
    },
    protected: {
      hint: "Encrypt your workspace with a passphrase or compatible passkey.",
      symbol: "lock-keyhole",
      id: "setupStorage",
    },
  };

  function preferences() {
    screen(
      2,
      "Make Folio yours",
      "Everything here is optional. You can change these choices in Preferences later.",
      `
      <h2>Storage and privacy</h2>
      <div class="setupOptions" role="group" aria-label="Storage and privacy">
        ${Object.entries(modes)
          .map(
            ([mode, { hint, symbol, id }]) => `
          <button class="prefRow" id="${id}" data-storage="${mode}" aria-haspopup="dialog">
            ${icon(symbol)}<span><strong>${storageLabels[mode]}</strong>${mode === "protected" && !storageDetails().unavailable ? '<span class="setupBadge">Recommended</span>' : ""}<small>${hint}</small></span>
            ${icon("check")}${icon("arrow-right")}
          </button>`,
          )
          .join("")}
      </div>
      <p class="setupNotice" role="status"></p>
      <h2>Workspace</h2>
      <div class="setupOptions">
        <button class="prefRow" id="setupAI" aria-haspopup="dialog">${icon("sparkles")}<span><strong>AI settings</strong><small></small></span>${icon("arrow-right")}</button>
        <button class="prefRow" id="setupDesign" aria-haspopup="dialog">${icon("panels-top-left")}<span><strong>Template and theme</strong><small></small></span>${icon("arrow-right")}</button>
      </div>`,
    );
    for (const button of setup.querySelectorAll("[data-storage]")) {
      button.onclick = () => chooseStorage(button.dataset.storage);
    }
    $("#setupAI").onclick = configureAI;
    $("#setupDesign").onclick = () =>
      gallery(read(), open, updateLayout, "All stages", true);
    update();
    navigation(profile, done, "Finish setup");
  }

  function update() {
    if (!$(".setupNotice")) return;
    const {
      mode,
      method,
      recovery,
      jobs,
      idleMinutes,
      unavailable,
      failed,
      saving,
    } = storageDetails();
    const providerName = provider();
    const protection =
      method +
      (recovery ? " with recovery" : "") +
      " · " +
      idleMinutes +
      " min lock";
    $(".setupNotice").textContent = failed
      ? "Save failed. Copy your edits before leaving or locking."
      : unavailable
        ? "Local saving is unavailable. Your work stays in this tab."
        : saving
          ? "Saving your changes…"
          : "";
    if (!$("#setupAI")) return;
    for (const button of setup.querySelectorAll("[data-storage]")) {
      const choice = button.dataset.storage;
      const selected = mode === choice;
      button.setAttribute("aria-pressed", selected);
      button.disabled = choice === "session" ? selected : unavailable;
      button.querySelector("small").textContent =
        selected && choice !== "session"
          ? (choice === "protected" ? protection : "Unencrypted") +
            " · " +
            (jobs ? "Job history saved" : "Job history temporary")
          : modes[choice].hint;
    }
    $("#setupAI small").textContent = providerName
      ? providerName + " · This tab only"
      : "Connect a local model or use your own API key.";
    $("#setupDesign small").textContent =
      current(read()).name + " · " + read().template;
  }

  function done() {
    const resume = read();
    const { mode, jobs, method, recovery, idleMinutes } = storageDetails();
    const first = resume.full.trim().split(/\s/)[0];
    screen(
      3,
      first ? "You’re ready, " + first : "Your workspace is ready",
      "Your first résumé is a separate copy. You can edit your base profile in My résumés.",
      '<dl></dl><p class="setupNotice" role="status"></p>',
    );
    for (const [label, value] of [
      ["Positions", resume.experience.length],
      ["Education entries", resume.education.length],
      ["ATS readiness", scores(resume).ats + "/100"],
      ["Template", current(resume).name + " · " + resume.template],
      ["AI", provider() || "Not connected"],
      ["Storage", storageLabels[mode]],
      ...(mode === "protected"
        ? [
            [
              "Unlock with",
              method + (recovery ? " or recovery passphrase" : ""),
            ],
            ["Auto-lock", idleMinutes + " minutes"],
          ]
        : []),
      ["Job history", jobs ? "Saved with résumés" : "Temporary"],
    ]) {
      const term = document.createElement("dt"),
        detail = document.createElement("dd");
      term.textContent = label;
      detail.textContent = value;
      $("#setup dl").append(term, detail);
    }
    update();
    navigation(preferences, () => enter(), "Open my workspace");
  }

  $("#modal").addEventListener("close", update);
  new MutationObserver(update).observe($("#saved"), { childList: true });
  $("#createProfile").onclick = () => {
    if (document.body.classList.contains("expanded")) $("#expand").click();
    welcome();
  };
  if (!stored()) welcome();
  else document.body.classList.remove("settingUp");
  return { imported };
}
