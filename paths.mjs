import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = dirname(fileURLToPath(import.meta.url));
export const toolchain = resolve(root, process.env.BLASTO_TOOLCHAIN || process.env.BLASTO_ROOT || process.env.BLASTO_REPO || ".blasto");
export const compiler = resolve(root, process.env.BLASTO_BIN || process.env.BLASTO_CLI ||
  join(toolchain, "target/release", process.platform === "win32" ? "blasto.exe" : "blasto"));
export const nodePage = join(root, "public", "node", "index.html");
