# The first spec for blasto.dev

**Draft for review.** A spec describes what people should be able to count on. The [language page](../blasto.blasto) shows how a tour operator can catch a missing seat. You can also check the cart and greeting on [this website](../). The [Alder & Ember walkthrough](https://github.com/blastoinc/blasto/blob/main/docs/showcases/steakhouse.md) adds three rules for a fictional steakhouse. You can test each rule independently.

BlastoSpec files here use the `.blastospec` extension. Their content is JSON.

[Full Blasto project](https://github.com/blastoinc/blasto/blob/main/README.md) · [Three projects, one vision](https://github.com/blastoinc/blasto/blob/main/GOALS.md) · [Language page source](../blasto.blasto) · [Blasto Spec PR](https://github.com/blastoinc/blasto/pull/137)

## What should a visitor be able to do?

Understand the three projects, try a real program without an account, see what gets checked and find the source to build it themselves. Keep the demos limited to reviewed programs. Let people watch the film on request, read it without sound and follow an example without sending their code to an AI service.

| Part of the site | How we check it today |
| --- | --- |
| Tour bookings | [Three groups with and without guides](#check-the-tour-booking) |
| Browser cart and greeting requests | Eight examples across the cart and greeting drafts |
| Reserve link and private test build | [Four examples per rule](#check-the-reserve-link-and-a-private-build) |
| Last table at Alder & Ember | [Three counts on native and WASI](#count-confirmations-for-the-last-table) |
| Language guide and its Markdown copy | [Guide programs, output and sections](../test-guide.mjs) |
| Complete compiler reference on `/blasto/guide/` | [Guide contract](guide.blastospec) |
| Standalone bug and feature processing | [Intake guide](intake-guide.blastospec) |
| No public product documentation assets or links, localized 404s for `/docs` and `/es/docs` | [Site tests](../test-site.mjs) and [Worker tests](../test-edge.mjs) |
| Homepage, links, programs and examples | [Page tests](../test-pages.mjs) and browser checks |
| GitHub page links on blasto.dev | [GitHub links](github-links.blastospec) |
| Worker routes, redirects and the Blasto Admin endpoints they call | [Routes](routes.blastospec) and the [coverage check](../docs/blastospec-enforcement.md) |
| Video, keyboard controls and small screens | [Playback and layout review](../README.md) |
| Availability of the live service | Outside this offline draft |

## Check the tour booking

Three people buy tickets. One guide rides free. The booking app reserves three seats and leaves the guide behind. **Reserve one seat for everyone who rides.** The [spec](tour.blastospec) records that business rule in examples. The [Blasto code](../tour.blasto) calculates the number of seats.

| Riders | App counting tickets | Seats required |
| --- | --- | --- |
| Three guests and one guide | 3 | 4 |
| Four guests and two guides | 4 | 6 |
| Two guests without a guide | 2 | 2 |

If you tested only the last trip, you’d miss the bug. The [offline check](../test-tour.mjs) reproduces both failures in the [original example](https://github.com/blastoinc/blasto/blob/main/examples/repair/seats.blasto). It then compares the corrected counts on native and WebAssembly builds with the saved answers.

From the repository root, use the source preview after 0.5.0 with Rust 1.88, the `wasm32-wasip1` target and Node 24.

```sh
cargo build --release --locked --manifest-path .blasto/Cargo.toml
node test-tour.mjs
```

Expect `Blasto Spec checked 3 tour examples on native and WASI.` These checks cover seat counts. They don’t reserve a bus, check payment or call AI. [Try the saved fix separately](https://github.com/blastoinc/blasto/blob/main/docs/CHANGE_REVIEW.md).

### How many guides ride?

Four guests visit a museum. Two guides work the trip, but one meets them there. Counting everyone on the staff list books six seats. Counting only tickets books four. **Book five seats** for the four guests and the guide who rides.

The [second draft](https://github.com/blastoinc/blasto/blob/main/spec/tour-riders.blastospec) records both guides assigned to the trip and how many ride. The [Blasto program](../tour-riders.blasto) asks you to check the numbers if more guides ride than were assigned. Otherwise it passes the number riding to the same seat calculation the language page uses.

With the source build above, run the program from the repository root. The last three numbers mean guests, guides assigned and guides riding.

```sh
.blasto/target/release/blasto run tour-riders.blasto -- 4 2 1
```

Expect `5`. Now plan the ride home. The same four guests are coming back, but nobody has confirmed which guides will join them.

| What the operator knows | Last number | Result |
| --- | --- | --- |
| Still waiting for an answer | Leave it out | No total |
| Neither guide rides back | `0` | 4 seats |
| One guide rides back | `1` | 5 seats |
| Both guides ride back | `2` | 6 seats |

Try `node .blasto/ai/tour.mjs round one open`. The [offline exercise](https://github.com/blastoinc/blasto/blob/main/ai/README.md#the-ride-back) asks about the ride home. If you choose `deferred` instead of `open`, it stays quiet. The count is still unknown. Only enter `0` after you know neither guide rides. No model runs or bookings are made.

[The combined check](https://github.com/blastoinc/blasto/blob/main/docs/handoffs/README.md#check-all-three-together) compares the two Blasto builds with Python. It changes two copies separately. Six seats for one guide fails that example. Four seats with no guide count makes the entire report unusable, even though four could be right. The original `--tour` reports still cover only the first draft.

## Check the Reserve link and a private build

In [the story](https://blasto.dev/blog/the-last-table/), Jo adds **Reserve** to the restaurant’s website, then to both mobile apps. The [first rule](growth-reserve.blastospec) hides the link until Jo checks that it opens Alder & Ember on OpenTable. A replacement link needs a fresh check. OpenTable handles the reservation and confirmation.

| Link present? | Verified? | Show Reserve? |
| --- | --- | --- |
| No | No | No |
| No | Yes, before removal | No |
| Yes | No | No |
| Yes | Yes | Yes |

Blasto Vibe could suggest Codemagic for the mobile apps. The [second rule](growth-build.blastospec) allows a private test build only when the selected account is connected and Jo has approved that build. A public release needs separate approval.

| Selected account connected? | Owner approved this build? | Allow private build? |
| --- | --- | --- |
| No | No | No |
| No | Yes | No |
| Yes | No | No |
| Yes | Yes | Yes |

**Source preview after 0.5.0.** From the repository root with Rust 1.88, the `wasm32-wasip1` target and Node 24, run the [offline test](../test-growth.mjs).

```sh
cargo build --release --locked --manifest-path .blasto/Cargo.toml
node test-growth.mjs
```

Expect `Blasto Spec checked 8 growth examples on native and WASI.` The test passes `0` for no and `1` for yes to [two Blasto functions](../growth.blasto). On each target, `spec check --also` checks both sets of results against the tables. These sample inputs stand in for real checks. The test never opens a link, verifies an account or approval, signs anyone up, starts a cloud build or publishes an app.

## Count confirmations for the last table

What if two parties ask for the last table at the same time? This separate [counting example](../steakhouse.blasto) takes all requests for one dinner time in a single call. It runs independently of the Reserve link.

| Requests at one dinner time | Expected confirmations |
| --- | --- |
| 0 | 0 |
| 1 | 1 |
| 2 | 1 |

**Source preview.** From the repository root with Rust 1.88, the `wasm32-wasip1` target and Node 24, run the [test](../test-steakhouse.mjs).

```sh
cargo build --release --locked --manifest-path .blasto/Cargo.toml
node test-steakhouse.mjs
```

Expect `Blasto Spec checked 3 steakhouse examples on native and WASI.` The test measures both programs and checks the two reports against [one draft](steakhouse.blastospec). These three examples are separate from the eight cart and greeting examples.

Two separate calls with one request each would both return one. The helper cannot reserve a table or prevent double booking. See the [plan](https://github.com/blastoinc/blasto/blob/main/PLAN.md#test-the-last-table) for proposed tests of simultaneous requests and retries. The [two menu previews](../dining.blasto) need a separate browser check.

## The cart runs in your browser

Open the [examples](https://blasto.dev/#examples), choose **cart.blasto** and press **Run**. Change the inputs and run again. The [cart rules](cart.blastospec) use whole dollars, just like the form.

| Price | Quantity | Expected total |
| --- | --- | --- |
| $5 | 3 | $15 |
| $5 | 0 | $0 |
| $0 | 3 | $0 |
| $7 | 4 | $28 |

[The build test](../test-demos.mjs) runs the same prebuilt [cart program](https://github.com/blastoinc/blasto/blob/main/examples/migration/cart.blasto) through the site's WebAssembly runner using a local worker. This checks the calculation. The [Chromium check](#measure-the-cart-in-chromium) also fills in the form at two screen widths.

## The server chooses the time

Try [the Cloudflare greeting](https://blasto.dev/cloudflare/). The [greeting rules](greeting.blastospec) check how the [Worker](../edge.mjs) responds to each kind of request. Request numbers below identify fixed examples in [the local test](../test-edge.mjs).

| ID | Request to `/api/greeting` | Expected response |
| --- | --- | --- |
| 1 | Ask for a greeting with GET | 200, success |
| 2 | Try to set the hour with `?hour=12` | 400, invalid request |
| 3 | Send data with POST | 405, method unavailable |
| 4 | Ask for headers with HEAD | 405, method unavailable |

The draft checks response codes. The existing [greeting tests](../greeting.blasto) and Worker test separately check the greeting text. A passing build says nothing about live availability.

## Run either check offline

**Source preview after 0.5.0.** From the repository root, build the compiler and check the cart and greeting drafts together.

```sh
cargo build --release --locked --manifest-path .blasto/Cargo.toml
.blasto/target/release/blasto spec check spec/cart.blastospec --also spec/greeting.blastospec
```

Both files are valid. All eight examples are skipped because the command has no measurements. [Try the two sample reports](https://github.com/blastoinc/blasto/blob/main/spec/README.md#check-both-website-rules-together) to see all eight pass. Supply just the matching cart report and four greeting examples stay skipped (exit 2). Use the tests below to measure the programs yourself.

Follow the [site build guide](../README.md#local-build) once. With the release compiler, WASI target and Node 24 ready, run either pair from the repository root.

```sh
node build-demos.mjs
node test-demos.mjs
```

```sh
node build-edge.mjs
node test-edge.mjs
```

Both pairs run in the existing website checks. The tests choose fixed inputs independently. The [comparison](check.mjs) requires the native [Blasto Spec checker](https://github.com/blastoinc/blasto/blob/main/spec/). It checks a fresh report for each target, including IDs, inputs, units and answers. Neither draft chooses code, commands or network destinations.

To check only the files, use `.blasto/target/release/blasto spec check spec/cart.blastospec` or `.blasto/target/release/blasto spec check spec/greeting.blastospec`. Each should report four valid examples. The checker is built into the source preview after 0.5.0.

## Save and replay eight results

**Source preview after 0.5.0.** Build the demos and the greeting as shown above. Run this from the project root with a temporary folder outside the checkout.

```sh
parent=$(mktemp -d) || exit 1
reports="$parent/results"
node test-feature.mjs --save "$reports"
.blasto/target/release/blasto spec check spec/cart.blastospec \
  --results "$reports/cart-results.json" --target blasto-browser \
  --also spec/greeting.blastospec \
  --results "$reports/greeting-results.json" --target blasto-worker
```

Look for `examples-match` and four passed IDs in each group. The Node command runs the local programs and checks all eight answers. The last command reads the saved measurements without running either program. A report records the inputs and answers. It cannot prove where they came from.

Leave off `--save "$reports"` to check without keeping files. Saving requires a new folder with an existing parent outside this checkout. The tests never overwrite an earlier run.

## Save the tour checks too

**Source preview after 0.5.0.** A cart can charge for three tickets correctly while the bus is still a seat short. Check [who rides](#check-the-tour-booking) alongside the cart and greeting. Use the same local build and a new folder.

```sh
parent=$(mktemp -d) || exit 1
reports="$parent/results"
node test-feature.mjs --tour --save "$reports"
.blasto/target/release/blasto spec check spec/tour.blastospec \
  --results "$reports/tour-blasto-native.json" --target blasto-native
.blasto/target/release/blasto spec check spec/tour.blastospec \
  --results "$reports/tour-blasto-wasi.json" --target blasto-wasi
```

The first check prints two summaries, each with **11 passes**. Both use the same four cart totals and four greetings. Each adds three seat counts from its own build. The folder holds four reports. The last two commands check just the three bookings in each build without running the app again.

Choose either `--tour` or `--restaurant`. If either tour build leaves the guide behind or a report names the wrong target, the check fails before saving the folder. The examples count seats without making reservations.

## Measure the cart in Chromium

Start with three items at $5 each. Press **Run** and change the price to $7 before the first answer comes back. The page should keep the old $15 total hidden. Press **Run** again to see $21.

The [optional browser test](../test-cart-browser.mjs) makes that edit while the first worker is waiting. It checks that the worker actually returned 15. Then it tries the four [cart examples](#the-cart-runs-in-your-browser) in the form at 1280 and 390 pixels wide. Only those four examples go into the report.

**Source preview after 0.5.0.** Use the local site build above, Node 24, Playwright and Chromium. The test uses Playwright’s Chromium by default. To use an installed copy on Linux, set `CHROMIUM_PATH` to its full path. These are optional test tools. Run from the project root with the `playwright` package available to Node.

The last step uses [the cart comparison added in #169](https://github.com/blastoinc/blasto/pull/169). Keep the two reports in separate folders.

```sh
parent=$(mktemp -d) || exit 1
node test-feature.mjs --save "$parent/offline"
node test-cart-browser.mjs --save "$parent/browser"
node .blasto/spec/check-website.mjs --compare-cart "$parent/offline" "$parent/browser"
```

Look for [four passes per report](https://github.com/blastoinc/blasto/blob/main/spec/README.md#compare-the-browser-and-offline-carts) and an empty `different` list. Both widths must pass and agree before the browser test writes one `cart-results.json` in a new folder outside the checkout. Without `--save`, it keeps no report. Both tests use the same prebuilt cart. The browser reads local assets only. Passing here says nothing about availability on Cloudflare or support in other browsers.

## Save the restaurant checks too

**Source preview after 0.5.0.** After the same local build, add `--restaurant` before `--save` to keep all five rules together.

```sh
parent=$(mktemp -d) || exit 1
reports="$parent/results"
node test-feature.mjs --restaurant --save "$reports"
node .blasto/spec/check-website.mjs --reports "$reports" --restaurant blasto-native
node .blasto/spec/check-website.mjs --reports "$reports" --restaurant blasto-wasi
```

The first run creates eight files. The last two commands replay the same cart and greeting with either the native or WASI restaurant results. Each should show **19 passes**. That includes four checks of the Reserve link, four of the private build rule and three of the last table. The two runs share eight results, so count each example once.

Leave off `--restaurant` on replay to see what the cart and greeting cover alone. Eleven examples stay skipped (exit 2). Requesting a set with a missing file gives an invalid report (exit 1). A wrong answer such as allowing a build before approval gives a mismatch (exit 4). The tests use local programs. No booking or app build takes place.

## What still needs review?

Keep the expected answers separate from the implementation. If the rules change, review the old and new decisions before updating the revision and tests. A passing test does not approve a change. The next candidate is the video player. Should leaving the film section always pause playback? That question is open.

## Appearance and navigation

[The visual refresh contract](visual-refresh.blastospec) covers Blasto UI 2.2.0,
the footer theme controls, the five-item menu, form feedback and narrow screens.
[The language contract](i18n.blastospec) covers path-based rendering, browser
language detection and the footer link. Run `node test-i18n.mjs` before building.
Run `node test-site.mjs` after building. With the same Playwright and Chromium
setup as the cart check, run `node test-ui-browser.mjs` to exercise the controls
and check the generated pages in both languages and both themes. The browser
suite checks footer contrast at 390 and 1440 pixels and overflow at six widths.

## Waitlist

[waitlist.blastospec](waitlist.blastospec) records `POST /api/v1/waitlist` and the `/api/waitlist` alias. The Worker validates the request and forwards it to Admin.

## Signup and billing

[signup-billing.blastospec](signup-billing.blastospec) maps request examples to HTTP statuses for the plans, trial, Checkout, status, portal and Stripe webhook APIs, including Turnstile checks on public posts. During the invite-only trial, `/pricing/`, `/signup/` and `/trial/` show one action: Start 14-day free trial. [Node tests](../test-signup.mjs) exercise the behavior and English and Spanish parity for `/signup/`, `/trial/` and the success and cancel pages. See [the integration guide](../docs/STRIPE_SIGNUP.md).

## Blasto Free phone verification

[free-premium.blastospec](free-premium.blastospec) records `POST /api/signup/free-premium/phone/start` and `POST /api/signup/free-premium/phone/check`, the mobile-only text check, hourly send limits and the Admin grant. Trial reservation uses the same canonical email hash.

## Deployment copy

[BlastoSpec v11 deployment contract](deployment.blastospec) records where the install
note and storage note appear, which platform terms stay off the public pages and the commercial
runtime requirements. Site checks cover the rendered copy in both languages. Product release checks for installation
and Ed25519 enforcement belong to the respective runtimes.

## Language guide

[guide.blastospec](guide.blastospec) records the complete compiler reference on `/blasto/guide/` and `/es/blasto/guide/`, including the `#cli` anchor, searchable standard library modules and generated CLI, builtin and error listings. Refresh the catalog with `node scripts/sync-blasto-guide.mjs`.

## Blasto Forge

[service.blastospec](service.blastospec) records `/app-forge/` and `/es/app-forge/`, the permanent redirects from earlier Forge addresses, the product screenshot, and the copy for signing in with Blasto Core, reviewing the live project preview, and downloading signed builds.

## Desktop downloads

[downloads.blastospec](downloads.blastospec) records `/download/` and `/es/download/`, the public file names of every app, the Linux release key, and which apps are released. To add an app, wait for its **Publish download** run, then list it in `released` and in [releases.blasto](../releases.blasto) together. Site checks compare the two.

## Image viewer

[lightbox.blastospec](lightbox.blastospec) records click and tap to expand screenshots and content images on every public page, including `/es/`. Site checks cover the shared stylesheet, script and bilingual labels.

## Homepage and videos

[videos.blastospec](videos.blastospec) records the four-length HTML5 player on `/` and `/videos/`, English captions, shareable video hashes, the waitlist button under the homepage player, chapter seeking on the deep dive, per-product walkthroughs and the categorized catalog on `/videos/`. Site checks cover the rendered players in both languages.
