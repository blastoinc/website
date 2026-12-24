import { createHash } from "node:crypto";
import { mkdirSync, chmodSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";

// Use BLASTO_BIN or blasto on PATH only; never a fixed /tmp location.
const compiler = process.env.BLASTO_BIN || "blasto";
const entry = "blasto/main.blasto";
const target = ["--target", "wasm32-wasip1"];
const output = "generated/blasto/program.wasm";
process.env.PATH = join(homedir(), ".cargo/bin") + delimiter + process.env.PATH;

function run(...args) {
  const result = spawnSync(compiler, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const manifest = "generated/blasto/SHA256SUMS";
// The entry file imports the other modules in blasto/. Record every source.
const sources = readdirSync("blasto").filter(file => file.endsWith(".blasto")).sort().map(file => "blasto/" + file);
function checksums() {
  return [...sources, output].map(path =>
    createHash("sha256").update(readFileSync(path)).digest("hex") + "  " + path + "\n").join("");
}

if (process.argv.includes("--check")) {
  if (readFileSync(manifest, "utf8") !== checksums()) {
    throw new Error("Worker source or Wasm changed. Run node scripts/build-blasto.mjs");
  }
} else if (process.argv.includes("--test-only")) {
  run("test", entry);
  run("test", entry, ...target);
} else {
  mkdirSync("generated/blasto", { recursive: true });
  run("build", entry, ...target, "--release", "-o", output);
  chmodSync(output, 0o644);
  writeFileSync(manifest, checksums());
}
