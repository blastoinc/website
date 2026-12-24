import { readFileSync, readdirSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { decide, facts, shapes } from "./blasto/blasto-runtime.mjs";

// This file reads the blog directories. blasto/posts.blasto decides names, dates, order,
// sizes and what may be published.
function check(op, input) {
  const answer = decide(op, input);
  if (answer.error) throw new Error(answer.error);
  return answer;
}

// Only reviewed, dated files can become output directories. The Blasto
// compiler checks the original document before we read its summary.
export function readPosts(directory) {
  if (!lstatSync(directory).isDirectory()) throw new Error("Expected a blog directory");
  return check("posts", { directory, files: readdirSync(directory) }).posts.map(({ file, day, slug }) => {
    const path = join(directory, file);
    const stats = lstatSync(path);
    check("postFile", { path, regular: stats.isFile(), size: stats.size });
    const source = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(path)).replaceAll("\r\n", "\n");
    return { day, slug, source };
  });
}

export function summaries(feature, posts) {
  const rows = source => facts(JSON.parse(source), shapes.rows);
  return [decide("featured", { rows: rows(feature) }),
    ...posts.map(({ day, slug, source }) => decide("postSummary", { day, slug, rows: rows(source) }))];
}

// List a reused build directory so Blasto can refuse stale pages and links.
export function checkBlogOutput(directory, posts) {
  const kind = stats => stats.isFile() ? "file" : stats.isDirectory() ? "directory" : "other";
  const root = lstatSync(directory, { throwIfNoEntry: false });
  if (!root) return;
  const items = [];
  function list(folder, parent) {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      const stats = lstatSync(path);
      items.push({ path, parent, name, kind: kind(stats), links: stats.nlink });
      if (!parent && stats.isDirectory()) list(path, name);
    }
  }
  if (root.isDirectory()) list(directory, "");
  check("blogOutput", { kind: kind(root), slugs: posts.map(post => post.slug), items });
}
