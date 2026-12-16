import test from "node:test";
import assert from "node:assert/strict";
import {
  enrollDevice,
  unlockDevice,
  supportsDevice,
} from "../public/device.js";
import { decrypt, seal } from "../public/vault.js";

const output = new Uint8Array(32).fill(47);
const id = new Uint8Array([1, 2, 3]).buffer;
const globals = (name, value) =>
  Object.defineProperty(globalThis, name, { value, configurable: true });
globals("isSecureContext", true);
globals("PublicKeyCredential", {});
let flags = 5;
let prf = output;
const challenges = new Set();
function checkChallenge(options) {
  const challenge = Buffer.from(options.challenge).toString("base64");
  assert.ok(!challenges.has(challenge));
  challenges.add(challenge);
}
globals("navigator", {
  credentials: {
    async create({ publicKey }) {
      checkChallenge(publicKey);
      assert.equal(
        publicKey.authenticatorSelection.userVerification,
        "required",
      );
      return {
        rawId: id,
        getClientExtensionResults: () => ({ prf: { enabled: true } }),
      };
    },
    async get({ publicKey }) {
      checkChallenge(publicKey);
      assert.equal(publicKey.userVerification, "required");
      assert.deepEqual(publicKey.allowCredentials[0].id, new Uint8Array(id));
      const authData = new Uint8Array(37);
      authData[32] = flags;
      return {
        rawId: id,
        response: { authenticatorData: authData.buffer },
        getClientExtensionResults: () => ({
          prf: { results: { first: prf?.slice().buffer } },
        }),
      };
    },
  },
});

test("device and recovery unlock the same non-exportable key without storing the PRF", async () => {
  const password = "example recovery phrase";
  const credentials = await enrollDevice(password);
  const raw = await seal(credentials, { full: "Sample person" });
  const record = JSON.parse(raw);
  assert.ok(!raw.includes(password) && !raw.includes("Sample person"));
  assert.ok(!raw.includes(Buffer.from(output).toString("base64")));
  for (const secret of [undefined, password]) {
    const unlocked = await unlockDevice(record, secret);
    assert.equal(unlocked.key.extractable, false);
    assert.deepEqual(await decrypt(unlocked, raw), { full: "Sample person" });
  }
  await assert.rejects(unlockDevice(record, "incorrect phrase"));
  record.device.id = "AA==";
  await assert.rejects(async () =>
    decrypt(await unlockDevice(record, password), raw),
  );
});

test("enrollment fails without verified presence and a usable PRF", async () => {
  for (flags of [0, 1, 4])
    await assert.rejects(enrollDevice(), /verify your identity/);
  flags = 5;
  for (prf of [undefined, new Uint8Array(16)])
    await assert.rejects(enrollDevice(), /compatible passkey/);
  prf = output;
  const credentials = await enrollDevice();
  assert.equal(credentials.device.recovery, undefined);
  await assert.rejects(unlockDevice(credentials, "guess"));
  prf = new Uint8Array(32).fill(64);
  await assert.rejects(unlockDevice(credentials));
  prf = output;
});

test("a browser explicitly lacking PRF cannot enroll", async () => {
  PublicKeyCredential.getClientCapabilities = async () => ({
    "extension:prf": false,
  });
  assert.equal(await supportsDevice(), false);
  await assert.rejects(enrollDevice(), /compatible passkey/);
});
