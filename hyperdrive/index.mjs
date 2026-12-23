// Worker entry for BLASTO_DATABASE=hyperdrive. Keeping the driver out of
// edge.mjs leaves every other install free of npm dependencies.
import { createConnection } from "mysql2/promise";
import worker from "../edge.mjs";

export default {
  fetch: (request, env, ctx) => worker.fetch(request, { ...env, connectMySQL: createConnection }, ctx),
};
