import { parentPort, workerData } from "node:worker_threads";
// When run directly, exercise this adapter with all three browser programs.
if (!parentPort) {
  await import("./test-demos.mjs");
} else {
  switch (workerData) {
    case "hello": await import("./public/demos/workers/hello.js"); break;
    case "gate": await import("./public/demos/workers/gate.js"); break;
    case "cart": await import("./public/demos/workers/cart.js"); break;
    default: throw new Error("Unknown demo");
  }
  globalThis.postMessage = value => parentPort.postMessage(value);
  parentPort.on("message", data => globalThis.onmessage({ data }));
}
