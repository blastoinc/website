import program from "#program";

// Implement the WASI Preview 1 imports used by generated programs. Give each
// invocation fresh memory, argv and stdout. Never compile code from a request.
export function invoke(op, input = "") {
  if (op.includes("\0") || input.includes("\0")) throw new Error("Invalid WASI argument");
  const values = [op, input];
  const maxBytes = 1048576; // Blasto builds text of up to 1 MiB, enough for a rendered page.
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

// Addresses of the services this Worker calls, from the operator settings.
export function services(env) {
  return decide("services", { admin: env.BLASTO_ADMIN_URL || "", api: env.ADMIN_API_URL || "",
    key: Boolean(env.BLASTO_ADMIN_API_KEY) });
}

// Which JSON fields each operation reads. Blasto owns the lists.
export const shapes = JSON.parse(invoke("shapes"));

const normalize = {
  trim: value => value.trim(),
  lower: value => value.trim().toLowerCase(),
  upper: value => value.trim().toUpperCase(),
};
function encode(value, as) {
  if (as === "json") return "j" + JSON.stringify(value);
  if (as === "time") {
    const time = Date.parse(value);
    return Number.isNaN(time) ? "z" : "n" + time;
  }
  if (value === null) return "z";
  if (Array.isArray(value)) return "a" + value.length;
  if (typeof value === "object") return "o" + Object.keys(value).length;
  if (typeof value !== "string") return typeof value === "number" ? "n" + value : "b" + value;
  if (as === "size") return "n" + value.length;
  // Wasm text is UTF-8, which cannot hold a lone surrogate.
  const text = normalize[as]?.(value) ?? value;
  return text.isWellFormed() ? "s" + text : "w" + text.toWellFormed();
}

// Blasto reads JSON with fixed fields. Flatten untyped JSON into the fields named by
// a shape, keyed by JSON Pointer. See blasto/facts.blasto. This applies no rules.
export function facts(value, shape) {
  const found = [];
  function visit(node, keys, path, as) {
    if (node === undefined) return;
    if (!keys.length) return found.push([path + (as ? "#" + as : ""), encode(node, as)]);
    if (node === null || typeof node !== "object") return;
    const [key, ...rest] = keys;
    for (const name of key === "*" ? Object.keys(node) : [key]) {
      if (Object.hasOwn(node, name)) visit(node[name], rest, path + "/" + name.replaceAll("~", "~0").replaceAll("/", "~1"), as);
    }
  }
  for (const field of shape) {
    const [pointer, as] = field.split("#");
    visit(value, pointer.split("/").slice(1), "", as);
  }
  // Oversized input arrives empty, so it fails the same checks as missing fields.
  const size = found.reduce((total, [path, text]) => total + path.length + text.length, 0);
  return { shards: size > 262144 ? [] : shards(found) };
}

// A Blasto map holds at most 1,024 entries.
export function shards(entries) {
  const groups = [];
  for (let i = 0; i < entries.length; i += 512) groups.push(Object.fromEntries(entries.slice(i, i + 512)));
  return groups;
}

export const headers = JSON.parse(invoke("headers"));
