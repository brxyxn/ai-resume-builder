import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  readdirSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const out = "../src/news/web/static/";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const manifest = {};
function asset(name, data) {
  const hash = createHash("sha256").update(data).digest("hex").slice(0, 16);
  const filename = name.replace(/(\.[^.]+)$/, "." + hash + "$1");
  manifest[name] = filename;
  writeFileSync(out + filename, data);
}
for (const file of readdirSync("assets"))
  asset(file, readFileSync("assets/" + file));
asset("htmx.js", readFileSync("node_modules/htmx.org/dist/htmx.min.js"));
asset("htmx-license.txt", readFileSync("node_modules/htmx.org/LICENSE"));
asset("board.js", readFileSync("board.js"));
let css = readFileSync("styles.css", "utf8");
for (const [key, value] of Object.entries(manifest))
  css = css.replaceAll("url(" + key + ")", "url(" + value + ")");
asset(
  "board.css",
  execFileSync("tailwindcss", ["-i", "-", "--minify"], { input: css }),
);
writeFileSync(out + "manifest.json", JSON.stringify(manifest));
