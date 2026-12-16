import { newLibrary, saveLibrary, restoreLibrary } from "./library.js";
import { vaultKey, legacyKey, derive, seal, decrypt } from "./vault.js";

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
  let raw,
    legacy,
    credentials,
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
    $("#jobPrivacy").textContent =
      credentials && jobs
        ? "Included in encrypted saves"
        : "Job details and review are temporary";
  }
  try {
    raw = localStorage.getItem(vaultKey);
    legacy = localStorage.getItem(legacyKey);
  } catch {
    $("#storage").onclick = () =>
      toast("Local storage unavailable. Changes stay in this tab.");
    return { save() {}, stored: () => false };
  }
  function lock() {
    if (locking || !credentials) return;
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
    if (e.persisted && credentials) lock();
  });
  window.addEventListener("beforeunload", (e) => {
    if (!locking && (failed || indicator.textContent === "Saving…")) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
  // A deletion or key rotation in another tab also ends this unlocked session.
  window.addEventListener("storage", (event) => {
    if (!credentials || (event.key !== vaultKey && event.key !== null)) return;
    try {
      const latest = localStorage.getItem(vaultKey);
      if (!latest || JSON.parse(latest).salt !== credentials.salt) lock();
    } catch {
      lock();
    }
  });
  function exclusive(action) {
    return navigator.locks.request(vaultKey, () => {
      if (
        localStorage.getItem(vaultKey) !== raw ||
        localStorage.getItem(legacyKey) !== legacy
      )
        throw new Error(
          "This browser’s data changed in another tab. Copy unsaved edits before reloading.",
        );
      action();
    });
  }
  async function commit(key, data, migrate = false) {
    const next = await seal(key, data);
    if (migrate) restoreLibrary(await decrypt(key, next));
    await exclusive(() => {
      localStorage.setItem(vaultKey, next);
      raw = next;
      if (migrate && localStorage.getItem(vaultKey) === next) {
        localStorage.removeItem(legacyKey);
        legacy = null;
      }
    });
  }
  function saved() {
    failed = false;
    status(jobs ? "Saved securely" : "Résumé saved");
  }
  function save() {
    dirty = true;
    if (!credentials || locking) return;
    const id = ++revision;
    status("Saving…");
    pending = pending.then(async () => {
      if (id !== revision) return;
      try {
        await commit(credentials, saveLibrary(read(), jobs));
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
  async function verify() {
    const key = await derive($("#currentPass").value, JSON.parse(raw).salt);
    const data = await decrypt(key, raw);
    if (localStorage.getItem(vaultKey) !== raw)
      throw new Error(
        "Saved data changed in another tab. Reload to unlock the latest copy.",
      );
    return { key, data };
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
            "Encrypted storage needs HTTPS or localhost and a compatible browser.",
          );
        if ($("#repeat") && $("#pass").value !== $("#repeat").value)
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
          await exclusive(() => {
            localStorage.removeItem(vaultKey);
            localStorage.removeItem(legacyKey);
          });
          locking = true;
          location.reload();
        } catch {
          $("#privacyError").textContent =
            "Could not erase data. Check browser permissions and reload.";
        }
      };
  }
  function settings() {
    if (credentials) {
      panel(
        "Encrypted storage",
        `
      <p>Your base profile and all résumés save in this browser. Folio locks after 15 minutes of inactivity or on reload. Temporary job details disappear on lock.</p>
      ${historyChoice}
      <div class="actions"><button class="primary">Save preferences</button><button type="button" class="outline" id="lock">Lock now</button></div>
      <div class="actions"><button type="button" id="changePass">Change passphrase</button>${erase}</div>`,
        async () => {
          const include = $("#saveJobs").checked;
          if (
            jobs &&
            !include &&
            !confirm(
              "Remove saved job details and reviews from all résumés? They will remain in this tab until locked.",
            )
          )
            return;
          await commit(credentials, saveLibrary(read(), include));
          jobs = include;
          saved();
          modal.close();
        },
      );
      if (legacy !== null) {
        const warning = document.createElement("p");
        warning.textContent =
          "An older unencrypted copy also exists. Check your encrypted résumé before removing the old copy.";
        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "Remove unencrypted copy";
        remove.onclick = async () => {
          if (!confirm("Permanently delete only the older unencrypted copy?"))
            return;
          try {
            await exclusive(() => {
              localStorage.removeItem(legacyKey);
              legacy = null;
            });
            settings();
          } catch {
            toast("Could not remove the old copy. Reload and try again.");
          }
        };
        $("#privacy").prepend(warning, remove);
      }
      $("#saveJobs").checked = jobs;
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
            await commit(key, saveLibrary(read(), jobs));
            credentials = key;
            saved();
            modal.close();
          },
        );
    } else if (raw !== null) {
      panel(
        "Unlock résumé library",
        `${legacy !== null ? "<p>An older unencrypted copy also exists. Unlock to manage it.</p>" : ""}<p>Enter your passphrase or close to work in a temporary session. Unlocking replaces temporary edits.</p>${password}
      <div class="actions"><button id="unlock" class="primary">Unlock</button>${erase}</div>`,
        async () => {
          const { key, data } = await verify();
          const library = restoreLibrary(data);
          if (
            dirty &&
            !confirm(
              "Replace this tab’s temporary edits with the saved library?",
            )
          )
            return;
          replace(library);
          credentials = key;
          jobs = data.jobs;
          activity();
          saved();
          modal.close();
        },
      );
    } else {
      const migrate = legacy !== null;
      panel(
        migrate ? "Protect your saved résumé" : "Save in this browser",
        `
      <p>${migrate ? "An older unencrypted résumé is still on this device. Encrypt it or delete it. Closing leaves it unchanged." : "By default, changes disappear when you reload or close this tab."}</p>
      <p>Encryption protects locked data. A compromised device can read it while unlocked. Folio locks after 15 minutes of inactivity or on reload.</p>
      <label class="choice"><input type="checkbox" required id="saveResume">Encrypt my base profile and all résumés, including their names</label>
      ${historyChoice}${newPassword}
      <div class="actions"><button id="enable" class="primary">${migrate ? "Encrypt existing résumé" : "Enable saving"}</button>${migrate ? erase : ""}</div>`,
        async () => {
          const include = $("#saveJobs").checked;
          const source = migrate ? newLibrary(JSON.parse(legacy)) : read();
          if (
            migrate &&
            dirty &&
            !confirm("Replace temporary edits with the older résumé?")
          )
            return;
          if (
            migrate &&
            !include &&
            source.documents.some((r) => r.posting || r.review) &&
            !confirm(
              "Exclude job details and remove them from storage? They will be lost.",
            )
          )
            return;
          const data = saveLibrary(source, include);
          const key = await derive($("#pass").value);
          await commit(key, data, migrate);
          if (migrate) replace(restoreLibrary(data));
          credentials = key;
          jobs = include;
          activity();
          saved();
          modal.close();
        },
      );
    }
  }
  $("#storage").onclick = settings;
  if (raw !== null || legacy !== null) {
    status(raw !== null ? "Locked" : "Unencrypted data");
    settings();
  } else status("Session only");
  return { save, stored: () => raw !== null || legacy !== null };
}
