import { readFileSync } from "node:fs";

const bytes = readFileSync(
  new URL("../generated/blasto/program.wasm", import.meta.url),
);
export default new WebAssembly.Module(bytes);
