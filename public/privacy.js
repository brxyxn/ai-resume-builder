import { enrollDevice, supportsDevice } from "./device.js";
import { workspaceStorage, lockIntervals, defaultInterval } from "./storage.js";
import { derive } from "./vault.js";

export const storageLabels = {
  session: "Session only",
  plain: "Save on this device",
  protected: "Save and protect",
};
const lockSignal = "folio-lock-workspace";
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

const protectionChoices = `
  <fieldset class="storageModes" id="protectionChoices">
    <legend>Unlock with</legend>
    <label class="choice"><input type="radio" name="method" value="password" checked><span>Passphrase</span></label>
    <label class="choice"><input type="radio" name="method" value="device" id="useDevice"><span>Device verification<small id="deviceHint">Use a compatible passkey with Touch ID, Face ID, Windows Hello or a PIN.</small></span></label>
  </fieldset>
  <div id="deviceOptions">
    <p>Create a passkey, then verify it to finish setup. Losing access to the passkey without a recovery passphrase permanently locks you out.</p>
    <label class="choice"><input type="checkbox" id="addRecovery">Add a recovery passphrase</label>
  </div>
  <div id="newSecret">${newPassword}</div>`;

function verification({ device, recovery }) {
  if (!device) return password;
  return `<p>Verify with the passkey you created for this workspace.</p>
    ${recovery ? '<label class="choice"><input type="checkbox" id="useRecovery">Use recovery passphrase instead</label><label hidden id="recoveryField">Recovery passphrase<input type="password" id="currentPass" disabled required autocomplete="current-password"></label>' : ""}`;
}

function show(selector, visible) {
  const group = $(selector);
  if (!group) return;
  group.hidden = !visible;
  for (const input of group.querySelectorAll("input")) {
    input.disabled = !visible;
    if (!visible && input.type === "password") input.value = "";
  }
}

function bindProtection() {
  const device = $("#useDevice");
  if (!device) return;
  const update = () => {
    const active = !$("#protectFields").hidden;
    show("#deviceOptions", active && device.checked);
    show(
      "#newSecret",
      active && (!device.checked || $("#addRecovery").checked),
    );
    $("#newSecret label").firstChild.textContent = device.checked
      ? "Recovery passphrase"
      : "New passphrase";
    device.disabled = !active || device.dataset.unsupported === "true";
  };
  $("#protectionChoices").onchange = $("#addRecovery").onchange = update;
  update();
  supportsDevice().then((supported) => {
    if (supported || !device.isConnected) return;
    device.dataset.unsupported = "true";
    $("#deviceHint").textContent =
      "Device encryption is unavailable here. Use a passphrase.";
    $('#protectionChoices [value="password"]').checked = true;
    update();
  });
  return update;
}

function newProtection() {
  if (!$("#useDevice").checked) return derive($("#pass").value);
  return enrollDevice($("#addRecovery").checked ? $("#pass").value : undefined);
}

export function privacy({ open, read, replace, toast, disconnect }) {
  const modal = $("#modal"),
    indicator = $("#saved");
  let store,
    credentials,
    plain = false,
    jobs = false,
    idleMinutes = defaultInterval,
    timer,
    deadline,
    dirty = false,
    failed = false,
    locking = false;
  let pending = Promise.resolve(),
    revision = 0;
  function status(label) {
    indicator.textContent = label;
    $("#lockWorkspace").hidden = !credentials;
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
    return {
      save() {},
      stored: () => false,
      storageDetails: () => ({ mode: "session", unavailable: true }),
      chooseStorage: $("#storage").onclick,
    };
  }
  // Broadcast only an instruction. Other tabs keep their own encryption keys.
  const channel =
    typeof BroadcastChannel === "function"
      ? new BroadcastChannel(lockSignal)
      : null;
  let lockRevision = 0;
  function remoteLock() {
    lockRevision++;
    if (credentials) lock();
  }
  if (channel) channel.onmessage = remoteLock;
  function lockAll() {
    if (!credentials || locking) return;
    if (
      failed &&
      !confirm("Your last save failed. Discard unsaved changes and lock?")
    )
      return;
    try {
      if (channel) channel.postMessage("lock");
      else {
        localStorage.setItem(lockSignal, "lock");
        localStorage.removeItem(lockSignal);
      }
    } finally {
      lock();
    }
  }
  $("#lockWorkspace").onclick = lockAll;
  function lock() {
    if (locking || (!credentials && !plain)) return;
    locking = true;
    clearTimeout(timer);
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
    const idle = idleMinutes * 60000;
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
    if (event.key === lockSignal && event.newValue === "lock") remoteLock();
    if ((credentials || plain) && store.keyChanged(event, credentials)) lock();
  });
  function commit(key, jobs, minutes = idleMinutes) {
    return store.save(read(), {
      mode: "protected",
      key,
      jobs,
      idleMinutes: minutes,
    });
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
    return store.unlock($("#currentPass:enabled")?.value);
  }
  function panel(title, html, submit) {
    open(
      title,
      `<form id="privacy">${html}<p role="alert" id="privacyError"></p></form>`,
    );
    const form = $("#privacy");
    if ($("#useRecovery"))
      $("#useRecovery").onchange = () => {
        show("#recoveryField", $("#useRecovery").checked);
        if ($("#currentPass:enabled")) $("#currentPass").focus();
      };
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
        if (error.textContent) error.scrollIntoView({ block: "nearest" });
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
  function storageDetails() {
    return {
      mode: credentials ? "protected" : plain ? "plain" : "session",
      method: credentials?.device ? "Passkey" : "Passphrase",
      recovery: Boolean(credentials?.device?.recovery),
      jobs,
      idleMinutes,
      failed,
      saving: indicator.textContent === "Saving…",
      unavailable: !crypto.subtle || !navigator.locks,
    };
  }
  function preferences(requested) {
    const method = credentials?.device
      ? credentials.device.recovery
        ? "Passkey with recovery passphrase"
        : "Passkey without recovery"
      : "Passphrase";
    const current = storageDetails().mode;
    panel(
      storageLabels[requested] || "Storage and privacy",
      `
      <p>${requested === "session" ? "Remove the saved copy and keep editing in this tab. Your work will disappear on reload or close." : "Applies to your profile and all résumés. AI keys stay in memory."}</p>
      <fieldset id="storageChoices" class="storageModes" aria-label="Storage mode" ${requested ? "hidden" : ""}>
        <label class="choice"><input type="radio" name="mode" id="sessionOnly" value="session"><span>${storageLabels.session}<small>Clear on reload or close.</small></span></label>
        <label class="choice"><input type="radio" name="mode" id="savePlain" value="plain"><span>${storageLabels.plain}<small>Reopen automatically, without encryption.</small></span></label>
        <label class="choice"><input type="radio" name="mode" id="saveResume" value="protected"><span>${storageLabels.protected}<small>${credentials ? method : "Encrypt your data"}. Lock on reload or inactivity.</small></span></label>
      </fieldset>
      <div id="plainWarning">
        <p>Anyone using this browser profile can read your data. Avoid shared devices.</p>
        ${plain ? "" : '<label class="choice"><input type="checkbox" required id="acceptRisk">I accept the risk of saving without encryption.</label>'}
      </div>
      <div id="historyChoice">${historyChoice}</div>
      <label id="idleField">Lock after inactivity
        <select id="idleMinutes">${lockIntervals.map((n) => `<option value="${n}">${n} minutes</option>`).join("")}</select>
      </label>
      <div id="protectFields">${credentials ? verification(store.protection()) : protectionChoices}</div>
      <div class="actions"><button id="enable" class="primary">Save preferences</button>
      ${credentials ? '<button type="button" class="outline" id="lock">Lock now</button>' : ""}</div>
      ${current === "session" ? "" : `<div class="actions">${credentials ? '<button type="button" id="changePass">Change protection</button>' : ""}${erase}</div>`}`,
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
              password: $("#currentPass:enabled")?.value,
            });
          } else {
            const key = credentials ?? (await newProtection());
            const minutes = Number($("#idleMinutes").value);
            await commit(key, include, minutes);
            idleMinutes = minutes;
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
    modes.value = requested || current;
    $("#idleMinutes").value = idleMinutes;
    $("#saveJobs").checked = jobs;
    const updateProtection = bindProtection();
    function update() {
      show("#plainWarning", modes.value === "plain");
      show("#historyChoice", modes.value !== "session");
      $("#idleField").hidden = modes.value !== "protected";
      show(
        "#protectFields",
        credentials ? modes.value !== "protected" : modes.value === "protected",
      );
      if (credentials)
        show(
          "#recoveryField",
          modes.value !== "protected" && $("#useRecovery")?.checked,
        );
      updateProtection?.();
    }
    $("#storageChoices").onchange = update;
    if (requested && requested !== current) {
      for (const id of ["#lock", "#changePass", "#erase"]) {
        if ($(id)) $(id).hidden = true;
      }
    }
    update();
    if (credentials) {
      $("#lock").onclick = lockAll;
      $("#changePass").onclick = () => {
        panel(
          "Change protection",
          verification(store.protection()) +
            `<div id="protectFields">${protectionChoices}</div><button class="primary">Change protection</button>`,
          async () => {
            await verify();
            const key = await newProtection();
            await commit(key, jobs);
            credentials = key;
            saved();
            modal.close();
          },
        );
        bindProtection();
      };
    }
  }
  function settings() {
    if (credentials || plain || store.mode() === "session")
      return preferences();
    if (store.mode() === "protected") {
      const protection = store.protection();
      panel(
        "Welcome back",
        `<div id="unlockScreen">
          <p class="unlockIntro">Unlock your saved résumés and applications.</p>
          ${verification(protection)}
          <button id="unlock" class="primary"><svg class="icon" aria-hidden="true"><use href="assets/icons.svg#lock-keyhole"/></svg>Unlock workspace</button>
          <button type="button" id="temporary">Continue in a temporary session</button>
          <p class="temporaryNote">Temporary edits stay in this tab and won’t change your saved workspace.</p>
          <details><summary>Can’t unlock your workspace?<svg class="icon" aria-hidden="true"><use href="assets/icons.svg#chevron-down"/></svg></summary>
            <p>${protection.device && protection.recovery ? "Try your recovery passphrase." : "Folio can’t recover your credentials."} Deleting local data permanently removes your saved workspace from this browser.</p>${erase}
          </details>
        </div>`,
        async () => {
          const revision = lockRevision;
          const {
            key,
            library,
            jobs: include,
            idleMinutes: minutes,
          } = await verify();
          if (revision !== lockRevision)
            throw new Error(
              "Workspace locked in another tab. Please unlock again.",
            );
          if (
            dirty &&
            !confirm(
              "Replace this tab’s temporary edits with the saved library?",
            )
          )
            return;
          replace(library);
          idleMinutes = minutes;
          credentials = key;
          jobs = include;
          activity();
          saved();
          modal.close();
        },
      );
      const brand = $("header .brand").cloneNode(true);
      $("#heading").before(brand);
      $("#unlock").before($("#privacyError"));
      $("#temporary").onclick = () => {
        status("Temporary session");
        modal.close();
      };
      const preventDismiss = (event) => event.preventDefault();
      modal.addEventListener("cancel", preventDismiss);
      modal.addEventListener(
        "close",
        () => {
          brand.remove();
          modal.removeEventListener("cancel", preventDismiss);
        },
        { once: true },
      );
      (protection.device ? $("#unlock") : $("#currentPass")).focus();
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
  return { save, stored, storageDetails, chooseStorage: preferences };
}
