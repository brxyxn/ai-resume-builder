import { unlockDevice } from "./device.js";
import { saveLibrary, restoreLibrary } from "./library.js";
import { vaultKey, derive, seal, decrypt } from "./vault.js";

export const lockIntervals = [5, 15, 30, 60];
export const defaultInterval = 30;

// One slot makes replacement atomic, even when storage is full. The key
// versions the container. The library inside has its own schema version.
export function workspaceStorage(
  storage = localStorage,
  locks = navigator.locks,
) {
  let raw = storage.getItem(vaultKey);

  function assertCurrent() {
    if (storage.getItem(vaultKey) !== raw)
      throw new Error(
        "This browser’s data changed in another tab. Copy unsaved edits before reloading.",
      );
  }

  function replace(next, expected) {
    if (!locks) throw new Error("Saving requires a browser with Web Locks.");
    return locks.request(vaultKey, () => {
      assertCurrent();
      if (raw !== expected) throw new Error("Workspace changed during save.");
      if (next === null) storage.removeItem(vaultKey);
      else storage.setItem(vaultKey, next);
      raw = next;
    });
  }

  function mode() {
    if (raw === null) return "session";
    try {
      const record = JSON.parse(raw);
      if (
        record.mode === "plain" &&
        record.version === 1 &&
        !("ciphertext" in record)
      ) {
        restoreLibrary(record.data);
        return "plain";
      }
      if (
        !("mode" in record) &&
        ["salt", "iv", "ciphertext"].every(
          (field) => typeof record[field] === "string" && record[field].length,
        )
      )
        return "protected";
    } catch {
      // Keep unreadable records available for explicit deletion.
    }
    return "invalid";
  }

  async function unlock(password) {
    if (mode() !== "protected") throw new Error("Invalid encrypted workspace.");
    const source = raw;
    const record = JSON.parse(source);
    if (!record.device && !password) throw new Error("Enter your passphrase.");
    const key = record.device
      ? await unlockDevice(record, password)
      : await derive(password, record.salt);
    const data = await decrypt(key, source);
    assertCurrent();
    if (source !== raw) throw new Error("Workspace changed during unlock.");
    return {
      key,
      library: restoreLibrary(data),
      jobs: data.jobs,
      idleMinutes: lockIntervals.includes(data.idleMinutes)
        ? data.idleMinutes
        : defaultInterval,
    };
  }

  function loadPlain() {
    assertCurrent();
    if (mode() !== "plain") throw new Error("Invalid unencrypted workspace.");
    const { data } = JSON.parse(raw);
    return { library: restoreLibrary(data), jobs: data.jobs };
  }

  async function save(
    library,
    {
      mode: target,
      jobs = false,
      key,
      consent = false,
      password,
      idleMinutes = defaultInterval,
    } = {},
  ) {
    if (target === "session") return;
    const expected = raw;
    const current = mode();
    if (current === "invalid") throw new Error("Saved data is unreadable.");
    if (typeof jobs !== "boolean") throw new Error("Invalid job preference.");
    const data = saveLibrary(library, jobs);
    restoreLibrary(data);
    if (target === "protected" && key) {
      if (!lockIntervals.includes(idleMinutes))
        throw new Error("Choose a valid lock interval.");
      await replace(await seal(key, { ...data, idleMinutes }), expected);
    } else if (target === "plain" && consent === true) {
      if (current === "protected") {
        await unlock(password);
      }
      await replace(
        JSON.stringify({ version: 1, mode: "plain", data }),
        expected,
      );
    } else {
      throw new Error("Storage consent or encryption key required.");
    }
  }

  return {
    mode,
    protection() {
      const device = mode() === "protected" && JSON.parse(raw).device;
      return { device: Boolean(device), recovery: Boolean(device?.recovery) };
    },
    unlock,
    loadPlain,
    save,
    erase: () => replace(null, raw),
    keyChanged(event, key) {
      if (event.key !== vaultKey && event.key !== null) return false;
      try {
        const record = JSON.parse(storage.getItem(vaultKey));
        return key ? record.salt !== key.salt : record.mode !== "plain";
      } catch {
        return true;
      }
    },
  };
}
