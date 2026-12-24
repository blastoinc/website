// Render the compiler reference catalog into the language guide.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./paths.mjs";

export const REFERENCE_PATH = join(root, "data/blasto-reference.json");
export const CLI_MARK = "<!--BLASTO_CLI_REFERENCE-->";
export const STDLIB_MARK = "<!--BLASTO_STDLIB_REFERENCE-->";
export const BUILTIN_MARK = "<!--BLASTO_BUILTIN_REFERENCE-->";
export const ERROR_MARK = "<!--BLASTO_ERROR_REFERENCE-->";
export const GUIDE_MD_MARK = "<!-- generated compiler reference -->";

export const LANGUAGE_TYPES = [
  ["u8 u16 u32 u64", "Whole numbers from zero up. Use u32 for counts."],
  ["i8 i16 i32 i64", "Whole numbers that can be negative."],
  ["float", "Numbers with a fraction. Write 3.0, not 3. Keep money in whole cents."],
  ["string", "Text."],
  ["boolean", "True or false."],
  ["bytes", "Raw data."],
  ["u32[]", "A list of one type."],
  ["Map<string, u32>", "A value for each key, sorted by key."],
  ["Set<string>", "One of each value."],
  ["interface", "Named fields that belong together."],
  ["enum", "One choice from a fixed list."],
];

const CATEGORY_LABELS = {
  run: "Run a program",
  check: "Check types",
  test: "Run tests",
  docs: "Read documentation",
  build: "Build a program",
  serve: "Serve routes",
  map: "Map a project",
  spec: "Check a spec",
  project: "Create a project",
  d1: "Work with D1",
  review: "Review a change",
  import: "Import other languages",
  connect: "Connect a service",
  alerts: "Receive alerts",
  editor: "Use an editor",
  repair: "Repair a program",
  help: "Show help",
};

const escape = text => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function loadReference(path = REFERENCE_PATH) {
  const data = JSON.parse(readFileSync(path, "utf8"));
  if (data?.schema !== "blasto.reference.v1" || data.ok !== true) {
    throw new Error("Expected blasto.reference.v1 metadata");
  }
  if (!Array.isArray(data.commands) || !Array.isArray(data.modules) ||
      !Array.isArray(data.builtins) || !Array.isArray(data.errors)) {
    throw new Error("Reference metadata is missing commands, modules, builtins or errors");
  }
  return data;
}

export function slug(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item";
}

function uniqueId(used, prefix, text) {
  const base = prefix + slug(text);
  let id = base;
  let n = 2;
  while (used.has(id)) id = base + "-" + n++;
  used.add(id);
  return id;
}

function codeBlock(id, title, source) {
  return `<div class="commands">
          <div class="pane-head"><code>${escape(title)}</code><button type="button" data-copy="code-${escape(id)}" aria-live="polite" hidden>Copy</button></div>
          <pre id="code-${escape(id)}" tabindex="0" data-guide-example>${escape(source)}</pre>
        </div>`;
}

function flagsTable(flags) {
  if (!flags?.length) return "";
  const rows = flags.map(flag => `<tr><td><code>${escape(flag.name)}</code></td><td>${escape(flag.description)}</td></tr>`).join("");
  return `<div class="guide-table" tabindex="0" role="region" aria-label="Command flags"><table>
          <thead><tr><th scope="col">Flag</th><th scope="col">What it does</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>`;
}

function examples(used, prefix, items, title) {
  return (items ?? []).map((example, index) => codeBlock(uniqueId(used, prefix, title + "-" + index), title, example)).join("\n        ");
}

export function renderCli(reference, used = new Set()) {
  const groups = new Map();
  for (const command of reference.commands) {
    const category = command.category || "help";
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(command);
  }
  const nav = [...groups.keys()].map(category =>
    `<li><a href="#cli-${escape(slug(category))}">${escape(CATEGORY_LABELS[category] || category)}</a></li>`).join("");
  const sections = [...groups.entries()].map(([category, commands]) => {
    const items = commands.map(command => {
      const id = uniqueId(used, "cli-", command.command);
      return `<article class="guide-ref-item" id="${id}" data-guide-item="cli">
          <h4><a href="#${id}"><code>${escape(command.command)}</code></a></h4>
          <p>${escape(command.summary)}</p>
          ${flagsTable(command.flags)}
          ${examples(used, "cli-ex-", command.examples, "Terminal")}
        </article>`;
    }).join("\n        ");
    return `<section class="guide-ref-group" id="cli-${escape(slug(category))}" data-guide-group="cli">
          <h3>${escape(CATEGORY_LABELS[category] || category)}</h3>
          ${items}
        </section>`;
  }).join("\n        ");
  return `<nav class="guide-ref-nav" aria-label="CLI command categories"><ol>${nav}</ol></nav>
        ${sections}`;
}

function targetList(targets = {}) {
  return ["native", "workers", "wasi", "browser"].filter(name => targets[name]).join(", ") || "none";
}

export function renderStdlib(reference, used = new Set()) {
  const nav = reference.modules.map(module => {
    const short = module.name.replace(/^blasto:/, "");
    return `<li><a href="#stdlib-${escape(slug(short))}"><code>${escape(module.name)}</code></a></li>`;
  }).join("");
  const modules = reference.modules.map(module => {
    const short = module.name.replace(/^blasto:/, "");
    const id = "stdlib-" + slug(short);
    used.add(id);
    const functions = (module.functions ?? []).map(fn => {
      const fid = uniqueId(used, id + "-", fn.name);
      return `<article class="guide-ref-item" id="${fid}" data-guide-item="stdlib">
          <h4><a href="#${fid}"><code>${escape(fn.signature || fn.name)}</code></a></h4>
          <p>${escape(fn.description)}</p>
          ${codeBlock(uniqueId(used, fid + "-ex-", fn.name), module.name, fn.example)}
        </article>`;
    }).join("\n          ");
    const options = (module.options ?? []).length
      ? `<h4>Module options</h4>
          <div class="guide-table" tabindex="0" role="region" aria-label="Module options"><table>
          <thead><tr><th scope="col">Option</th><th scope="col">What it does</th></tr></thead>
          <tbody>${module.options.map(option => `<tr><td><code>${escape(option.name)}</code></td><td>${escape(option.description)}</td></tr>`).join("")}</tbody>
        </table></div>`
      : "";
    return `<section class="guide-ref-group" id="${id}" data-guide-group="stdlib" data-guide-item="stdlib">
          <h3><a href="#${id}"><code>${escape(module.name)}</code></a></h3>
          <p>${escape(module.summary)}</p>
          <p>Runs on these targets: <code>${escape(targetList(module.targets))}</code></p>
          ${codeBlock(uniqueId(used, id + "-mod-", short), module.name, module.example)}
          ${options}
          ${functions}
        </section>`;
  }).join("\n        ");
  return `<nav class="guide-ref-nav guide-ref-modules" aria-label="Jump to a standard library module"><ol>${nav}</ol></nav>
        ${modules}`;
}

export function renderBuiltins(reference, used = new Set()) {
  const types = LANGUAGE_TYPES.map(([name, description]) => {
    const id = uniqueId(used, "type-", name);
    return `<article class="guide-ref-item" id="${id}" data-guide-item="types">
          <h4><a href="#${id}"><code>${escape(name)}</code></a></h4>
          <p>${escape(description)}</p>
        </article>`;
  }).join("\n        ");
  const groups = new Map();
  for (const builtin of reference.builtins) {
    const group = builtin.name.includes(".") ? builtin.name.split(".")[0] : builtin.name;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(builtin);
  }
  const functions = [...groups.entries()].map(([group, items]) => {
    const body = items.map(builtin => {
      const id = uniqueId(used, "builtin-", builtin.name);
      const signature = `${builtin.name}(${(builtin.inputs ?? []).join(", ")}): ${builtin.result}`;
      return `<article class="guide-ref-item" id="${id}" data-guide-item="builtins">
          <h4><a href="#${id}"><code>${escape(signature)}</code></a></h4>
          <p>${escape(builtin.description)}</p>
          ${codeBlock(uniqueId(used, id + "-ex-", builtin.name), builtin.name, builtin.example)}
        </article>`;
    }).join("\n          ");
    return `<section class="guide-ref-group" id="builtins-${escape(slug(group))}" data-guide-group="builtins">
          <h3><code>${escape(group)}</code></h3>
          ${body}
        </section>`;
  }).join("\n        ");
  return `<section class="guide-ref-group" id="types" data-guide-group="types">
          <h3>Language types in the reference</h3>
          ${types}
        </section>
        ${functions}`;
}

export function renderErrors(reference, used = new Set()) {
  return reference.errors.map(error => {
    const id = uniqueId(used, "error-", error.code);
    return `<article class="guide-ref-item" id="${id}" data-guide-item="errors">
          <h4><a href="#${id}"><code>${escape(error.code)}</code></a></h4>
          <p>${escape(error.description)}</p>
          ${codeBlock(uniqueId(used, id + "-ex-", error.code), "Terminal", error.example)}
        </article>`;
  }).join("\n        ");
}

export function renderGuideMarkdown(reference) {
  const lines = [GUIDE_MD_MARK, "", "## Complete compiler reference", "",
    "This appendix is generated from `blasto doc --reference --json`.", ""];
  lines.push("### CLI commands", "");
  let category = "";
  for (const command of reference.commands) {
    if (command.category !== category) {
      category = command.category;
      lines.push("#### " + (CATEGORY_LABELS[category] || category), "");
    }
    lines.push("- `" + command.command + "`: " + command.summary);
    for (const flag of command.flags ?? []) lines.push("  - `" + flag.name + "`: " + flag.description);
    for (const example of command.examples ?? []) {
      lines.push("", "```sh", example, "```", "");
    }
  }
  lines.push("### Standard library modules", "");
  for (const module of reference.modules) {
    lines.push("#### `" + module.name + "`", "", module.summary, "",
      "Runs on: " + targetList(module.targets) + ".", "", "```blasto", module.example, "```", "");
    for (const option of module.options ?? []) lines.push("- `" + option.name + "`: " + option.description);
    if (module.options?.length) lines.push("");
    for (const fn of module.functions ?? []) {
      lines.push("- `" + (fn.signature || fn.name) + "`: " + fn.description, "", "```blasto", fn.example, "```", "");
    }
  }
  lines.push("### Built-in types", "");
  for (const [name, description] of LANGUAGE_TYPES) lines.push("- `" + name + "`: " + description);
  lines.push("", "### Built-in functions", "");
  for (const builtin of reference.builtins) {
    lines.push("- `" + builtin.name + "(" + (builtin.inputs ?? []).join(", ") + "): " + builtin.result + "`: " + builtin.description,
      "", "```blasto", builtin.example, "```", "");
  }
  lines.push("### Error codes", "");
  for (const error of reference.errors) {
    lines.push("- `" + error.code + "`: " + error.description, "", "```sh", error.example, "```", "");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

export function injectGuideReference(html, reference = loadReference()) {
  const used = new Set();
  const replacements = [
    [CLI_MARK, renderCli(reference, used)],
    [STDLIB_MARK, renderStdlib(reference, used)],
    [BUILTIN_MARK, renderBuiltins(reference, used)],
    [ERROR_MARK, renderErrors(reference, used)],
  ];
  let output = html;
  for (const [mark, fragment] of replacements) {
    if (!output.includes(mark)) throw new Error("Guide HTML is missing " + mark);
    output = output.replace(mark, fragment);
  }
  return output;
}

export function applyGuideMarkdown(markdown, reference = loadReference()) {
  const start = markdown.indexOf(GUIDE_MD_MARK);
  const head = (start === -1 ? markdown : markdown.slice(0, start)).trimEnd() + "\n\n";
  return head + renderGuideMarkdown(reference);
}
