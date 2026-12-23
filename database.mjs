// Billing state behind the KV get and put calls used by billing-api.mjs.
// BLASTO_DATABASE selects the backend. Unset keeps the original BILLING_KV.
const insert = "INSERT INTO billing_records (record_key, record_value, expires_at) VALUES (?, ?, ?) ";
const backends = {
  hyperdrive: {
    ready: env => env.HYPERDRIVE && env.connectMySQL,
    upsert: insert + "ON DUPLICATE KEY UPDATE record_value = VALUES(record_value), expires_at = VALUES(expires_at)",
    async query(env, sql, params) {
      const { host, port, user, password, database } = env.HYPERDRIVE;
      // Workers forbid the eval that mysql2 otherwise uses to parse rows.
      const client = await env.connectMySQL({ host, port, user, password, database, disableEval: true });
      try {
        return (await client.query(sql, params))[0];
      } finally {
        await client.end();
      }
    },
  },
  d1: {
    ready: env => env.DB,
    upsert: insert + "ON CONFLICT (record_key) DO UPDATE SET record_value = excluded.record_value, expires_at = excluded.expires_at",
    query: async (env, sql, params) => (await env.DB.prepare(sql).bind(...params).all()).results,
  },
};

export function billingStore(env) {
  const choice = env.BLASTO_DATABASE;
  if (!choice) return env.BILLING_KV;
  const backend = Object.hasOwn(backends, choice) && backends[choice];
  // Falling back to memory here would silently drop license links.
  if (!backend || !backend.ready(env)) {
    console.error("BLASTO_DATABASE is unknown or its binding is missing. Run node setup.mjs.", choice);
    throw Error("database_not_configured");
  }
  async function query(sql, params) {
    try {
      return await backend.query(env, sql, params);
    } catch (error) {
      console.error("Billing database query failed", choice, error.code ?? error.message);
      throw error;
    }
  }
  return {
    async get(key) {
      const rows = await query("SELECT record_value FROM billing_records WHERE record_key = ? AND (expires_at IS NULL OR expires_at > ?)",
        [key, Date.now()]);
      // Installs that move from KV keep their existing subscription links.
      return rows[0]?.record_value ?? await env.BILLING_KV?.get(key) ?? null;
    },
    async put(key, value, { expirationTtl } = {}) {
      const now = Date.now();
      await query(backend.upsert, [key, value, expirationTtl ? now + expirationTtl * 1000 : null]);
      if (!expirationTtl) return;
      // The record is saved. A failed cleanup must not fail the webhook.
      await query("DELETE FROM billing_records WHERE expires_at <= ?", [now]).catch(() => {});
    },
  };
}
