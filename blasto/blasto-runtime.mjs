import program from "#program";

// Implement the WASI Preview 1 imports used by generated programs. Give each
// invocation fresh memory, argv and stdout. Never compile code from a request.
export function invoke(op, input = "") {
  if (op.includes("\0") || input.includes("\0")) throw new Error("Invalid WASI argument");
  const values = [op, input];
  const maxBytes = 65536;
  const encoder = new TextEncoder();
  const args = ["blasto", ...values].map((s) => encoder.encode(s + "\0"));
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  let output = "";
  let remaining = maxBytes + 1; // Include the final newline from println!
  const exit = new Error("normal exit");
  const memory = () =>
    new DataView(instance.exports.memory.buffer);
  const instance = new WebAssembly.Instance(program, {
    wasi_snapshot_preview1: {
      args_sizes_get(count, size) {
        memory().setUint32(count, args.length, true);
        memory().setUint32(
          size,
          args.reduce((n, s) => n + s.length, 0),
          true,
        );
        return 0;
      },
      args_get(argv, offset) {
        const view = memory();
        for (const arg of args) {
          view.setUint32(argv, offset, true);
          new Uint8Array(view.buffer, offset, arg.length).set(arg);
          argv += 4;
          offset += arg.length;
        }
        return 0;
      },
      environ_sizes_get(count, size) {
        memory().setUint32(count, 0, true);
        memory().setUint32(size, 0, true);
        return 0;
      },
      environ_get() {
        return 0;
      },
      clock_time_get(clock, _precision, ptr) {
        const ms = clock === 1 ? performance.now() : Date.now();
        memory().setBigUint64(ptr, BigInt(Math.floor(ms)) * 1000000n, true);
        return 0;
      },
      fd_write(fd, vectors, count, written) {
        if (fd !== 1) return 8; // EBADF
        const view = memory();
        let total = 0;
        for (let i = 0; i < count; i++) {
          const ptr = view.getUint32(vectors + 8 * i, true);
          const size = view.getUint32(vectors + 8 * i + 4, true);
          if (size > remaining)
            throw new RangeError(`Blasto output exceeds ${maxBytes} bytes`);
          remaining -= size;
          output += decoder.decode(new Uint8Array(view.buffer, ptr, size), {
            stream: true,
          });
          total += size;
        }
        view.setUint32(written, total, true);
        return 0;
      },
      proc_exit(code) {
        if (code === 0) throw exit;
        throw new Error("WASI command failed");
      },
    },
  });
  try {
    instance.exports._start();
  } catch (error) {
    if (error !== exit) throw error;
  }
  output += decoder.decode();
  if (!output.endsWith("\n")) throw new Error("Missing output");
  const result = output.slice(0, -1);
  // An unknown operation is a server fault, never a valid decision.
  if (result === "err:unknown_op") throw new Error("Unknown Blasto operation: " + op);
  return result;
}

export function decide(op, fields) {
  return JSON.parse(invoke(op, JSON.stringify(fields)));
}

export function route(request) {
  const { pathname, search } = new URL(request.url);
  return invoke("route", JSON.stringify({ path: pathname, method: request.method, extra: Boolean(search || request.body) }));
}

// Keep JS UTF-16 length and whitespace semantics. Only the email structure
// matters to policy, so avoid passing a potentially oversized address.
export function address(value) {
  const size = value?.length;
  if (typeof value !== "string" || size > 254) return { value: "", size: 255 };
  return { value: value.trim().replace(/\s/g, " ").replace(/[^@. ]/gu, "x"), size };
}

export const headers = JSON.parse(invoke("headers"));
