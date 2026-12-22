import { root, compiler, nodePage } from "./paths.mjs";
// Build the reviewed greeting. Keep the server module outside public assets.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const source = "greeting.blasto";
const blasto = (...args) => execFileSync(compiler, args, { cwd: root, stdio: "inherit" });
blasto("test", source);
blasto("test", source, "--target", "wasm32-wasip1");

const generated = join(root, "generated");
const destination = join(generated, "greeting");
mkdirSync(generated, { recursive: true });
const scratch = mkdtempSync(join(generated, "build-"));
try {
  // The CLI needs a fresh destination. Replace only known generated files
  // after compilation succeeds and the private route matches our adapter.
  const output = join(scratch, "greeting");
  blasto("build", source, "--emit=worker", "--release", "-o", output);
  assert.deepEqual(JSON.parse(readFileSync(join(output, "routes.json"), "utf8")), [{
    method: "GET", path: "/api/greeting", field: "greeting", result: "string",
    params: [{ name: "hour", max: 23 }],
  }]);
  mkdirSync(destination, { recursive: true });
  for (const file of ["program.wasm", "worker.mjs", "routes.json", "wrangler.jsonc"]) {
    renameSync(join(output, file), join(destination, file));
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

// Render the desktop installer page independently of the reference build.
const html = execFileSync(compiler, ["run", "node.blasto"], { cwd: root, encoding: "utf8", timeout: 60000 });
assert.match(html, /^<!doctype html>\n[\s\S]*<\/html>\n$/);
mkdirSync(dirname(nodePage), { recursive: true });
writeFileSync(nodePage, html);
