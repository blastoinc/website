// Choose the website database and write it to wrangler.jsonc. This creates no
// Cloudflare resources and sends nothing over the network.
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const wrangler = "npx --yes wrangler@4.176.0 ";
const choices = {
  hyperdrive: {
    label: "Hyperdrive with MySQL (recommended). More reliable than D1.",
    idName: "Hyperdrive configuration ID",
    id: /^[0-9a-f]{32}$/i,
    create: wrangler + 'hyperdrive create blasto-website --caching-disabled --connection-string="mysql://USER:PASSWORD@HOST:3306/DATABASE"',
    next: ["npm ci --prefix hyperdrive", "mysql --host HOST --user USER --password DATABASE < migrations/mysql/0001_billing_records.sql"],
  },
  d1: {
    label: "Cloudflare D1. Supported and fine for many cases.",
    idName: "D1 database ID",
    id: /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,
    create: wrangler + "d1 create blasto-website",
    next: [wrangler + "d1 migrations apply blasto-website --remote"],
  },
};
const names = Object.keys(choices);

function stop(message) {
  console.error(message);
  process.exit(1);
}

let values;
try {
  ({ values } = parseArgs({ options: { database: { type: "string" }, id: { type: "string" }, config: { type: "string" } } }));
} catch (error) {
  stop(error.message);
}
let { database, id } = values;
const path = values.config ?? fileURLToPath(new URL("wrangler.jsonc", import.meta.url));

if (!database || !id) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  let answered = false;
  prompt.on("close", () => {
    if (!answered) stop("Pass --database " + names.join("|") + " and --id. Hyperdrive with MySQL is recommended.");
  });
  if (!database) {
    console.log("Choose the database for billing state:");
    names.forEach((name, index) => console.log("  " + (index + 1) + ". " + name + ": " + choices[name].label));
    const answer = (await prompt.question("Database [1]: ")).trim().toLowerCase() || "1";
    database = names[Number(answer) - 1] ?? answer;
  }
  if (Object.hasOwn(choices, database) && !id) {
    console.log("If you need to create one, run this in another terminal:\n  " + choices[database].create);
    id = await prompt.question(choices[database].idName + ": ");
  }
  answered = true;
  prompt.close();
}
if (!Object.hasOwn(choices, database)) stop("Unknown database. Use " + names.join(" or ") + ".");
id = id.trim();
if (!choices[database].id.test(id)) stop("Invalid " + choices[database].idName + ".");

const config = JSON.parse(readFileSync(path, "utf8"));
const previous = config.vars?.BLASTO_DATABASE;
const flags = new Set(config.compatibility_flags);
const hyperdrive = (config.hyperdrive ?? []).filter(item => item.binding !== "HYPERDRIVE");
const d1 = (config.d1_databases ?? []).filter(item => item.binding !== "DB");
if (database === "hyperdrive") {
  hyperdrive.push({ binding: "HYPERDRIVE", id });
  flags.add("nodejs_compat");
} else {
  d1.push({ binding: "DB", database_name: "blasto-website", database_id: id, migrations_dir: "migrations/d1" });
}
config.main = database === "hyperdrive" ? "hyperdrive/index.mjs" : "edge.mjs";
config.vars = { ...config.vars, BLASTO_DATABASE: database };
// JSON.stringify omits undefined, which removes a section that is now empty.
config.compatibility_flags = flags.size ? [...flags] : undefined;
config.hyperdrive = hyperdrive.length ? hyperdrive : undefined;
config.d1_databases = d1.length ? d1 : undefined;
writeFileSync(path, JSON.stringify(config, null, 2) + "\n");

console.log("Saved BLASTO_DATABASE=" + database + ". Before you deploy, run:");
for (const command of choices[database].next) console.log("  " + command);
if (previous && previous !== database) {
  console.log("Setup does not copy records. Copy billing_records from " + previous + " first, or existing subscriptions lose their license links.");
}
