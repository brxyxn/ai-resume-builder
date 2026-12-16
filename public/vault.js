import { blank } from "./resume.js";
import { layouts, extras, labels } from "./layouts.js";

export const vaultKey = "folio-vault-v1";
const encoder = new TextEncoder();
function check(condition) {
  if (!condition) throw new Error("Invalid saved data");
}
function fields(source, names) {
  return Object.fromEntries(
    names.map((name) => {
      check(typeof source[name] === "string");
      return [name, source[name]];
    }),
  );
}

// Only copy editable content, including for the imported ATS baseline.
function content(r) {
  return {
    ...fields(r, [
      "full",
      "title",
      "email",
      "phone",
      "website",
      "location",
      "summary",
      "skills",
    ]),
    education: r.education.map((item) =>
      fields(item, ["degree", "school", "dates"]),
    ),
    experience: r.experience.map((item) =>
      fields(item, ["role", "company", "location", "dates", "description"]),
    ),
  };
}
export function snapshot(r, jobs) {
  const resume = { ...fields(r, ["name", "template"]), ...content(r) };
  if (r.original) resume.original = content(r.original);
  if (r.layout) {
    check(layouts.some((x) => x.id === r.layout));
    resume.layout = r.layout;
  }
  if (r.sections)
    resume.sections = Object.fromEntries(
      Object.entries(r.sections).map(([key, item]) => {
        check(extras.includes(key));
        return [key, fields(item, ["title", "body"])];
      }),
    );
  for (const field of ["orders", "hiddenFields"]) {
    if (r[field])
      resume[field] = Object.fromEntries(
        Object.entries(r[field]).map(([id, order]) => {
          check(
            layouts.some((x) => x.id === id) &&
              Array.isArray(order) &&
              order.every(
                (k) => typeof k === "string" && Object.hasOwn(labels, k),
              ),
          );
          return [id, [...order]];
        }),
      );
  }
  const result = { resume, jobs };
  if (jobs) {
    result.posting = r.posting ?? "";
    check(typeof result.posting === "string");
    if (r.review) result.review = copyReview(r.review);
  }
  return result;
}
function copyReview(review) {
  const { date, posting, resume } = review;
  check([date, posting, resume].every(Number.isFinite));
  const result = { date, posting, resume, recommendations: [] };
  if (typeof review.plain === "string" && review.plain)
    return { ...result, plain: review.plain };
  Object.assign(result, fields(review, ["overview"]));
  for (const key of [
    "required",
    "preferred",
    "evidence",
    "gaps",
    "terminology",
  ]) {
    check(
      Array.isArray(review[key]) &&
        review[key].every((s) => typeof s === "string"),
    );
    result[key] = [...review[key]];
  }
  result.recommendations = review.recommendations.map(
    ({ text, section, status, index, identity }) => {
      check(
        typeof text === "string" &&
          ["personal", "experience", "education", "skills", "summary"].includes(
            section,
          ) &&
          ["resolved", "dismissed", "open"].includes(status),
      );
      const item = { text, section, status };
      if (Number.isInteger(index) && Number.isInteger(identity))
        Object.assign(item, { index, identity });
      return item;
    },
  );
  return result;
}
export function restore(data) {
  check(typeof data.jobs === "boolean");
  const { resume, posting, review } = snapshot(
    { ...data.resume, posting: data.posting, review: data.review },
    data.jobs,
  );
  return { ...blank(), ...resume, posting: posting ?? "", review };
}

export function encode(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
export const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export async function derive(
  password,
  salt = encode(crypto.getRandomValues(new Uint8Array(16))),
) {
  const bytes = decode(salt);
  check(bytes.length === 16);
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: bytes, iterations: 600000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  return { key, salt };
}
function cipher(credentials, iv) {
  const algorithm = { name: "AES-GCM", iv };
  if (credentials.device)
    algorithm.additionalData = encoder.encode(
      JSON.stringify([credentials.salt, credentials.device]),
    );
  return algorithm;
}
export async function seal(credentials, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    cipher(credentials, iv),
    credentials.key,
    encoder.encode(JSON.stringify(data)),
  );
  return JSON.stringify({
    salt: credentials.salt,
    device: credentials.device,
    iv: encode(iv),
    ciphertext: encode(new Uint8Array(encrypted)),
  });
}
export async function decrypt(credentials, raw) {
  const { iv, ciphertext } = JSON.parse(raw);
  const bytes = await crypto.subtle.decrypt(
    cipher(credentials, decode(iv)),
    credentials.key,
    decode(ciphertext),
  );
  return JSON.parse(new TextDecoder().decode(bytes));
}
