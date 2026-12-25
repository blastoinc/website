import { formatPublicationTimes } from "./i18n/datetime.mjs";
import { root, toolchain, compiler } from "./paths.mjs";
import assert from "node:assert/strict";
import { prepareUpdates } from "./updates.mjs";
import "./test-updates.mjs";
import "./test-steakhouse.mjs";
import "./test-growth.mjs";
import "./test-tour.mjs";
import "./test-reports.mjs";
import "./test-posts.mjs";
import "./test-guide.mjs";
import { readPosts, summaries } from "./posts.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const read = file => readFileSync(join(toolchain, file), "utf8").replaceAll("\r\n", "\n");
const readSite = file => readFileSync(join(root, file), "utf8").replaceAll("\r\n", "\n");
const asset = name => readSite("public/" + name);
for (const page of ["index.html", "updates/index.html"]) {
  assert.ok(asset(page).includes('property="og:image" content="https://blasto.dev/blasto-social.png"'));
}
for (const [file, width, height] of [["blasto-social.png", 1200, 630], ["blasto-banner.png", 1280, 464], ["blasto-repair.png", 1440, 728]]) {
  const png = readFileSync(join(root, "public", file));
  assert.equal(png.toString("ascii", 1, 4), "PNG");
  assert.equal(png.readUInt32BE(16), width);
  assert.equal(png.readUInt32BE(20), height);
}
const handout = "blasto-vision.pdf";
assert.ok(asset("blasto/index.html").includes('href="/' + handout + '"'));
assert.ok(asset("index.html").includes('href="/blasto/"'));
const pdf = readFileSync(join(root, "public", handout));
assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
assert.ok(pdf.subarray(-32).toString().trimEnd().endsWith("%%EOF"));
assert.doesNotMatch(asset("blasto/index.html"), /<video\b|blasto\.mp4|#film/);
assert.doesNotMatch(asset("walkthrough.js"), /#film/);
assert.ok(asset("blasto/index.html").includes('data-copy="winget"'));
assert.ok(asset("blasto/index.html").includes('winget install --id BlastoInc.Blasto --exact --source winget'));
for (const id of ["seat-count", "seat-request", "seat-check", "seat-pr", "seat-review"]) {
  assert.ok(asset("blasto/index.html").includes('aria-controls="' + id + '"'));
  assert.ok(asset("blasto/index.html").includes('<article id="' + id + '"'));
}
execFileSync(compiler, ["map", "examples/shopping", "--check"], { cwd: toolchain });
assert.equal(execFileSync(compiler, ["run", "examples/gate.blasto", "--", "Jo", "3", "4"],
  { cwd: toolchain, encoding: "utf8" }).trim(), "Waitlist");
for (const provider of ["openai", "anthropic", "gemini"]) {
  assert.ok(asset("blasto/index.html").includes("--remote " + provider + " --model MODEL_ID"));
  assert.ok(asset("blasto/index.html").includes(provider.toUpperCase() + "_API_KEY"));
}

const cwd = mkdtempSync(join(tmpdir(), "blasto-pages-"));
const options = { cwd, encoding: "utf8", timeout: 60000 };
const blasto = (...args) => execFileSync(compiler, args, options).replaceAll("\r\n", "\n");
try {
  const pantry = join(toolchain, "examples/pantry.blasto");
  const pantryExe = join(cwd, process.platform === "win32" ? "pantry.exe" : "pantry");
  blasto("build", pantry, "--release", "-o", pantryExe);
  const add = (item, input) => execFileSync(pantryExe, [item], { ...options, input });
  execFileSync(compiler, ["run", pantry, "--save-as", "today.json", "--", "Bread"], {
    ...options, input: '["Milk"]\n',
  });
  const today = readFileSync(join(cwd, "today.json"), "utf8");
  assert.equal(today, '["Milk","Bread"]\n');
  const next = add("Apples", today);
  assert.equal(next, '["Milk","Bread","Apples"]\n');
  const damaged = spawnSync(pantryExe, ["Bread"], { ...options, input: '["Milk",7]\n' });
  assert.ok(damaged.status > 0 && damaged.stdout === "");
  const diagnostic = "invalid JSON list at item 2: expected a string";
  assert.ok(damaged.stderr.includes(diagnostic) && !damaged.stderr.includes("Milk"));
  const corrected = add("Bread", '["Milk","Tea"]\n');
  assert.equal(corrected, '["Milk","Tea","Bread"]\n');
  const home = join(root, "blasto.blasto");
  assert.ok(asset("blasto/index.html").includes("TypeScript-style syntax"));
  assert.ok(asset("blasto/index.html").includes(read("examples/hello.blasto").trim()));
  const version = "0.8.0";
  assert.ok(asset("blasto/index.html").includes("Blasto " + version));
  assert.ok(asset("blasto/index.html").includes("0.4.0 packages use earlier syntax"));
  const release = asset("blasto/index.html").match(/Windows x64 · v(\d+\.\d+\.\d+)/)?.[1];
  assert.equal(release, version);
  for (const file of ["blasto/index.html", "blasto/guide/index.html", "blasto/guide.md"]) {
    assert.ok(asset(file).includes(version), file);
    assert.doesNotMatch(asset(file), /\b0\.[56]\.0\b/, file);
  }
  for (const download of [`Blasto-${release}-x64.msi`, `blasto-${release}-win32-x64.zip`,
    `blasto-${release}-linux-x64.tar.gz`, `blasto-${release}-darwin-arm64.tar.gz`, "SHA256SUMS"]) {
    const url = `https://github.com/blastoinc/blasto/releases/download/v${release}/${download}`;
    assert.ok(asset("blasto/index.html").includes('href="' + url + '"'), url);
  }
  blasto("build", home, "--release", "--target", "wasm32-wasip1", "-o", "home.wasm");
  const rendered = execFileSync(process.execPath, ["--no-warnings", join(toolchain, "tests/wasi.mjs"), "home.wasm"], options);
  assert.equal(rendered, asset("blasto/index.html"), "Native and WASI language pages must match");
  assert.ok(rendered.includes('href="/blasto/" aria-current="page"'));
  assert.deepEqual(JSON.parse(blasto("test", home, "--json")).ok, true);
  const readme = read("README.md");
  const story = rendered.match(/<section [^>]*id="story"[\s\S]*?<\/section>/)[0];
  const profile = "https://github.com/serhii-antifieiev";
  assert.ok(story.includes('href="' + profile + '"'));
  assert.ok(rendered.indexOf('id="install"') > 0 && rendered.indexOf(story) > rendered.indexOf('id="install"'));
  assert.ok(rendered.indexOf(story) < rendered.indexOf("<footer"));
  assert.ok(story.includes("Charlie") && story.includes("GOALS.md#how-blasto-started"));
  assert.ok(readme.indexOf("## Installers and testing") > 0 && readme.indexOf("Charlie") > readme.indexOf("## Installers and testing"));
  for (const doc of [readme, read("GOALS.md")]) {
    assert.ok(doc.includes("[Serhii Antifieiev](" + profile + ")"));
  }
  assert.ok(readme.includes("GOALS.md#how-blasto-started") && read("GOALS.md").includes("## How Blasto started"));
  assert.ok(readme.includes('href="public/blasto.mp4"') || readme.includes('href="website/public/blasto.mp4"') || readme.includes('https://blasto.dev'));
  assert.ok(readme.includes('src="docs/blasto-demo.webp"') && readme.includes("prefers-reduced-motion"));
  assert.ok(rendered.includes('href="#projects"'));
  const projects = rendered.match(/<section [^>]*id="projects"[\s\S]*?<\/section>/)[0];
  const names = [...projects.matchAll(/<h3>([^<]+)<\/h3>/g)].map(match => match[1]);
  assert.deepEqual(names, ["Blasto Pulse", "BlastoSpec", "Blasto"]);
  assert.doesNotMatch(projects, /Prototype/);
  assert.ok(projects.includes("01 / Ask") && projects.includes("02 / Record"));
  assert.ok(projects.includes("Start with one rule.") && projects.includes("rebuild a feature or the whole app"));
  assert.ok(projects.includes("test the result"));
  assert.ok(projects.includes('href="#walkthrough"'));
  assert.ok(projects.includes('href="#site-spec"'));
  const siteSpec = rendered.match(/<aside id="site-spec"[\s\S]*?<\/aside>/)[0];
  for (const path of ["", "/tree/main/spec/website"]) {
    assert.ok(siteSpec.includes('href="https://github.com/blastoinc/blasto' + path + '"'));
  }
  assert.ok(asset("cloudflare/index.html").includes('href="https://github.com/blastoinc/blasto/blob/main/spec/website/greeting.blastospec"'));
  assert.ok(readSite("spec/README.md").includes("cart.blastospec"));
  const cartSpec = blasto("spec", "check", join(root, "spec/cart.blastospec")).trim();
  assert.deepEqual(JSON.parse(cartSpec), { state: "valid", examples: 4 });
  assert.deepEqual(JSON.parse(blasto("spec", "check", join(toolchain, "spec/room.blastospec"),
    "--results", join(toolchain, "spec/room-results-v2.json"), "--target", "python")),
    { state: "examples-match", target: "python", examples: 2 });
  assert.ok(read("GOALS.md").includes("After Undo there should be four seats left."));
  const trip = JSON.parse(readSite("spec/tour.blastospec"));
  assert.ok(projects.includes("Three tickets. Four seats."));
  assert.ok(projects.includes('href="https://github.com/blastoinc/blasto/blob/main/spec/website/tour.blastospec"'));
  assert.ok(projects.includes('href="https://github.com/blastoinc/blasto/blob/main/spec/website/tour.blasto"'));
  assert.ok(projects.includes("<legend>How many seats should the app reserve?</legend>"));
  assert.ok(projects.includes("The app counts paid tickets. Guides ride free. Pick a group to see who gets a seat."));
  assert.deepEqual([...projects.matchAll(/name="party" id="party-([a-z]+)"( checked)?>/g)]
    .map(row => [row[1], Boolean(row[2])]), [["one", true], ["two", false], ["none", false]]);
  const bookings = [...projects.matchAll(/<div class="booking">([\s\S]*?)<\/div>/g)];
  assert.equal(bookings.length, 3);
  const parties = [
    ["one", "3 guests + 1 guide", "The guide has no seat."],
    ["two", "4 guests + 2 guides", "Neither guide has a seat."],
    ["none", "2 guests only", "Everyone has a seat."],
  ];
  for (const [index, [id, label, outcome]] of parties.entries()) {
    const { inputs, expected } = trip.examples[index];
    const row = bookings[index][1];
    assert.ok(projects.includes('<label for="party-' + id + '">' + label + '</label>'));
    assert.ok(!row.includes(label));
    assert.ok(row.includes("App reserves <strong>" + inputs.guests + " seats</strong>"));
    assert.ok(row.includes("Group needs <strong>" + expected + " seats</strong>"));
    const status = inputs.guests === expected ? "passes" : "fails";
    assert.ok(row.includes('<strong class="' + status + '">' + outcome + '</strong>'));
  }
  assert.ok(projects.includes("When everyone pays, counting tickets gives the right answer. That test alone would miss the bug."));
  assert.ok(projects.includes('href="https://github.com/blastoinc/blasto/blob/main/ai/README.md#ask-about-a-tour"'));
  assert.ok(read("ai/README.md").includes("## Ask about a tour\n"));
  for (const args of [["open"], ["pair", "yes"]]) {
    const questions = JSON.parse(execFileSync(process.execPath, ["ai/tour.mjs", ...args],
      { cwd: toolchain, encoding: "utf8", timeout: 5000 }));
    assert.equal(questions.length, 1);
    assert.ok(projects.includes(questions[0]));
    assert.ok(read("ai/README.md").includes(questions[0]));
  }
  assert.ok(projects.includes("Book 4 seats if both guides meet them there, 5 if one rides and 6 if both ride."));
  // Check the class question and its numeric draft labels separately.
  const proposals = JSON.parse(execFileSync(process.execPath,
    ["ai/propose.mjs", "ai/room-context.json", "--review", "ai/room-review.json", "ai/room-reply.json"],
    { cwd: toolchain, encoding: "utf8" }));
  assert.equal(proposals.length, 1);
  const [proposal] = proposals;
  assert.deepEqual(proposal.inputs, { guests: 5 });
  assert.ok(read("ai/README.md").includes(proposal.question));
  for (let seatsLeft = 0; seatsLeft <= 5; seatsLeft++) {
    const label = seatsLeft + (seatsLeft === 1 ? " seat left" : " seats left");
    const notes = join(cwd, "try-rule.json");
    writeFileSync(notes, JSON.stringify({
      version: 1, operation: "room.seats.v1", baseRevision: 0,
      decisions: [{ id: "example", guests: 5, seatsLeft }],
    }));
    const candidate = JSON.parse(execFileSync(process.execPath,
      ["ai/define.mjs", "ai/room-context.json", notes], { ...options, cwd: toolchain }));
    assert.equal(candidate.examples[0].rule, "After 5 arrivals, show " + label + ".");
  }
  // Every local link on the language page should still lead to an existing section.
  for (const [, anchor] of rendered.matchAll(/<a [^>]*href="#([^"]+)"/g)) {
    assert.ok(rendered.includes('id="' + anchor + '"'), "Missing language page anchor " + anchor);
  }
  assert.ok(readme.includes('href="GOALS.md"') && readme.includes('href="#get-blasto"'));
  assert.ok(readme.includes("## Get Blasto"));
  assert.ok(rendered.includes('href="https://github.com/blastoinc/blasto/blob/main/GOALS.md"'));
  assert.ok(rendered.includes('href="/cloudflare/"'));
  // Keep the same links, order and GitHub button on every page with a main menu.
  const header = html => html.match(/<header class="wrap">[\s\S]*?<\/header>/)[0]
    .replaceAll('href="#', 'href="/#').replace(' aria-current="page"', "").replace(' aria-current="true"', "");
  assert.doesNotMatch(header(rendered), /<a lang=|data-blasto-theme|class="languages"/);
  const footer = html => html.match(/<footer class="wrap">[\s\S]*?<\/footer>/)[0];
  assert.match(footer(rendered), /class="footer-preferences">\s*<a lang="es" href="\?lang=es">Español<\/a>/);
  // Articles and updates load only the shared theme, language and menu scripts.
  const withoutSharedScripts = html => html.replace('<script src="/ui/theme-head.js"></script>', "")
    .replace('<script src="/lang.js"></script>', "")
    .replace('<script src="/ui/blasto-ui.js" defer></script>', "")
    .replace('<script src="/nav.js" defer></script>', "");
  for (const page of ["cloudflare/index.html", "contact/index.html", "updates/index.html", "blog/index.html", "blog/the-last-table/index.html"]) {
    assert.equal(header(asset(page)), header(rendered), "Main navigation differs on " + page);
    assert.equal(footer(asset(page)), footer(rendered), "Footer differs on " + page);
  }
  assert.ok(projects.includes("Blasto Vibe") && projects.includes('href="/vibe/"'));
  assert.match(projects, /bring your own AI/i);
  const vibe = projects.slice(projects.indexOf('id="vibe"'));
  assert.ok(vibe.includes("your own account") && read("GOALS.md").includes("your account"));
  assert.doesNotMatch(vibe, /Cloudflare|Codemagic|Docker/, "The Vibe example names no providers");
  // The selector uses the same invented restaurant tasks as the offline rehearsal.
  const tasks = [...vibe.matchAll(/<div class="vibe-task"><strong>([^<]+)<\/strong><span>([^<]+)<\/span>/g)];
  const { rehearse } = await import(pathToFileURL(join(toolchain, "ai/vibe.mjs")));
  const { dependencies } = rehearse("steakhouse").view;
  assert.deepEqual(tasks.map(([, task, service]) => [task, service.split(" · ")[1]]), dependencies.map(row =>
    [row.task, row.status === "connected" ? "Connected" : "Suggested"]));
  for (const { secretReferences } of dependencies) {
    for (const { label } of secretReferences) assert.ok(vibe.includes(label));
  }
  assert.ok(vibe.includes("ai#review-an-apps-services"));
  assert.deepEqual([...vibe.matchAll(/name="vibe-task" id="vibe-([a-z]+)"( checked)?>/g)]
    .map(row => [row[1], Boolean(row[2])]), [["develop", false], ["build", true], ["deploy", false]]);
  assert.ok(header(rendered).includes('href="/updates/"') && header(rendered).includes('href="/blasto/"'));
  assert.ok(rendered.includes('href="#repair"') && rendered.includes('id="benchmarks"'));
  for (const [source, page] of [["contact", "contact/index.html"], ["missing", "404.html"]]) {
    blasto("build", join(root, source + ".blasto"), "--target", "wasm32-wasip1", "-o", source + ".wasm");
    const wasm = execFileSync(process.execPath, ["--no-warnings", join(toolchain, "tests/wasi.mjs"), source + ".wasm"], options);
    assert.equal(wasm, asset(page), "Native and WASI output for " + page);
  }
  const article = asset("blog/the-last-table/index.html");
  const archive = asset("blog/index.html");
  const blog = join(root, "blog.blasto");
  const storyRows = JSON.parse(readSite("blog/the-last-table.json"));
  for (const page of [article, archive]) {
    assert.ok(page.includes(storyRows[0].title) && page.includes('href="/vibe/blog.css"'));
    assert.ok(page.includes('src="/vibe/dinner.jpg"') && !withoutSharedScripts(page).includes("<script"));
    assert.equal(page.match(/<h1[ >]/g).length, 1);
  }
  for (const page of [archive, rendered]) assert.ok(page.includes('href="/blog/the-last-table/"'));
  assert.equal(article.match(/class="moment"/g).length, 8);
  assert.equal(article.match(/A5 Wagyu striploin/g).length, 2);
  assert.equal(article.match(/<strong>1<\/strong> confirmation\./g).length, 2);
  assert.ok(article.includes("BlastoSpec") && article.includes("Blasto Vibe"));
  assert.equal(JSON.parse(blasto("test", blog, "--json")).ok, true);
  blasto("build", blog, "--target", "wasm32-wasip1", "-o", "blog.wasm");
  const renderBlog = (format, data) => execFileSync(process.execPath,
    ["--no-warnings", join(toolchain, "tests/wasi.mjs"), "blog.wasm", format],
    { ...options, stdio: "pipe", input: JSON.stringify(data) });
  assert.equal(formatPublicationTimes(renderBlog("article", storyRows)), article);
  const posts = readPosts(join(root, "blog/posts"));
  const index = summaries(JSON.stringify(storyRows), posts);
  assert.equal(formatPublicationTimes(renderBlog("index", index)), archive);
  const samplePosts = [
    { day: "2027-02-01", slug: "a-new-menu", source: '[{"title":"Tea & toast","story":"<b>Breakfast</b>","pr":1}]' },
    { day: "2027-01-05", slug: "hours", source: '[{"title":"Opening hours","story":"At nine","pr":2}]' },
  ];
  const links = summaries(JSON.stringify(storyRows), samplePosts);
  const samplePage = renderBlog("index", links);
  assert.ok(samplePage.includes("Tea &amp; toast") && samplePage.includes("&lt;b&gt;Breakfast&lt;/b&gt;"));
  assert.deepEqual([...samplePage.matchAll(/<h2><a href="([^"]+)"/g)].map(m => m[1]),
    ["/blog/the-last-table/", "/blog/a-new-menu/", "/blog/hours/"]);
  assert.throws(() => renderBlog("index", []));
  assert.throws(() => renderBlog("index", [links[0], { ...links[1], slug: "../path" }]));
  for (const { slug, day } of posts) {
    const html = asset("blog/" + slug + "/index.html");
    assert.equal(header(html), header(rendered));
    assert.ok(html.includes('datetime="' + day + '"') && archive.includes('href="/blog/' + slug + '/"'));
  }
  for (const text of ["Facebook group", "OpenTable", "Google Business Profile", "TestFlight", "Google Play"]) {
    assert.ok(article.includes(text), "Missing service or milestone " + text);
  }
  assert.equal(article.match(/class="connection-demo"/g).length, 2);
  assert.ok(article.includes("Show Reserve.") && article.includes("Allow this private test build."));
  const blogSample = storyRows.map(row => ({ ...row, title: '"><script>bad()</script>', tech: '<b>food</b>' }));
  const escapedBlog = renderBlog("article", blogSample);
  assert.ok(!escapedBlog.includes("<script>") && !escapedBlog.includes("<b>food") && escapedBlog.includes("&lt;script&gt;"));
  const special = storyRows.map(row => ({ ...row, title: "Tea & Cake", when: "Tea < 5", tech: "A & B" }));
  for (const format of ["index", "article"]) {
    const page = renderBlog(format, format === "article" ? special : summaries(JSON.stringify(special), []));
    assert.ok(page.includes("Tea &amp; Cake") && !page.includes("Tea &amp;amp; Cake"));
    assert.ok(page.includes("Tea &lt; 5") && !page.includes("Tea < 5"));
  }
  for (const input of [[], storyRows.slice(1), storyRows.map(row => ({ ...row, title: " " })), [{ ...storyRows[0], tech: 2 }, ...storyRows.slice(1)]]) {
    assert.throws(() => renderBlog("article", input));
  }
  assert.throws(() => renderBlog("other", storyRows));
  const daily = join(root, "updates.blasto");
  const entries = prepareUpdates(readSite("updates.json"));
  const journal = asset("updates/index.html");
  const rss = asset("updates/feed.xml");
  for (const page of [rendered, journal]) {
    assert.ok(page.includes('type="application/rss+xml" href="/updates/feed.xml"'));
    const title = page.match(/<title>([^<]+)<\/title>/)[1];
    assert.ok(page.includes('property="og:title" content="' + title + '"'));
  }
  assert.ok(journal.includes('href="/updates/" aria-current="page"'));
  assert.ok(journal.includes('href="/updates/updates.css"') && asset("updates/updates.css").length);
  assert.ok(!withoutSharedScripts(journal).includes("<script") && journal.includes('href="/updates/feed.xml"'));
  assert.ok(rss.startsWith('<?xml version="1.0" encoding="UTF-8"?>') && rss.endsWith("</rss>\n"));
  assert.deepEqual([...journal.matchAll(/<article id="day-([^"]+)"/g)].map(m => m[1]), entries.map(e => e.day));
  assert.deepEqual([...rss.matchAll(/<guid isPermaLink="true">([^<]+)</g)].map(m => m[1]),
    entries.map(e => "https://blasto.dev/updates/" + e.day + "/"));
  for (const { day, label, rfc, pr } of entries) {
    const path = "/updates/" + day + "/";
    assert.ok(journal.includes('<a href="' + path + '"><time datetime="' + day + '">' + label + '</time>'));
    const page = asset("updates/" + day + "/index.html");
    assert.ok(page.includes('rel="canonical" href="https://blasto.dev' + path + '"'));
    assert.ok(page.includes('property="og:url" content="https://blasto.dev' + path + '"'));
    assert.ok(page.includes('href="/updates/">← All daily updates</a>'));
    const cardTitle = page.match(/<title>([^<]+)<\/title>/)[1];
    assert.ok(page.includes('property="og:title" content="' + cardTitle + '"'));
    assert.ok(page.includes('href="https://github.com/blastoinc/blasto/pull/' + pr + '"'));
    assert.equal(page.match(/<article /g).length, 1);
    assert.ok(journal.includes('href="https://github.com/blastoinc/blasto/pull/' + pr + '"'));
    assert.ok(rss.includes("<pubDate>" + rfc + "</pubDate>"));
  }
  assert.deepEqual(JSON.parse(blasto("test", daily, "--json")).ok, true);
  blasto("build", daily, "--release", "--target", "wasm32-wasip1", "-o", "daily.wasm");
  const renderDaily = (format, rows) => execFileSync(process.execPath,
    ["--no-warnings", join(toolchain, "tests/wasi.mjs"), "daily.wasm", format],
    { ...options, maxBuffer: 4 * 1024 * 1024, input: JSON.stringify(rows) });
  assert.equal(renderDaily("html", entries), journal, "Native and WASI daily pages must match");
  assert.equal(renderDaily("rss", entries), rss, "Native and WASI feeds must match");
  assert.equal(renderDaily("note", entries.slice(0, 1)), asset("updates/" + entries[0].day + "/index.html"));
  const sampleUpdate = [{ ...entries[0], title: "Tea & Cake", summary: "<b>Tea & Cake</b>" }];
  assert.ok(renderDaily("html", sampleUpdate).includes("<p>&lt;b&gt;Tea &amp; Cake&lt;/b&gt;</p>"));
  const note = renderDaily("note", sampleUpdate);
  assert.ok(note.includes('property="og:title" content="Tea &amp; Cake · Blasto"'));
  assert.ok(note.includes('property="og:description" content="&lt;b&gt;Tea &amp; Cake&lt;/b&gt;"'));
  const sampleXml = renderDaily("rss", sampleUpdate);
  assert.ok(sampleXml.includes("<title>Tea &amp; Cake</title>"));
  assert.ok(sampleXml.includes("<description>&amp;lt;b&amp;gt;Tea &amp;amp; Cake&amp;lt;/b&amp;gt;</description>"));
  const guide = join(root, "cloudflare.blasto");
  blasto("build", guide, "--release", "--target", "wasm32-wasip1", "-o", "guide.wasm");
  const guideHtml = execFileSync(process.execPath, ["--no-warnings", join(toolchain, "tests/wasi.mjs"), "guide.wasm"], options);
  assert.equal(guideHtml, asset("cloudflare/index.html"), "Native and WASI Cloudflare guides must match");
  for (const page of [home, guide, daily]) {
    assert.deepEqual(JSON.parse(blasto("test", page, "--target", "wasm32-wasip1", "--json")).ok, true);
  }
  assert.deepEqual(JSON.parse(blasto("test", guide, "--json")).ok, true);
  assert.ok(guideHtml.includes("{{ message }}"));
  assert.ok(guideHtml.includes("&lt;p&gt;Good morning&lt;/p&gt;"));
  const example = guideHtml.match(/<pre><code>([\s\S]*?)<\/code><\/pre>/)[1]
    .replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"');
  assert.ok(guideHtml.includes('id="browser-example"'));
  assert.ok(guideHtml.includes('id="own-hosting"'));
  assert.ok(guideHtml.includes("--emit=cgi"));
  assert.ok(guideHtml.includes("shop.seating(5)"));
  assert.ok(guideHtml.includes("--emit=browser --function seating"));
  const rows = join(toolchain, "examples/browser/client/rows.blasto");
  const quote = join(toolchain, "examples/browser/server/quote.blasto");
  for (const source of [rows, quote]) {
    blasto("test", source);
    blasto("test", source, "--target", "wasm32-wasip1");
  }
  blasto("build", rows, "--emit=browser", "--function", "seating", "--release", "-o", "seat-kit");
  const { Blasto } = await import(pathToFileURL(join(cwd, "seat-kit/blasto.mjs")).href);
  const shop = await Blasto.load(new WebAssembly.Module(readFileSync(join(cwd, "seat-kit/program.wasm"))));
  assert.equal(shop.seating(4), "One row");
  assert.equal(shop.seating(5), "Two rows");
  const greetingProgram = readSite("greeting.blasto");
  const [handler, sample] = example.trim().split("\n\n");
  assert.ok(greetingProgram.includes(handler) && greetingProgram.includes(sample), "Show the deployed greeting code");
  for (const path of ["/cloudflare/guide.js", "/cloudflare/guide.css", "/api/greeting"]) {
    assert.ok(guideHtml.includes(path), path);
  }
  const emptyCart = read("examples/empty-cart.blasto");
  writeFileSync(join(cwd, "empty-cart.blasto"), emptyCart);
  for (const flags of [[], ["--target", "wasm32-wasip1"]]) {
    assert.equal(blasto("test", "empty-cart.blasto", ...flags), "17 passed, 0 failed\n");
  }
  const checkList = ["run", join(toolchain, "examples/check-list.blasto"), "--save-as", "checked.json"];
  const broken = spawnSync(compiler, checkList, { ...options, input: "[" });
  assert.equal(broken.status, 1);
  assert.equal(broken.stderr.trim(), "Check your list.");
  assert.equal(broken.stdout, "");
  const large = spawnSync(compiler, checkList, { ...options, input: JSON.stringify(Array(1025).fill("Milk")) });
  assert.equal(large.status, 1);
  assert.equal(large.stderr.trim(), "Try a smaller list.");
  assert.equal(large.stdout, "");
  execFileSync(compiler, checkList, { ...options, input: "[]" });
  assert.equal(readFileSync(join(cwd, "checked.json"), "utf8"), "[]\n");
  const shopping = join(toolchain, "examples/shopping/list.blasto");
  blasto("test", shopping);
  blasto("test", shopping, "--target", "wasm32-wasip1");
  const shoppingPage = join(toolchain, "examples/shopping/page.blasto");
  assert.ok(blasto("run", shoppingPage, "--", "true").includes("<title>Shopping list · Market day</title>"));
  assert.ok(blasto("run", shoppingPage, "--", "false").includes("<h1>Shopping list</h1>"));
  blasto("build", shopping, "--emit=browser", "--function", "item", "--release", "-o", "groceries");
  const groceries = await import(pathToFileURL(join(cwd, "groceries/blasto.mjs")).href);
  const groceryModule = new WebAssembly.Module(readFileSync(join(cwd, "groceries/program.wasm")));
  const list = await groceries.Blasto.load(groceryModule);
  assert.deepEqual(JSON.parse(list.item(" Milk ", true)), { name: "Milk", bought: true });
  const products = join(toolchain, "examples/products.blasto");
  assert.deepEqual(JSON.parse(blasto("doc", products, "--json")).records, [
    { name: "Product", line: 1, fields: [{ name: "name", type: "string" }, { name: "price", type: "u32" }] }
  ]);
  for (const path of ["index.html", "404.html"]) {
    assert.ok(asset(path).includes('href="/contact/"'), path + " must link to project contact");
  }
  const contact = asset("contact/index.html");
  for (const expected of ["Christopher Muench", 'href="https://blasto.dev"', 'href="https://github.com/blastoinc/blasto/issues"']) {
    assert.ok(contact.includes(expected), "Missing project contact detail");
  }
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
