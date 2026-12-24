#!/usr/bin/env node
// Refresh the language guide reference from blastoinc/blasto compiler metadata.
// Usage:
//   node scripts/sync-blasto-guide.mjs
//   node scripts/sync-blasto-guide.mjs --compiler /path/to/blasto
//   node scripts/sync-blasto-guide.mjs --from docs/generated/docs/reference.json
//   node scripts/sync-blasto-guide.mjs --build /path/to/blasto
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { applyGuideMarkdown, loadReference, REFERENCE_PATH } from "../guide-reference.mjs";
import { root } from "../paths.mjs";

const GITHUB_JSON = "https://raw.githubusercontent.com/blastoinc/blasto/main/docs/generated/docs/reference.json";

function arg(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? null : process.argv[index + 1];
}

function runCompiler(bin) {
  const output = execFileSync(bin, ["doc", "--reference", "--json"], {
    encoding: "utf8", timeout: 120000, maxBuffer: 8 * 1024 * 1024,
  });
  return JSON.parse(output);
}

function buildCompiler(checkout) {
  execFileSync("cargo", ["build", "--release", "--locked", "--manifest-path", join(checkout, "Cargo.toml")], {
    cwd: checkout, stdio: "inherit", timeout: 600000,
  });
  return join(checkout, "target/release", process.platform === "win32" ? "blasto.exe" : "blasto");
}

async function downloadReference() {
  const response = await fetch(GITHUB_JSON);
  if (!response.ok) throw new Error("Could not download " + GITHUB_JSON + " (" + response.status + ")");
  return JSON.parse(await response.text());
}

function validate(data) {
  const scratch = mkdtempSync(join(tmpdir(), "blasto-reference-"));
  const path = join(scratch, "reference.json");
  try {
    writeFileSync(path, JSON.stringify(data));
    return loadReference(path);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

const from = arg("--from");
const compiler = arg("--compiler") || process.env.BLASTO_DOC_BIN;
const checkout = arg("--build");
let data;
if (from) data = JSON.parse(readFileSync(resolve(from), "utf8"));
else if (checkout) data = runCompiler(buildCompiler(resolve(checkout)));
else if (compiler) data = runCompiler(resolve(compiler));
else data = await downloadReference();

const reference = validate(data);
mkdirSync(join(root, "data"), { recursive: true });
writeFileSync(REFERENCE_PATH, JSON.stringify(reference, null, 2) + "\n");

const guidePath = join(root, "public/blasto/guide.md");
writeFileSync(guidePath, applyGuideMarkdown(readFileSync(guidePath, "utf8"), reference));

console.log("Wrote " + REFERENCE_PATH);
console.log(reference.commands.length + " CLI commands, " + reference.modules.length +
  " stdlib modules, " + reference.builtins.length + " builtins, " + reference.errors.length + " error codes.");
