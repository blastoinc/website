import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { billingStore } from "./database.mjs";

const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const hyperdriveId = "0123456789abcdef0123456789abcdef";
const d1Id = "01234567-89ab-cdef-0123-456789abcdef";

// The D1 binding runs the production SQL and schema on SQLite.
async function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec(read("migrations/d1/0001_billing_records.sql"));
  const DB = { prepare: sql => ({ bind: (...params) => ({ all: async () => ({ results: db.prepare(sql).all(...params) }) }) }) };
  return { env: { BLASTO_DATABASE: "d1", DB }, count: async () => db.prepare("SELECT COUNT(*) AS n FROM billing_records").get().n };
}
async function mysql() {
  const { createConnection } = createRequire(new URL("hyperdrive/index.mjs", import.meta.url))("mysql2/promise");
  const url = new URL(process.env.MYSQL_TEST_URL);
  const HYPERDRIVE = { host: url.hostname, port: Number(url.port || 3306), user: url.username,
    password: decodeURIComponent(url.password), database: url.pathname.slice(1) };
  async function run(sql) {
    const client = await createConnection(HYPERDRIVE);
    try { return (await client.query(sql))[0]; } finally { await client.end(); }
  }
  await run("DROP TABLE IF EXISTS billing_records");
  await run(read("migrations/mysql/0001_billing_records.sql"));
  return { env: { BLASTO_DATABASE: "hyperdrive", HYPERDRIVE, connectMySQL: createConnection },
    count: async () => (await run("SELECT COUNT(*) AS n FROM billing_records"))[0].n };
}

for (const [name, start] of [["d1", d1], ["hyperdrive", mysql]]) {
  const skip = name === "hyperdrive" && !process.env.MYSQL_TEST_URL && "Set MYSQL_TEST_URL to a disposable database";

  test(name + " stores, replaces and expires records", { skip }, async () => {
    const { env, count } = await start();
    const store = billingStore(env);
    assert.equal(await store.get("subscription:sub_A"), null);
    await store.put("subscription:sub_A", "lic_1");
    await store.put("subscription:sub_a", "lic_2");
    assert.equal(await store.get("subscription:sub_A"), "lic_1");
    await store.put("subscription:sub_A", "lic_3");
    assert.equal(await store.get("subscription:sub_A"), "lic_3");
    assert.equal(await store.get("subscription:sub_a"), "lic_2");

    await store.put("event:old", "1", { expirationTtl: -1 });
    assert.equal(await store.get("event:old"), null);
    await store.put("event:new", "1", { expirationTtl: 60 });
    assert.equal(await store.get("event:new"), "1");
    assert.equal(await count(), 3);
  });

  test(name + " keeps webhook state across restarts", { skip }, async t => {
    const { env: database } = await start();
    const secret = randomUUID();
    const env = { ...database, STRIPE_WEBHOOK_SECRET: secret, BLASTO_INVITE_CODES: "CI-TEST",
      BLASTO_ADMIN_URL: "https://admin.example.org", BLASTO_ADMIN_API_KEY: randomUUID() };
    const calls = [];
    t.mock.method(globalThis, "fetch", async (url, options) => {
      calls.push([String(url), JSON.parse(options.body)]);
      return Response.json({ ok: true, license: { id: "lic_1" } });
    });
    // Each import has empty in-memory caches, like a new isolate.
    async function deliver(id, type, object) {
      const { handleBillingApi } = await import("./billing-api.mjs?isolate=" + randomUUID());
      const raw = JSON.stringify({ id, type, data: { object } });
      const time = Math.floor(Date.now() / 1000);
      const signature = createHmac("sha256", secret).update(time + "." + raw).digest("hex");
      const response = await handleBillingApi(new Request("https://blasto.dev/api/webhooks/stripe", {
        method: "POST", body: raw, headers: { "Stripe-Signature": "t=" + time + ",v1=" + signature },
      }), env);
      const body = await response.json();
      assert.equal(response.status, 200, JSON.stringify(body));
      return body;
    }
    const session = { subscription: "sub_1", payment_status: "paid", metadata: { invite_code: "CI-TEST",
      email: "ana@example.org", workspace_name: "Studio", selection: "pulse" } };
    assert.equal((await deliver("evt_1", "checkout.session.completed", session)).action, "provision");
    assert.equal((await deliver("evt_1", "checkout.session.completed", session)).duplicate, true);
    assert.equal((await deliver("evt_2", "invoice.payment_failed", { id: "in_1", subscription: "sub_1" })).action, "suspended");
    const end = Math.floor(Date.now() / 1000) + 366 * 86400;
    const invoice = { id: "in_1", subscription: "sub_1", period_end: end };
    assert.equal((await deliver("evt_3", "invoice.paid", invoice)).action, "active");
    assert.equal((await deliver("evt_3", "invoice.paid", invoice)).duplicate, true);
    assert.equal((await deliver("evt_4", "customer.subscription.deleted", { id: "sub_1" })).action, "revoked");
    assert.equal((await deliver("evt_5", "invoice.paid", invoice)).action, "ignored");
    assert.equal((await deliver("evt_6", "invoice.payment_succeeded", invoice)).action, "ignored");
    assert.deepEqual(calls[3][1], { status: "revoked" });
    assert.equal(calls[0][1].plan, "solo");
    assert.equal(calls[0][1].entitlements.max_users, 1);
    assert.equal(calls[0][1].entitlements.max_workers, 3);
    assert.deepEqual(calls[2][1], { status: "active", expires_at: new Date(end * 1000).toISOString() });
    assert.deepEqual(calls.map(([url]) => url), [
      "https://admin.example.org/api/admin/licenses",
      "https://admin.example.org/api/admin/licenses/lic_1/status",
      "https://admin.example.org/api/admin/licenses/lic_1/status",
      "https://admin.example.org/api/admin/licenses/lic_1/status",
    ]);
  });
}

test("existing installs keep BILLING_KV, and a selected database still reads its links", async () => {
  const records = new Map([["subscription:sub_kv", "lic_kv"]]);
  const BILLING_KV = { get: async key => records.get(key) ?? null, put: async (key, value) => records.set(key, value) };
  assert.equal(billingStore({}), undefined);
  assert.equal(billingStore({ BILLING_KV }), BILLING_KV);
  const { env } = await d1();
  const store = billingStore({ ...env, BILLING_KV });
  assert.equal(await store.get("subscription:sub_kv"), "lic_kv");
  await store.put("subscription:sub_new", "lic_new");
  assert.equal(await store.get("subscription:sub_new"), "lic_new");
  assert.equal(records.size, 1);
});

test("an incomplete database choice fails instead of dropping records", t => {
  const log = t.mock.method(console, "error", () => {});
  for (const env of [{ BLASTO_DATABASE: "d1" }, { BLASTO_DATABASE: "hyperdrive", HYPERDRIVE: {} },
    { BLASTO_DATABASE: "other" }, { BLASTO_DATABASE: "toString" }]) {
    assert.throws(() => billingStore(env), /database_not_configured/);
  }
  assert.equal(log.mock.callCount(), 4);
});

const setup = fileURLToPath(new URL("setup.mjs", import.meta.url));
const original = JSON.parse(read("wrangler.jsonc"));
function copyConfig(extra = {}) {
  const path = join(mkdtempSync(join(tmpdir(), "blasto-setup-")), "wrangler.json");
  writeFileSync(path, JSON.stringify({ ...original, ...extra }));
  return { path, load: () => JSON.parse(readFileSync(path, "utf8")) };
}
const run = (path, ...args) => spawnSync(process.execPath, [setup, "--config", path, ...args], { encoding: "utf8", input: "" });

test("setup writes each choice, switches cleanly and preserves other settings", () => {
  const kv_namespaces = [{ binding: "BILLING_KV", id: "existing" }];
  const { path, load } = copyConfig({ kv_namespaces, vars: { BLASTO_WEB_URL: "/pulse/" } });
  assert.equal(run(path, "--database", "d1", "--id", d1Id).status, 0);
  let config = load();
  assert.equal(config.main, "edge.mjs");
  assert.deepEqual(config.vars, { BLASTO_WEB_URL: "/pulse/", BLASTO_DATABASE: "d1" });
  assert.deepEqual(config.d1_databases, [{ binding: "DB", database_name: "blasto-website", database_id: d1Id, migrations_dir: "migrations/d1" }]);
  assert.equal(config.hyperdrive, undefined);

  const switched = run(path, "--database", "hyperdrive", "--id", hyperdriveId);
  assert.equal(switched.status, 0);
  assert.match(switched.stdout, /does not copy records/);
  config = load();
  assert.equal(config.main, "hyperdrive/index.mjs");
  assert.equal(config.vars.BLASTO_DATABASE, "hyperdrive");
  assert.deepEqual(config.compatibility_flags, ["nodejs_compat"]);
  assert.deepEqual(config.hyperdrive, [{ binding: "HYPERDRIVE", id: hyperdriveId }]);
  assert.equal(config.d1_databases, undefined);
  assert.deepEqual(config.kv_namespaces, kv_namespaces);
  assert.deepEqual(config.routes, original.routes);
  assert.deepEqual(config.assets, original.assets);
});

test("setup rejects bad input without changing the config", () => {
  const { path, load } = copyConfig();
  for (const args of [[], ["--database", "postgres", "--id", d1Id], ["--database", "d1", "--id", hyperdriveId], ["--unknown"]]) {
    assert.equal(run(path, ...args).status, 1, args.join(" "));
  }
  assert.deepEqual(load(), original);
});

test("interactive setup recommends Hyperdrive with MySQL and selects it by default", async () => {
  const { path, load } = copyConfig();
  const child = spawn(process.execPath, [setup, "--config", path]);
  const answers = [["Database [1]: ", "\n"], ["Hyperdrive configuration ID: ", hyperdriveId + "\n"]];
  let output = "";
  child.stdout.setEncoding("utf8").on("data", chunk => {
    output += chunk;
    if (answers.length && output.includes(answers[0][0])) child.stdin.write(answers.shift()[1]);
  });
  const status = await new Promise(resolve => child.on("close", resolve));
  assert.equal(status, 0, output);
  assert.match(output, /1\. hyperdrive: Hyperdrive with MySQL \(recommended\)\. More reliable than D1\./);
  assert.match(output, /2\. d1: Cloudflare D1\. Supported/);
  assert.match(output, /--caching-disabled/);
  assert.equal(load().vars.BLASTO_DATABASE, "hyperdrive");
});
