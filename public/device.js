import { encode, decode, derive } from "./vault.js";

const random = (size) => crypto.getRandomValues(new Uint8Array(size));
const info = new TextEncoder().encode("Folio workspace wrapping key v1");
const unsupported =
  "This browser or passkey cannot provide a device encryption key. Try a compatible passkey or use a passphrase.";

export async function supportsDevice() {
  if (
    !globalThis.isSecureContext ||
    !globalThis.PublicKeyCredential ||
    !navigator.credentials?.create ||
    !navigator.credentials.get ||
    !crypto.subtle
  )
    return false;
  // Older browsers may implement PRF without advertising capabilities.
  try {
    const capabilities = await PublicKeyCredential.getClientCapabilities?.();
    return capabilities?.["extension:prf"] !== false;
  } catch {
    return true;
  }
}

async function request(operation, options) {
  if (!(await supportsDevice())) throw new Error(unsupported);
  try {
    const credential = await navigator.credentials[operation]({
      publicKey: { ...options, challenge: random(32), timeout: 60000 },
    });
    if (!credential) throw new Error();
    return credential;
  } catch (error) {
    if (["NotAllowedError", "AbortError"].includes(error.name))
      throw new Error(
        "Device verification was cancelled or timed out. Your saved data is unchanged.",
      );
    throw new Error(unsupported);
  }
}

async function wrappingKey(id, salt) {
  const assertion = await request("get", {
    allowCredentials: [{ type: "public-key", id: decode(id) }],
    userVerification: "required",
    extensions: { prf: { eval: { first: decode(salt) } } },
  });
  const flags = new Uint8Array(assertion.response.authenticatorData)[32];
  if (encode(new Uint8Array(assertion.rawId)) !== id || (flags & 5) !== 5)
    throw new Error("The passkey did not verify your identity.");
  const output = assertion.getClientExtensionResults().prf?.results?.first;
  if (output?.byteLength !== 32) throw new Error(unsupported);
  const bytes = new Uint8Array(output);
  try {
    const material = await crypto.subtle.importKey(
      "raw",
      bytes,
      "HKDF",
      false,
      ["deriveKey"],
    );
    return await crypto.subtle.deriveKey(
      { name: "HKDF", hash: "SHA-256", salt: decode(salt), info },
      material,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
  } finally {
    bytes.fill(0);
  }
}

async function wrap(key, bytes) {
  const iv = random(12);
  const result = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: info },
    key,
    bytes,
  );
  return { iv: encode(iv), wrapped: encode(new Uint8Array(result)) };
}

async function unwrap(key, envelope) {
  const bytes = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: decode(envelope.iv), additionalData: info },
      key,
      decode(envelope.wrapped),
    ),
  );
  try {
    if (bytes.length !== 32) throw new Error("Invalid workspace key.");
    return await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
      "encrypt",
      "decrypt",
    ]);
  } finally {
    bytes.fill(0);
  }
}

export async function enrollDevice(recovery) {
  if (recovery !== undefined && recovery.length < 12)
    throw new Error("Choose a recovery passphrase of at least 12 characters.");
  const credential = await request("create", {
    rp: { name: "Folio" },
    user: {
      id: random(32),
      name: "Folio workspace",
      displayName: "Folio workspace",
    },
    pubKeyCredParams: [-7, -257].map((alg) => ({ type: "public-key", alg })),
    authenticatorSelection: {
      userVerification: "required",
      residentKey: "preferred",
    },
    extensions: { prf: {} },
  });
  if (credential.getClientExtensionResults().prf?.enabled === false)
    throw new Error(unsupported);
  const salt = encode(random(32));
  const id = encode(new Uint8Array(credential.rawId));
  // Exercise the same PRF assertion as unlock before replacing any saved copy.
  const wrapping = await wrappingKey(id, salt);
  const bytes = random(32);
  try {
    const device = { version: 1, id, ...(await wrap(wrapping, bytes)) };
    if (recovery !== undefined) {
      const backup = await derive(recovery);
      device.recovery = {
        salt: backup.salt,
        ...(await wrap(backup.key, bytes)),
      };
    }
    return { salt, device, key: await unwrap(wrapping, device) };
  } finally {
    bytes.fill(0);
  }
}

export async function unlockDevice({ salt, device }, password) {
  if (device.version !== 1 || decode(salt).length !== 32)
    throw new Error("Invalid device protection data.");
  let key;
  if (password !== undefined) {
    if (!device.recovery || !password)
      throw new Error("A recovery passphrase is required.");
    const backup = await derive(password, device.recovery.salt);
    key = await unwrap(backup.key, device.recovery);
  } else {
    key = await unwrap(await wrappingKey(device.id, salt), device);
  }
  return { key, salt, device };
}
