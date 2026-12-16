import { workspaceStorage } from "./storage.js";
import { derive } from "./vault.js";

const idle = 15 * 60 * 1000;
const $ = (s) => document.querySelector(s);
const newPassword = `
<label>New passphrase<input id="pass" type="password" autocomplete="new-password" minlength="12" required placeholder="At least 12 characters"></label>
<label>Confirm passphrase<input id="repeat" type="password" autocomplete="new-password" required></label>
<p>Use a unique, long passphrase. Folio can’t recover it. Clearing site data erases your work.</p>`;
const password =
  '<label>Current passphrase<input id="currentPass" type="password" autocomplete="current-password" required></label>';
const historyChoice =
  '<label class="choice"><input id="saveJobs" type="checkbox">Include job descriptions, AI reviews and progress for all résumés</label>';
const erase = '<button type="button" id="erase">Delete local data</button>';

export function privacy({ open, read, replace, toast, disconnect }) {
  const modal = $("#modal"),
    indicator = $("#saved");
  let store,
    credentials,
    plain = false,
    jobs = false,
    timer,
    deadline,
    dirty = false,
    failed = false,
    locking = false;
  let pending = Promise.resolve(),
    revision = 0;
  function status(label) {
    indicator.textContent = label;
    $("#jobPrivacy").textContent = jobs
      ? plain
        ? "Saved without encryption"
        : "Included in encrypted saves"
      : "Job details and review are temporary";
  }
  try {
    store = workspaceStorage();
  } catch {
    $("#storage").onclick = () =>
      toast("Local storage unavailable. Changes stay in this tab.");
    return { save() {}, stored: () => false };
  }
  function lock() {
    if (locking || (!credentials && !plain)) return;
    locking = true;
    document.body.hidden = true;
    document.title = "Folio";
    disconnect();
    // Reload to discard the entire editing context, including outstanding dialogs.
    const reload = () => location.reload();
    pending.then(reload);
    setTimeout(reload, 2000);
  }
  function activity() {
    if (!credentials || locking) return;
    if (deadline && Date.now() >= deadline) return lock();
    deadline = Date.now() + idle;
    clearTimeout(timer);
    timer = setTimeout(lock, idle);
  }
  for (const event of ["pointerdown", "keydown", "input", "scroll"])
    document.addEventListener(event, activity, true);
  for (const event of ["focus", "visibilitychange", "pageshow"])
    window.addEventListener(event, () => {
      if (credentials && Date.now() >= deadline) lock();
    });
  window.addEventListener("pagehide", () => {
    if (credentials) document.body.hidden = true;
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && (credentials || plain)) lock();
  });
  window.addEventListener("beforeunload", (e) => {
    if (!locking && (failed || indicator.textContent === "Saving…")) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  // A deletion or key rotation in another tab also ends this unlocked session.
  window.addEventListener("storage", (event) => {
    if ((credentials || plain) && store.keyChanged(event, credentials)) lock();
  });
  function commit(key, jobs) {
    return store.save(read(), { mode: "protected", key, jobs });
  }
  function saved() {
    failed = false;
    status(plain ? "Saved locally" : jobs ? "Saved securely" : "Résumé saved");
  }
  function save() {
    dirty = true;
    if ((!credentials && !plain) || locking) return;
    const id = ++revision;
    status("Saving…");
    pending = pending.then(async () => {
      if (id !== revision) return;
      try {
        if (plain)
          await store.save(read(), { mode: "plain", jobs, consent: true });
        else await commit(credentials, jobs);
        if (id === revision) saved();
      } catch (err) {
        failed = true;
        status("Save failed");
        toast(
          err.name === "Error"
            ? err.message
            : "Save failed. Copy your edits before locking or leaving.",
        );
      }
    });
  }
  function verify() {
    return store.unlock($("#currentPass").value);
  }
  function panel(title, html, submit) {
    open(
      title,
      `<form id="privacy">${html}<p role="alert" id="privacyError"></p></form>`,
    );
    const form = $("#privacy");
    form.onsubmit = async (e) => {
      e.preventDefault();
      const error = $("#privacyError");
      error.textContent = "";
      form.inert = true;
      $("#close").disabled = true;
      modal.oncancel = (e) => e.preventDefault();
      try {
        await pending;
        if (!crypto.subtle || !navigator.locks)
          throw new Error(
            "Local saving needs HTTPS or localhost and a compatible browser.",
          );
        if ($("#repeat:enabled") && $("#pass").value !== $("#repeat").value)
          throw new Error("Passphrases don’t match.");
        await submit();
      } catch (err) {
        error.textContent =
          err.name === "Error"
            ? err.message
            : err.name === "QuotaExceededError"
              ? "Storage full. No changes saved."
              : "Check your passphrase and saved data. Folio could not complete this action.";
      } finally {
        form.inert = false;
        $("#close").disabled = false;
        modal.oncancel = null;
      }
    };
    if ($("#erase"))
      $("#erase").onclick = async () => {
        if (
          !confirm(
            "Permanently erase all Folio data in this browser and discard this tab’s edits?",
          )
        )
          return;
        try {
          await pending;
          await store.erase();
          locking = true;
          location.reload();
        } catch {
          $("#privacyError").textContent =
            "Could not erase data. Check browser permissions and reload.";
        }
      };
  }
  function preferences() {
    const current = credentials ? "protected" : plain ? "plain" : "session";
    panel(
      "Storage and privacy",
      `
      <p>Applies to your profile and all résumés. AI keys stay in memory.</p>
      <fieldset class="storageModes" aria-label="Storage mode">
        <label class="choice"><input type="radio" name="mode" id="sessionOnly" value="session"><span>Session only<small>Clear on reload or close.</small></span></label>
        <label class="choice"><input type="radio" name="mode" id="savePlain" value="plain"><span>Save on this device<small>Reopen automatically, without encryption.</small></span></label>
        <label class="choice"><input type="radio" name="mode" id="saveResume" value="protected"><span>Save and protect<small>Use a passphrase. Lock on reload or after 15 minutes idle.</small></span></label>
      </fieldset>
      <div id="plainWarning">
        <p>Anyone using this browser profile can read your data. Avoid shared devices.</p>
        ${plain ? "" : '<label class="choice"><input type="checkbox" required id="acceptRisk">I accept the risk of saving without encryption.</label>'}
      </div>
      <div id="historyChoice">${historyChoice}</div>
      <div id="protectFields">${credentials ? password : newPassword}</div>
      <div class="actions"><button id="enable" class="primary">Save preferences</button>
      ${credentials ? '<button type="button" class="outline" id="lock">Lock now</button>' : ""}</div>
      ${current === "session" ? "" : `<div class="actions">${credentials ? '<button type="button" id="changePass">Change passphrase</button>' : ""}${erase}</div>`}`,
      async () => {
        const target = $("#privacy").elements.mode.value;
        const include = target !== "session" && $("#saveJobs").checked;
        if (target === "session") {
          if (current !== "session") {
            if (
              !confirm(
                "Delete the saved workspace from this browser? Your current edits will stay in this tab until reload or close.",
              )
            )
              return;
            if (credentials) await verify();
            await store.erase();
          }
          failed = false;
          dirty = true;
        } else {
          if (
            jobs &&
            !include &&
            !confirm(
              "Remove saved job details and reviews from all résumés? They will remain in this tab until locked or closed.",
            )
          )
            return;
          if (target === "plain") {
            await store.save(read(), {
              mode: target,
              jobs: include,
              consent: plain || $("#acceptRisk").checked,
              password: $("#currentPass")?.value,
            });
          } else {
            const key = credentials ?? (await derive($("#pass").value));
            await commit(key, include);
            credentials = key;
          }
        }
        jobs = include;
        plain = target === "plain";
        if (target !== "protected") {
          credentials = undefined;
          clearTimeout(timer);
          deadline = 0;
        } else activity();
        if (target === "session") status("Session only");
        else saved();
        modal.close();
      },
    );
    const modes = $("#privacy").elements.mode;
    modes.value = current;
    $("#saveJobs").checked = jobs;
    function show(selector, visible) {
      const group = $(selector);
      group.hidden = !visible;
      for (const input of group.querySelectorAll("input")) {
        input.disabled = !visible;
        if (!visible && input.type === "password") input.value = "";
      }
    }
    function update() {
      show("#plainWarning", modes.value === "plain");
      show("#historyChoice", modes.value !== "session");
      show(
        "#protectFields",
        credentials ? modes.value !== "protected" : modes.value === "protected",
      );
    }
    $(".storageModes").onchange = update;
    update();
    if (credentials) {
      $("#lock").onclick = async () => {
        await pending;
        if (
          !failed ||
          confirm("Your last save failed. Discard unsaved changes and lock?")
        )
          lock();
      };
      $("#changePass").onclick = () =>
        panel(
          "Change passphrase",
          password +
            newPassword +
            '<button class="primary">Change passphrase</button>',
          async () => {
            await verify();
            const key = await derive($("#pass").value);
            await commit(key, jobs);
            credentials = key;
            saved();
            modal.close();
          },
        );
    }
  }
  function settings() {
    if (credentials || plain || store.mode() === "session")
      return preferences();
    if (store.mode() === "protected") {
      panel(
        "Unlock résumé library",
        `<p>Enter your passphrase or close to work in a temporary session. Unlocking replaces temporary edits.</p>${password}
      <div class="actions"><button id="unlock" class="primary">Unlock</button>${erase}</div>`,
        async () => {
          const { key, library, jobs: include } = await verify();
          if (
            dirty &&
            !confirm(
              "Replace this tab’s temporary edits with the saved library?",
            )
          )
            return;
          replace(library);
          credentials = key;
          jobs = include;
          activity();
          saved();
          modal.close();
        },
      );
    } else {
      panel(
        "Saved workspace unavailable",
        `<p>Folio cannot open this saved workspace. Close to work temporarily without changing it.</p>${erase}`,
        () => {},
      );
    }
  }
  $("#storage").onclick = settings;
  const stored = () => store.mode() !== "session";
  if (store.mode() === "plain") {
    try {
      const savedWorkspace = store.loadPlain();
      replace(savedWorkspace.library);
      jobs = savedWorkspace.jobs;
      plain = true;
      saved();
    } catch {
      status("Unavailable");
      settings();
    }
  } else if (stored()) {
    status(store.mode() === "protected" ? "Locked" : "Unavailable");
    settings();
  } else status("Session only");
  return { save, stored };
}
