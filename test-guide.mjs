// Run every program in the Markdown language guide and check that the page
// shows the same code, output and sections.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { root, compiler } from "./paths.mjs";
import { GUIDE_MD_MARK, injectGuideReference, loadReference } from "./guide-reference.mjs";

const guide = readFileSync(join(root, "public/blasto/guide.md"), "utf8").replaceAll("\r\n", "\n");
const tutorial = guide.split(GUIDE_MD_MARK)[0];
const index = readFileSync(join(root, "public/llms.txt"), "utf8");
const cwd = mkdtempSync(join(tmpdir(), "blasto-guide-"));
const options = { cwd, encoding: "utf8", timeout: 120000 };
const run = (...args) => execFileSync(compiler, args, options).replaceAll("\r\n", "\n");
const decode = text => text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"')
  .replaceAll("&#39;", "'").replaceAll("&amp;", "&");
// Values for the programs whose main function takes inputs.
const inputs = [["main(price: u32, quantity: u32)", ["5", "3"]], ["main(bags: u16)", ["3"]]];

try {
  const compiled = execFileSync(compiler, ["run", "guide.blasto"], { cwd: root, encoding: "utf8", timeout: 60000 });
  const html = injectGuideReference(compiled);
  const blocks = [...tutorial.matchAll(/^```(\w+)\n([\s\S]*?)\n```$/gm)].map(([, type, text]) => ({ type, text }));
  const shown = [...html.matchAll(/<pre(?: id="code-[\w-]+" tabindex="0")?(?: data-guide-example)?>([\s\S]*?)<\/pre>/g)]
    .filter(match => !match[0].includes("data-guide-example"))
    .map(match => decode(match[1]));
  assert.deepEqual(blocks.map(block => block.text), shown, "The page and the Markdown guide show different code");

  let programs = 0;
  blocks.forEach(({ type, text }, i) => {
    if (type !== "blasto") return;
    // The import example names its library prices.blasto.
    const library = !text.includes("function main(");
    const file = library ? "prices.blasto" : "main.blasto";
    writeFileSync(join(cwd, file), text + "\n");
    if (library) return;
    const args = inputs.find(([signature]) => text.includes(signature))?.[1] ?? [];
    const output = blocks[i + 1]?.type === "output" ? blocks[i + 1].text : null;
    // Programs without a printed result need a service, so only check them.
    if (output === null) assert.deepEqual(JSON.parse(run("check", file, "--json")), { ok: true });
    else assert.equal(run("run", file, "--", ...args), output + "\n", text);
    if (/^test[(.]/m.test(text)) assert.equal(JSON.parse(run("test", file, "--json")).ok, true, text);
    if (/^\/\/\/ test\(/m.test(text)) assert.equal(JSON.parse(run("test", file, "--doc", "--json")).ok, true, text);
    programs++;
  });
  assert.ok(programs >= 20, "Expected the guide programs");

  const headings = text => [...text.matchAll(/<h2 id="[\w-]+-title">([^<]+)<\/h2>/g)].map(match => match[1]);
  const sections = ["Quick start", "Syntax and types", "Functions and modules", "Error handling", "Testing",
    "Standard library", "Built-in functions and types", "Error codes", "Cloudflare Workers and WASI", "CLI reference"];
  assert.deepEqual(headings(html), sections);
  assert.deepEqual([...tutorial.matchAll(/^## (.+)$/gm)].map(match => match[1]), ["Rules for writing Blasto", ...sections]);
  assert.deepEqual([...html.matchAll(/<li><a href="#[\w-]+">([^<]+)<\/a><\/li>/g)].map(match => match[1]).slice(0, sections.length), sections);
  for (const link of ["/blasto/guide.md", "/llms.txt"]) assert.ok(html.includes('<a href="' + link + '">'), link);
  assert.doesNotMatch(html, /<style\b|\s(?:style|on\w+)\s*=|<script\b(?![^>]*\bsrc=)/i);
  assert.doesNotMatch(html + guide + index, /\u2014/u);
  assert.doesNotMatch(guide.replace(/^```[\s\S]*?^```$/gm, "").replace(/`[^`\n]+`/g, ""), /<\/?[a-z][^>]*>/i, "Keep HTML out of guide.md");

  const reference = loadReference();
  assert.ok(html.includes('id="cli"'));
  assert.ok(html.includes('id="guide-search"'));
  assert.equal(reference.modules.length >= 110, true);
  for (const name of ["blasto:mysql", "blasto:mongodb", "blasto:postgres", "blasto:sql", "blasto:redis"]) {
    assert.ok(reference.modules.some(module => module.name === name), name);
    assert.ok(html.includes("<code>" + name + "</code>"), name);
  }
  assert.match(html, /SQLite/);
  for (const command of reference.commands) {
    assert.ok(html.includes(command.command.replaceAll("<", "&lt;").replaceAll(">", "&gt;")), command.command);
  }
  for (const command of ["blasto spec --help", "blasto spec check", "blasto spec describe", "blasto spec ask"]) {
    assert.ok(html.includes(command), command);
  }
  assert.equal((html.match(/data-guide-item="stdlib"/g) ?? []).length >= reference.modules.length, true);
  assert.equal((html.match(/data-guide-item="builtins"/g) ?? []).length, reference.builtins.length);
  assert.equal((html.match(/data-guide-item="errors"/g) ?? []).length, reference.errors.length);
  assert.equal((html.match(/data-guide-item="cli"/g) ?? []).length, reference.commands.length);
  assert.ok(guide.includes(GUIDE_MD_MARK));
  assert.ok(guide.includes("blasto:mysql"));
  assert.ok(guide.includes("blasto spec ask"));

  // llms.txt is a title, a summary and lists of links.
  assert.match(index, /^# Blasto\n\n> [^\n]+\n/);
  for (const path of ["/blasto/guide.md", "/", "/blasto/", "/blasto/guide/", "/vibe/", "/bots/", "/pulse/", "/core/", "/node/",
    "/app-forge/", "/pricing/", "/videos/", "/blog/", "/updates/"]) {
    assert.ok(index.includes("](https://blasto.dev" + path + ")"), "llms.txt is missing " + path);
  }
  assert.ok(index.includes("](https://github.com/blastoinc)"));
  assert.ok(html.includes('href="https://github.com/blastoinc"'));
  assert.ok(guide.includes("](https://github.com/blastoinc)"));
  assert.doesNotMatch(html + guide + index, /\]\(https:\/\/github\.com\/blastoinc\/|href="https:\/\/github\.com\/blastoinc\/(?!bugs")/);
  const types = readFileSync(join(root, "public/_headers"), "utf8");
  assert.ok(types.includes("/blasto/guide.md\n  Content-Type: text/markdown; charset=utf-8"));
  assert.ok(types.includes("/llms.txt\n  Content-Type: text/plain; charset=utf-8"));
  console.log("Checked " + programs + " language guide programs against the page and guide.md.");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
