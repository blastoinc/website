import { SUPPORTED_LANGUAGES } from "./i18n/languages.mjs";
import { formatPublicationTimes } from "./i18n/datetime.mjs";
import { root, compiler } from "./paths.mjs";
import { injectGuideReference } from "./guide-reference.mjs";
import { checkBlogOutput, readPosts, summaries } from "./posts.mjs";
import { prepareUpdates } from "./updates.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

function publish(file, text) {
  const path = join(root, "public", file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}
// Share the same Intl helpers and only the live demo messages with the browser.
for (const [file, source] of [["languages.mjs", "browser-languages.mjs"], ["datetime.mjs", "datetime.mjs"]]) {
  publish("i18n/" + file, readFileSync(join(root, "i18n", source)));
}
const messages = {};
const playground = {};
for (const lang of SUPPORTED_LANGUAGES) {
  const catalog = JSON.parse(readFileSync(join(root, "i18n/locales", lang + ".json"), "utf8"));
  playground[lang] = Object.fromEntries(Object.entries(catalog).filter(([key]) =>
    key.startsWith("playground.") || ["guide.copied", "guide.failed", "language.next"].includes(key)));
  messages[lang] = Object.fromEntries(Object.entries(catalog).filter(([key]) => key.startsWith("cloud.")));
}
publish("i18n/playground.mjs", "export default " + JSON.stringify(playground) + ";\n");
publish("i18n/cloud.mjs", "export default " + JSON.stringify(messages) + ";\n");

// Build trusted pages ahead of time. The Worker and greeting have separate WASI builds.
for (const [file, destination, view] of [
  ["home.blasto", "index.html"],
  ["pulse.blasto", "pulse/index.html"],
  ["vibe.blasto", "vibe/index.html"],
  ["bots.blasto", "bots/index.html"],
  ["core.blasto", "core/index.html"],
  ["os.blasto", "os/index.html"],
  ["node.blasto", "node/index.html"],
  ["app-forge.blasto", "app-forge/index.html"],
  ["blasto.blasto", "blasto/index.html"],
  ["intake.blasto", "blasto/intake/index.html"],
  ["guide.blasto", "blasto/guide/index.html"],
  ["pricing.blasto", "pricing/index.html"],
  ["signup.blasto", "signup/index.html"],
  ["trial.blasto", "trial/index.html"],
  ["signup-success.blasto", "signup/success/index.html"],
  ["signup-cancel.blasto", "signup/cancel/index.html"],
  ["contact.blasto", "contact/index.html"],
  ["missing.blasto", "404.html"],
  ["cloudflare.blasto", "cloudflare/index.html"],
  ["videos.blasto", "videos/index.html"],
  ["download.blasto", "download/index.html", "public"],
]) {
  const compiled = execFileSync(compiler, ["run", file, ...(view ? ["--", view] : [])], {
    cwd: root, encoding: "utf8", timeout: 60000, maxBuffer: 256 * 1024,
  });
  const html = file === "guide.blasto" ? injectGuideReference(compiled) : compiled;
  if (!html.startsWith("<!doctype html>\n") || !html.endsWith("</html>\n")) {
    throw new Error("Incomplete page output from " + file);
  }
  publish(destination, html);
}

// Build the daily page and subscription feed from the same reviewed text.
const updates = prepareUpdates(readFileSync(join(root, "updates.json"), "utf8"));
const scratch = mkdtempSync(join(tmpdir(), "blasto-updates-"));
try {
  // Serve a static copy of the reviewed D1 export. The Blasto program owns
  // validation, escaping, layout and both interactive examples.
  const blog = join(scratch, process.platform === "win32" ? "blog.exe" : "blog");
  execFileSync(compiler, ["build", "blog.blasto", "-o", blog], { cwd: root, timeout: 60000 });
  const snapshot = readFileSync(join(root, "blog/the-last-table.json"), "utf8").replaceAll("\r\n", "\n");
  // Local authors can pipe a D1 pull directly into the renderer. Never
  // publish a different document under the reviewed revision by accident.
  const story = process.argv.includes("--blog-stdin") ? readFileSync(0, "utf8") : snapshot;
  if (story !== snapshot) throw new Error("Review the D1 export before building this revision");
  function renderStory(program, args, input, folder) {
    const html = execFileSync(program, args, { cwd: root, encoding: "utf8", timeout: 60000, input, maxBuffer: 4 * 1024 * 1024 });
    if (!html.startsWith("<!doctype html>\n") || !html.endsWith("</html>\n")) throw new Error("Incomplete blog page");
    publish(folder + "/index.html", formatPublicationTimes(html));
  }
  const posts = readPosts(join(root, "blog/posts"));
  checkBlogOutput(join(root, "public/blog"), posts);
  const post = join(scratch, process.platform === "win32" ? "post.exe" : "post");
  if (posts.length) execFileSync(compiler, ["build", "post.blasto", "-o", post], { cwd: root, timeout: 60000 });
  renderStory(blog, ["article"], story, "blog/the-last-table");
  for (const { day, slug, source } of posts) {
    renderStory(post, [slug, day], source, "blog/" + slug);
  }
  // Extract titles only once Blasto has accepted the original bytes of every article.
  renderStory(blog, ["index"], JSON.stringify(summaries(story, posts)), "blog");
  const binary = join(scratch, process.platform === "win32" ? "updates.exe" : "updates");
  execFileSync(compiler, ["build", "updates.blasto", "-o", binary], { cwd: root, timeout: 60000 });
  function render(format, file, rows) {
    const output = execFileSync(binary, [format], {
      cwd: root, encoding: "utf8", timeout: 60000, maxBuffer: 4 * 1024 * 1024,
      input: JSON.stringify(rows),
    });
    const end = format === "rss" ? "</rss>" : "</html>";
    if (!output.trimEnd().endsWith(end)) throw new Error("Incomplete " + file);
    publish("updates/" + file, output);
  }
  render("html", "index.html", updates);
  render("rss", "feed.xml", updates);
  for (const item of updates) {
    // Only the date derived by prepareUpdates can select the output folder.
    render("note", item.day + "/index.html", [item]);
  }
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
