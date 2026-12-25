# Blasto Language Guide

> Learn Blasto 0.8.0 with short, working examples. Covers types, functions, errors, tests, the standard library, Cloudflare Workers and the command line.

This is the plain Markdown version of https://blasto.dev/blasto/guide/. It covers the same sections with the same examples.

## Rules for writing Blasto

- Write one `main` function in the file you run. List its command-line inputs as typed parameters, in order.
- Use TypeScript-style syntax, but only the features shown here or listed by `blasto doc --builtins`. Blasto files do not run JavaScript.
- Type every parameter and result. Use `u32` for counts, `i64` for signed numbers, `string` for text and `boolean` for true or false.
- End statements with a semicolon. Compare with `===` or `!==`.
- Keep operands the same type. Convert with calls such as `u32(count)` or `float(count)`.
- Handle anything that may be missing with `??` or `if (const item = ...) { ... } else { ... }`.
- Put tests outside functions, as in `test(total(5, 3) === 15);`.
- Run `blasto check main.blasto --json`, fix the first error and check again. Then run `blasto test main.blasto`.

## Quick start

You need Rust 1.88 or later and a native linker. Install Blasto with npm, which also needs Node.js 22 or later, then check your tools.

```sh
npm install --global blasto@0.8.0
blasto --version
blasto doctor
```

[See every way to install Blasto](https://blasto.dev/blasto/#install)

This guide covers Blasto 0.8.0. Other installers may still offer an older version without some of these features.

### Write your first program

Three tickets at $5 each cost $15. Save this as main.blasto.

```blasto
function total(price: u32, quantity: u32): u32 {
    return price * quantity;
}

function main(price: u32, quantity: u32): void {
    console.log(total(price, quantity));
}
```

```output
15
```

The program starts at main. Its inputs come from the command line, in order. Blasto reads and checks them for you.

Check the file, then run it. Put the inputs after the two dashes.

```sh
blasto check main.blasto --json
blasto run main.blasto -- 5 3
```

## Syntax and types

If you know TypeScript, most of this will look familiar. Blasto is stricter. Types never mix by accident and a calculation that does not fit its type stops the program.

- `const` for a value that stays the same.
- `let` for a value that changes.
- `===` `!==` compare two values of the same type.
- `;` ends every declaration, call, assignment and return.
- `console.log(value);` prints one line.

### Types

| Type | Use it for |
| --- | --- |
| `u8 u16 u32 u64` | Whole numbers from zero up. Use u32 for counts. |
| `i8 i16 i32 i64` | Whole numbers that can be negative. |
| `float` | Numbers with a fraction. Write 3.0, not 3. Keep money in whole cents. |
| `string` | Text. |
| `boolean` | True or false. |
| `bytes` | Raw data. |
| `u32[]` | A list of one type. |
| `Map<string, u32>` | A value for each key, sorted by key. |
| `Set<string>` | One of each value. |
| `interface` | Named fields that belong together. |
| `enum` | One choice from a fixed list. |

### Put values in text

Use backticks to place a value inside text.

```blasto
function main(): void {
    const name = "  Sam  ";
    console.log(`Welcome, ${name.trim()}!`);
}
```

```output
Welcome, Sam!
```

### Loops and conditions

Count the menu items that cost $5 or less. The lines that start with test check the answer.

```blasto
/// Count menu items that cost at most the given amount.
/// test(affordable(5) === 2);
function affordable(limit: u32): u32 {
    const prices = [4, 5, 6];
    let count = 0;
    for (const price of prices) {
        if (price <= limit) {
            count = count + 1;
        }
    }
    return count;
}

test(affordable(3) === 0);
test(affordable(6) === 3);

function main(): void {
    console.log(affordable(5));
}
```

```output
2
```

### Records and lists

An interface describes a record. Records can hold other records and lists. The same types read and write JSON.

```blasto
interface Address { city: string; }
interface Customer { name: string; address: Address; }
interface Item { name: string; price: u32; }
interface Order { customer: Customer; items: Item[]; }

function total(order: Order): u32 {
    return order.items.reduce((sum, item) => sum + item.price, 0);
}

function main(): void {
    const order: Order = {
        customer: { name: "Sam", address: { city: "Lima" } },
        items: [{ name: "Tea", price: 4 }, { name: "Cake", price: 6 }],
    };
    console.log(order.customer.address.city);
    console.log(order.items[1].name);
    console.log(total(order));

    const saved = JSON.stringify(order);
    const again: Order = JSON.parse(saved);
    console.log(again === order);
}
```

```output
Lima
Cake
10
true
```

A value inside another one is a copy. To change it, replace the whole item.

### Count with a map

A key may be missing, so give a fallback after the two question marks.

```blasto
function count(votes: string[]): Map<string, u32> {
    const totals = new Map<string, u32>();
    for (const name of votes) {
        totals.set(name, (totals.get(name) ?? 0) + 1);
    }
    return totals;
}

function main(): void {
    const totals = count(["Tea", "Cake", "Tea"]);
    for (const [name, votes] of totals) {
        console.log(name, " ", votes);
    }
}
```

```output
Cake 1
Tea 2
```

### Handle every case

An enum lists the choices and match picks an answer for each one. If you forget a case, the program does not compile.

```blasto
enum Order { Tea, Cake(slices: u32), Nothing }

function price(order: Order): u32 {
    return match (order) {
        Order.Tea => 3,
        Order.Cake(slices) => slices * 4,
        Order.Nothing => 0,
    };
}

test(price(Order.Tea) === 3);

function main(): void {
    console.log(price(Order.Cake(2)));
}
```

```output
8
```

## Functions and modules

Give every input a type and write the result type after the parentheses. Use void when there is no result.

```blasto
/// Add the prices in any order.
function total(prices: u32[]): u32 {
    let sum = 0;
    for (const price of prices) {
        sum = sum + price;
    }
    return sum;
}

test(total([4, 3, 2]) === 9);
test(total([5, 3]) === 8);

function main(): void {
    console.log(total([4, 3, 2]));
}
```

```output
9
```

### Work with lists

Pass a short function to keep, change or total items. Here you buy two of each snack that costs $5 or less.

```blasto
function main(): void {
    const prices: u32[] = [4, 5, 6];
    const affordable = prices.filter(price => price <= 5);
    const pairs = affordable.map(price => price * 2);
    const total = pairs.reduce((sum, cost) => sum + cost, 0);
    console.log(total);
}
```

```output
18
```

List methods such as sort and reverse return a new list and leave the old one alone.

### One helper for many types

A type parameter stands for a type you choose later.

```blasto
function last<T>(items: T[], other: T): T {
    return items.at(-1) ?? other;
}

function main(): void {
    console.log(last(["Sam", "Jo"], "Nobody"));
    console.log(last([3, 5], 0));
}
```

```output
Jo
5
```

### Share code between files

Export what other files need. This file holds an order and its price calculation.

```blasto
/// One kind of item and how many to buy.
export interface Order { unitCents: u16; quantity: u16; }

/// Return the cost of the whole order in cents.
export function subtotal(order: Order): u32 {
    return u32(order.unitCents) * u32(order.quantity);
}

/// Other market pages can show where to collect an order.
export function pickup(): string {
    return "South gate stall";
}
```

Import each name at the top of the entry file. Give it 3 bags as input and it prints 375.

```blasto
import { Order, subtotal } from "./prices.blasto";

/// Each bag of apples costs 125 cents.
@GET("/apples", "cents", bags >= 1 && bags <= 6)
export function apples(bags: u16): u32 {
    const order: Order = { unitCents: 125, quantity: bags };
    return subtotal(order);
}

test(apples(1) === 125);
test(apples(3) === 375);
test(apples(6) === 750);

function main(bags: u16): void {
    if (bags < 1 || bags > 6) {
        fail("Choose 1 to 6 bags.");
    }
    console.log(apples(bags));
}
```

```output
375
```

- Keep main, tests and routes in the entry file.
- Start each path with ./ and stay in the same folder or a subfolder.
- Give each function and interface a unique name across the program.

## Error handling

Blasto has no exceptions to catch. When something can fail, choose what happens next.

- **Stop.** Use the call by itself. If it fails, the program stops and prints the reason.
- **Use a fallback.** Add two question marks and another value.
- **Decide.** Use if with const for success and else for failure.

### When nothing matches

No name starts with J, so this prints the fallback.

```blasto
function main(): void {
    const names = ["Sam", "Lee"];
    const guest = names.find(name => name.startsWith("J")) ?? "Guest";
    console.log(guest);
}
```

```output
Guest
```

### Check JSON before you use it

The first branch gets a complete ticket. Missing fields, extra fields and wrong types all go to else.

```blasto
interface Ticket { seat: u32; }

/// Show the seat number or ask for a valid ticket.
function readTicket(saved: string): string {
    if (const ticket: Ticket = JSON.parse(saved)) {
        return `Seat ${ticket.seat}`;
    } else {
        return "Check your ticket.";
    }
}

test(readTicket('{"seat":7}') === "Seat 7");
test(readTicket('{}') === "Check your ticket.");

function main(): void {
    console.log(readTicket('{"seat":7}'));
    console.log(readTicket('{}'));
}
```

```output
Seat 7
Check your ticket.
```

### Read a number from text

Someone types a quantity. Accept a whole number or ask them to try again.

```blasto
function main(): void {
    const answer = " 12 ";
    if (const count = u32(answer.trim())) {
        console.log(count);
    } else {
        console.log("Enter a whole number.");
    }
}
```

```output
12
```

### Show the reason

Some calls explain what went wrong. Name the reason in else.

```blasto
function main(): void {
    if (const data: bytes = Bytes.fromHex("tea")) {
        console.log(data.length);
    } else (const reason) {
        console.log(reason);
    }
}
```

```output
the text is not valid hex
```

To end a command with an error, call fail with a short message inside main.

### Common mistakes

| If you wrote | Write this | Why |
| --- | --- | --- |
| `name.upper()` | `name.toUpperCase()` | Blasto uses the JavaScript names. |
| `"Seat " + number` | `` `Seat ${number}` `` | Numbers never turn into text by themselves. |
| `names[names.length - 1]` | `names.at(-1) ?? "Empty"` | An empty list has no last item. |
| `names.sort();` | `const sorted = names.sort();` | Sorting returns a new list. |
| `2.5 * count` | `2.5 * float(count)` | A float never mixes with a whole number. |

## Testing

Write tests in the same file, outside your functions. Running the program skips them and testing skips main.

```blasto
function wheels(bikes: u32): u32 {
    return bikes * 2;
}

test(wheels(0) === 0);
test(wheels(3) === 6);

function main(): void {
    console.log(wheels(3));
}
```

```output
6
```

### Test a whole range

An empty cart costs nothing at any price. This checks prices from 0 through 15 and reports 17 passed tests.

```blasto
/// A cart with no items costs nothing.
function total(price: u32, quantity: u32): u32 {
    return price * quantity;
}

test(total(2, 2) === 4);
test.each(0, 16, price => total(price, 0) === 0);

function main(): void {
    console.log(total(5, 0));
}
```

```output
0
```

### Test your comments

Put an example in a comment above a function. It documents the function and you can run it too. Save this one as tickets.blasto.

```blasto
/// Count one seat per person.
/// test(seats(3, 1) === 4);
function seats(guests: u32, staff: u32): u32 {
    return guests + staff;
}

function main(): void {
    console.log(seats(3, 1));
}
```

```output
4
```

Run the tests, see which functions they reach, then run the examples in comments.

```sh
blasto test main.blasto
blasto test main.blasto --coverage
blasto test tickets.blasto --doc
```

Tests stay offline. Network and file calls fail in tests, so test your fallback instead.

## Standard library

Text, list and JSON functions are built in. For files, web services and more, import a module by name. It comes with the compiler.

### Save and read a file

This writes a menu to a file and reads it back.

```blasto
import { readText, writeText } from "blasto:fs";

function main(): void {
    writeText("menu.txt", "Mint tea");
    console.log(readText("menu.txt"));
}
```

```output
Mint tea
```

### Read a spreadsheet

Turn CSV text into typed records.

```blasto
import { parseRecords } from "blasto:csv";

interface Drink { name: string; price: string; }

function main(): void {
    const drinks: Drink[] = JSON.parse(parseRecords("name,price\n\"Tea, hot\",3\nMilk,2"));
    for (const drink of drinks) {
        console.log(drink.name, " costs ", drink.price);
    }
}
```

```output
Tea, hot costs 3
Milk costs 2
```

### Call a web service

Replace the address with your own. The first build downloads Rust packages and can take a few minutes.

```blasto
import { get } from "blasto:http";

function main(): void {
    const menu = get("http://127.0.0.1:8000/menu.txt");
    console.log(menu.trim());
}
```

Keep keys in environment variables. Give Blasto only the name of the variable.

```text
get(url, { bearerEnv: "MENU_TOKEN" })
```

### Complete module reference

Every standard library module from the compiler is listed below, including databases, email, payments, cloud storage and AI services. Search by module, function or example. SQLite, PostgreSQL and MySQL programs can use blasto:sql, and dedicated modules cover PostgreSQL, MySQL, MongoDB and Redis.

Reference descriptions come from the compiler metadata.

## Built-in functions and types

These types and functions are always available. Each function lists its signature, a short description and a runnable example from the compiler.

## Error codes

When a command fails, JSON output includes one of these codes. Each code has a description and a command that can produce it.

## Cloudflare Workers and WASI

Add a route above a function to answer web requests. The same file runs on your computer, as a standalone server or as a Cloudflare Worker. Save this as greeting.blasto.

```blasto
/// Return the greeting for the home page.
@GET("/", "message")
function hello(): string {
    return "Hello, Blasto!";
}

function main(): void {
    console.log(hello());
}
```

```output
Hello, Blasto!
```

Start a local server and open 127.0.0.1:3000 in your browser. The reply is JSON with a message field.

```sh
blasto serve greeting.blasto --port 3000
```

### Read an input

A route input comes from the web address. This one answers /menu?position=1 with the soup. An invalid number gets HTTP 400 before your function runs.

```blasto
/// Look up a menu item by position, starting at zero.
@GET("/menu", "item")
function menu(position: u32): string {
    const names = ["Tea", "Soup"];
    if (const name = names[position]) { return name; } else { return "No item here."; }
}

test(menu(0) === "Tea");
test(menu(1) === "Soup");
test(menu(2) === "No item here.");

function main(): void {
    console.log(menu(1));
    console.log(menu(2));
}
```

```output
Soup
No item here.
```

- Route inputs can be u8, u16 or u32. A route returns one of those types or a string.
- Routes answer GET requests only.
- Every route is public. Keep private data out of replies and web addresses.

### Build a Worker

Check your file, build it and try it on your computer. You need Node.js 22.19 or later for the last command, but no Cloudflare account. Open 127.0.0.1:8844 to see the reply.

```sh
rustup target add wasm32-wasip1
blasto doctor --target=cloudflare-workers greeting.blasto
blasto build greeting.blasto --emit=worker --release -o hello-worker
npx --yes wrangler@4.176.0 dev --local --config hello-worker/wrangler.jsonc
```

The build makes a new folder with the WebAssembly program and a Wrangler configuration. Choose a new name each time.

[Try a live Worker](https://blasto.dev/cloudflare/)

### Build for WASI

WASI runs a command-line program as WebAssembly. Run the file in any WASI Preview 1 runtime. Of the modules above, only CSV, YAML and TOML work in this build.

```sh
rustup target add wasm32-wasip1
blasto build main.blasto --release --target wasm32-wasip1 -o main.wasm
```

## CLI reference

Every compiler command from blasto --help and blasto spec --help is listed below, grouped by category, with flags and runnable examples. Most commands use src/main.blasto when you leave out the file. Add --json to check, test and doc for output that tools can read.

Working with an AI assistant? These commands print a short writing guide and the full function lists. They work offline and never call a model.

```sh
blasto doc --agent
blasto doc --builtins --json
blasto doc --stdlib --json
```

[Read the full language reference on GitHub](https://github.com/blastoinc/blasto/tree/main/docs/language)

<!-- generated compiler reference -->

## Complete compiler reference

This appendix is generated from `blasto doc --reference --json`.

### CLI commands

#### Run a program

- `blasto <file.blasto> [--release] [-- args...]`: Compile and run an entry file.
  - `--release`: Build with release optimizations.
  - `-- args...`: Pass the remaining words to main.

```sh
blasto examples/hello.blasto
```

- `blasto run [file] [--release] [--save-as new-file] [-- args...]`: Compile and run a program.
  - `--release`: Build with release optimizations.
  - `--save-as`: Save the native program to a new file.
  - `-- args...`: Pass the remaining words to main.

```sh
blasto run examples/hello.blasto
```

```sh
blasto run examples/hello.blasto --release
```

#### Check types

- `blasto check [file] [--json]`: Parse and type-check without running.
  - `--json`: Print a JSON result.
  - `--suggest`: Show possible edits for a type mistake.
  - `--save-as`: Save a type-checked copy of a suggested edit.
  - `--expect-get`: Require a public @GET path. Repeat for each path.

```sh
blasto check examples/hello.blasto --json
```

```sh
blasto check examples/hello.blasto --json --suggest
```

- `blasto check [file] --json --suggest [--save-as new.blasto]`: Show possible edits. Optionally save a type-checked copy without running it.
  - `--json`: Print a JSON result.
  - `--suggest`: Show possible edits for a type mistake.
  - `--save-as`: Save a type-checked copy without replacing the original.

```sh
blasto check guests.blasto --json --suggest --save-as fixed.blasto
```

#### Run tests

- `blasto test [file] [--coverage] [--json] [--release] [--target wasm32-wasip1] [--doc]`: Run tests. --doc runs examples in comments.
  - `--coverage`: Show which helpers the tests called.
  - `--json`: Print a JSON result.
  - `--release`: Build with release optimizations.
  - `--target`: Run tests for a target such as wasm32-wasip1.
  - `--doc`: Run only examples in /// comments.
  - `--isolate`: Run tests in local Docker with the Linux SDK.
  - `--extra-tests`: Also run examples from a .tests file.

```sh
blasto test examples/hello.blasto
```

```sh
blasto test examples/hello.blasto --coverage --json
```

```sh
blasto test tickets.blasto --doc
```

#### Read documentation

- `blasto doc [file] [--json]`: Show interfaces, signatures and /// comments.
  - `--json`: Print signatures as JSON.

```sh
blasto doc examples/hello.blasto --json
```

- `blasto doc --agent [--json]`: Print the short Blasto guide for coding agents.
  - `--agent`: Print the short writing guide.
  - `--agent=examples`: Print four short programs.
  - `--agent=text`: Show examples for working with text.
  - `--agent=read`: Show how to predict printed lines from named inputs.
  - `--json`: Print the guide as JSON.

```sh
blasto doc --agent
```

```sh
blasto doc --agent=examples --json
```

- `blasto doc --read-prompt <file.blasto> --json [-- args...]`: Print the reading guide, full source and named inputs locally.
  - `--read-prompt`: Build a local reading prompt. No model call.
  - `--json`: Required. Print the prompt as JSON.

```sh
blasto doc --read-prompt examples/hello.blasto --json
```

- `blasto doc --builtins [--json]`: List library functions and examples offline.
  - `--builtins`: List built-in functions.
  - `--json`: Print the builtins catalog as JSON.

```sh
blasto doc --builtins --json
```

- `blasto doc --stdlib [--json]`: List blasto:* modules, signatures and targets.
  - `--stdlib`: List standard library modules.
  - `--json`: Print the stdlib catalog as JSON.

```sh
blasto doc --stdlib --json
```

- `blasto doc --cli [--json]`: List compiler commands and flags.
  - `--cli`: List compiler commands.
  - `--json`: Print the CLI catalog as JSON.

```sh
blasto doc --cli --json
```

- `blasto doc --errors [--json]`: List JSON error codes.
  - `--errors`: List JSON error codes.
  - `--json`: Print the error catalog as JSON.

```sh
blasto doc --errors --json
```

- `blasto doc --reference [--json]`: Print builtins, stdlib, CLI and errors together.
  - `--reference`: Print the combined catalog.
  - `--json`: Print the combined catalog as JSON.

```sh
blasto doc --reference --json
```

- `blasto doc [file] --affected name [--json]`: Find callers, routes and tests that may use a function.
  - `--affected`: Name the function to trace.
  - `--json`: Print the callers as JSON.

```sh
blasto doc examples/tickets.blasto --affected seats
```

- `blasto doc [file] --openapi`: Describe @GET routes in OpenAPI 3.1 JSON.
  - `--openapi`: Print OpenAPI 3.1 JSON for @GET routes.

```sh
blasto doc examples/web.blasto --openapi
```

#### Build a program

- `blasto build [file] [--release] [-o path] [--emit=bin|asm|rust|server|cgi|worker]`: Build a native program, listing, server, CGI or Worker.
  - `--release`: Build with release optimizations.
  - `-o`: Write the output to this path.
  - `--emit=bin`: Build a native program. This is the default.
  - `--emit=asm`: Write an assembly listing.
  - `--emit=rust`: Write the generated Rust source.
  - `--emit=server`: Build a standalone HTTP server.
  - `--emit=cgi`: Build a CGI program.
  - `--emit=worker`: Build a Cloudflare Worker folder.
  - `--target`: Cross-compile for a Rust target triple.
  - `--expect-get`: Require a public @GET path on server, CGI or Worker builds.

```sh
blasto build examples/hello.blasto -o hello
```

```sh
blasto build examples/hello.blasto --emit=asm
```

```sh
blasto build examples/web.blasto --emit=server -o target/server
```

- `blasto build [file] --emit=browser --function name`: Call one pure helper from JavaScript.
  - `--emit=browser`: Build a browser module.
  - `--function`: Name the pure helper JavaScript can call.
  - `--public-get`: Select a self-contained @GET handler.
  - `--release`: Build with release optimizations.
  - `-o`: Write the browser files to this directory.

```sh
blasto build examples/browser/page.blasto --emit=browser --function seating
```

#### Serve routes

- `blasto serve [file] [--port 3000]`: Serve @GET routes on 127.0.0.1.
  - `--port`: Listen on this local port. The default is 3000.
  - `--threads`: Run handlers in parallel. Use 1 to 64. The default is 1.
  - `--watch-ms`: Report panics, repeated 500s and slow replies.
  - `--release`: Build with release optimizations.
  - `--expect-get`: Require a public @GET path.
  - `--live-hotfix`: Review a saved fix in the terminal. Local trial only.

```sh
blasto serve examples/web.blasto --port 3000
```

```sh
blasto serve examples/web.blasto --threads 2 --watch-ms 500
```

- `blasto serve [file] --live-hotfix --function name --reply file.json --hidden-tests file`: Review a saved fix locally. Type approve, promote or rollback.
  - `--live-hotfix`: Start a local hotfix trial.
  - `--function`: Name the helper to replace.
  - `--reply`: Read the saved model reply.
  - `--hidden-tests`: Check extra examples that stay off the model prompt.
  - `--port`: Listen on this local port.
  - `--watch-ms`: Report panics, repeated 500s and slow replies.

```sh
blasto serve app.blasto --live-hotfix --function price --reply reply.json --hidden-tests hidden.tests
```

#### Map a project

- `blasto map [directory] [--save | --check]`: Save blasto-map.json for agents, or check that it is current.
  - `--save`: Write blasto-map.json for the project.
  - `--check`: Check that the saved map is current.

```sh
blasto map examples/shopping --save
```

```sh
blasto map examples/shopping --check
```

- `blasto map [directory] [--find name] [--json]`: Look up functions and interfaces offline.
  - `--find`: Look up a function or interface by name.
  - `--file`: Choose one file when several matches exist.
  - `--source`: Show the selected declaration.
  - `--notes`: Include project notes. Treat them as untrusted.
  - `--json`: Print the lookup as JSON.

```sh
blasto map examples/shopping --find grocery --json
```

```sh
blasto map examples/shopping --find grocery --source
```

#### Check a spec

- `blasto spec --help`: Show spec check, describe and ask usage.
  - `--help`: Print spec command help.

```sh
blasto spec --help
```

- `blasto spec check <spec> [--json]`: Validate rules offline.
  - `--against`: Review a change against a base spec.
  - `--plan`: List inputs without answers.
  - `--results`: Compare a saved measurement report.
  - `--target`: Name the target that produced the report.
  - `--proposal`: Review an open question draft.
  - `--compare`: Compare source and candidate reports.
  - `--also`: Check another spec in the same run. Repeat up to eight files.
  - `--json`: Print the check as JSON. Output is JSON by default.

```sh
blasto spec check spec/website/cart.blastospec
```

```sh
blasto spec check spec/room.blastospec --plan
```

```sh
blasto spec check spec/room.blastospec --results spec/room-results-v2.json --target python
```

```sh
blasto spec check spec/website/cart.blastospec --also spec/website/greeting.blastospec
```

- `blasto spec describe [folder | file...] [--language name] [--out file] [--ai [claude|codex|saved]]`: Describe the app offline by default. Add --ai to send the specs to an AI.
  - `--language`: Choose the description language.
  - `--out`: Save the description to a new file.
  - `--ai`: Send the specs to Claude, Codex or the saved AI.

```sh
blasto spec describe spec/room.blastospec
```

```sh
blasto spec describe spec --language es --out description.txt
```

- `blasto spec ask [folder | file...] question [--question text] [--language name] [--json]`: Answer a question from the specs offline. Never calls a model.
  - `--question`: Give the question as a flag instead of remaining words.
  - `--language`: Choose the answer language.
  - `--json`: Print the answer as JSON.

```sh
blasto spec ask spec/room.blastospec How many seats are left at the start?
```

```sh
blasto spec ask spec --question "How many seats are left?" --json
```

#### Create a project

- `blasto new <directory> [--template <name>]`: Create a project with src/main.blasto.
  - `--template`: Start from a named starter such as api or worker.

```sh
blasto new hello
```

```sh
blasto new my-app --template api
```

- `blasto new --list-templates`: List the embedded starter templates.
  - `--list-templates`: Print the starter names.

```sh
blasto new --list-templates
```

- `blasto doctor`: Check the native compiler and linker.
  - `--target=cloudflare-workers`: Check a Worker build of one file.
  - `--json`: Print the Worker doctor result as JSON.

```sh
blasto doctor
```

```sh
blasto doctor --target=cloudflare-workers examples/hello.blasto --json
```

- `blasto doctor --target=cloudflare-workers <file.blasto> [--json]`: Check that a file can build as a Cloudflare Worker.
  - `--target=cloudflare-workers`: Check Worker support for this file.
  - `--json`: Print the result as JSON.
  - `--expect-get`: Require a public @GET path.

```sh
blasto doctor --target=cloudflare-workers examples/web.blasto --json
```

#### Work with D1

- `blasto d1 migrate <db> --local`: Create or check a local D1 table with Wrangler.
  - `--local`: Use the local Wrangler database. Required.
  - `--persist-to`: Store state in this directory instead of .wrangler/state.

```sh
blasto d1 migrate shop --local
```

- `blasto d1 push <db> <key> --local`: Save one JSON array of flat objects under a key.
  - `--local`: Use the local Wrangler database. Required.
  - `--persist-to`: Store state in this directory instead of .wrangler/state.

```sh
blasto d1 push shop items --local < posts.json
```

- `blasto d1 pull <db> <key> --local`: Read the JSON stored under a key.
  - `--local`: Use the local Wrangler database. Required.
  - `--persist-to`: Store state in this directory instead of .wrangler/state.

```sh
blasto d1 pull shop items --local > copy.json
```

- `blasto d1 --help`: Show local D1 migrate, push and pull usage.
  - `--help`: Print D1 command help.

```sh
blasto d1 --help
```

#### Review a change

- `blasto diff <before.blasto> <after.blasto> [--only-body name] [--json]`: Compare two programs and show what changed.
  - `--only-body`: Compare only the named function body.
  - `--json`: Print the comparison as JSON.

```sh
blasto diff before.blasto after.blasto --json
```

#### Import other languages

- `blasto import php <file.php> [--list | --function name] [--json]`: List PHP functions or translate typed calculations without running PHP.
  - `--list`: List the PHP functions in the file.
  - `--function`: Translate one named function.
  - `--json`: Print the import result as JSON.

```sh
blasto import php examples/migration/tickets.php --list
```

```sh
blasto import php examples/migration/tickets.php --function admission --json
```

#### Connect a service

- `blasto connect github`: Sign in with GitHub CLI in your browser.

```sh
blasto connect github
```

- `blasto connect ai <provider> <model>`: Save a model name without calling it.

```sh
blasto connect ai ollama llama3.2
```

#### Receive alerts

- `blasto alerts --service name --handler name --revision COMMIT --queue DIR [--listen 4318 | --stdin]`: Receive local alerts for a named service and handler.
  - `--service`: Name the service.
  - `--handler`: Name the handler.
  - `--revision`: Record the commit under review.
  - `--queue`: Use this private queue directory.
  - `--listen`: Listen on this loopback port. Needs BLASTO_ALERT_TOKEN.
  - `--stdin`: Read alerts from standard input.

```sh
blasto alerts --service shop --handler price --revision HEAD --queue /tmp/alerts --stdin
```

#### Use an editor

- `blasto lsp`: Start the editor language server on standard input and output.
  - `--stdio`: Use standard input and output. This is the default.

```sh
blasto lsp
```

#### Repair a program

- `blasto explore <file> --function name [--against other.blasto] [--max N] [--expect 'call === value' [--save-as file.tests]] [--json]`: Check a boolean rule or compare two helpers offline.
  - `--function`: Name the helper to try.
  - `--against`: Compare with another file.
  - `--max`: Try inputs from 0 through N. Default 5, maximum 15.
  - `--expect`: Review one example call and expected value.
  - `--save-as`: Save the reviewed example in a new .tests file.
  - `--json`: Print the result as JSON.

```sh
blasto explore examples/hello.blasto --function main --max 5 --json
```

- `blasto suggest-tests <file> --function name [--configured | --reply file.json | --model name] [--json]`: Suggest missing tests. The expected answer stays blank.
  - `--function`: Name the helper to cover.
  - `--configured`: Use the saved AI choice.
  - `--reply`: Read a saved model reply.
  - `--model`: Ask a local model for ideas.
  - `--json`: Print the suggestion as JSON.

```sh
blasto suggest-tests examples/hello.blasto --function main --json
```

- `blasto fix [file] [--function name] (--configured | --model name | --reply file.json) [--hidden-tests file] [--apply | --isolate | --pr] [--json]`: Propose a repair for one helper. Only --apply changes the file.
  - `--function`: Name the helper to repair.
  - `--configured`: Use the saved AI choice.
  - `--model`: Ask a local model.
  - `--reply`: Read a saved model reply.
  - `--hidden-tests`: Check extra examples that stay off the prompt.
  - `--apply`: Write the checked repair to the file.
  - `--isolate`: Verify in local Docker.
  - `--pr`: Review a GitHub draft pull request in the terminal.
  - `--auto-pr`: Open a draft for a reproduced crash. Owner repositories only.
  - `--json`: Print the result as JSON.

```sh
blasto fix examples/hello.blasto --function main --reply reply.json --json
```

- `blasto generate [file] --function name [--configured | --reply file.json | --model name] [--hidden-tests file] [--isolate] [--json]`: Fill a missing calculation marked ?body.
  - `--function`: Name the helper with the missing body.
  - `--configured`: Use the saved AI choice.
  - `--reply`: Read a saved model reply.
  - `--model`: Ask a local model.
  - `--hidden-tests`: Check extra examples that stay off the prompt.
  - `--isolate`: Verify in local Docker.
  - `--json`: Print the result as JSON.

```sh
blasto generate hole.blasto --function price --reply reply.json --json
```

- `blasto propose <file.blasto> --function name --request report.json --model name [--provider ollama|openai] [--port N] [--json]`: Ask one local model about a reviewed replay report.
  - `--function`: Name the helper in the report.
  - `--request`: Read the reviewed replay report.
  - `--model`: Name the local model.
  - `--provider`: Use ollama or a local OpenAI-compatible server.
  - `--port`: Use this local model port.
  - `--json`: Print the proposal as JSON.

```sh
blasto propose app.blasto --function price --request report.json --model llama3.2 --json
```

- `blasto replay [file] --function name [--reply file.json] [--json] [--offline] [--isolate]`: Reproduce a failure offline. Never edits the source.
  - `--function`: Name the helper to replay.
  - `--reply`: Check a saved model reply.
  - `--json`: Print the report as JSON.
  - `--offline`: Stay offline. Replay is offline by default.
  - `--isolate`: Run in local Docker.

```sh
blasto replay app.blasto --function price --json
```

#### Show help

- `blasto --licenses`: Show compiler and third-party licenses.
  - `--licenses`: Print license notices.

```sh
blasto --licenses
```

- `blasto --help`: Show compiler commands.
  - `--help`: Print compiler help.

```sh
blasto --help
```

- `blasto --version`: Show the compiler version.
  - `--version`: Print the compiler version.

```sh
blasto --version
```

### Standard library modules

#### `blasto:http`

Send requests to web services and return the reply as text.

Runs on: native, workers.

```blasto
get("https://example.com/menu.txt")
```

- `headers`: Plain request headers. Put a name with a dash in quotes.
- `bearerEnv`: The environment variable that holds a bearer token.
- `headersEnv`: Headers whose values come from environment variables.
- `idempotencyKey`: Text for the Idempotency-Key header. Every try sends the same text.
- `followRedirects`: Go to the new address when a page has moved.
- `maxRedirects`: How many redirects to follow. Setting this also turns redirects on.
- `maxRetries`: How many more times to try after a failed request.
- `retryDelayMs`: The first wait in milliseconds. It doubles on each retry.
- `timeoutMs`: The time limit in milliseconds. It covers every try and wait.

- `get(url: string): string`: Fetch a URL with GET and return the reply as text.

```blasto
get("https://example.com/menu.txt")
```

- `post(url: string, body: string): string`: Send a POST body and return the reply as text.

```blasto
post("https://example.com/orders", "Tea")
```

- `put(url: string, body: string): string`: Send a PUT body and return the reply as text.

```blasto
put("https://example.com/menu", "Tea")
```

- `patch(url: string, body: string): string`: Send a PATCH body and return the reply as text.

```blasto
patch("https://example.com/menu", "Tea")
```

- `del(url: string): string`: Send DELETE. JavaScript reserves the word delete.

```blasto
del("https://example.com/orders/1")
```

- `request(method: GET | POST | PUT | PATCH | DELETE | HEAD | OPTIONS, url: string, body: string): string`: Send a named method. Choose GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS.

```blasto
request("HEAD", "https://example.com/menu", "")
```

- `getFull(url: string): string`: Fetch a URL with GET and return the whole reply as JSON, whatever the status is.

```blasto
getFull("https://example.com/menu.txt")
```

- `postFull(url: string, body: string): string`: Send a POST body and return the whole reply as JSON, whatever the status is.

```blasto
postFull("https://example.com/orders", "Tea")
```

- `requestFull(method: GET | POST | PUT | PATCH | DELETE | HEAD | OPTIONS, url: string, body: string): string`: Send a named method and return the whole reply as JSON, whatever the status is.

```blasto
requestFull("PUT", "https://example.com/menu", "Tea")
```

- `getBytes(url: string): string`: Fetch a URL with GET and return the body as base64.

```blasto
getBytes("https://example.com/tea.png")
```

- `postBytes(url: string, bodyBase64: string): string`: Send POST bytes written as base64 and return the reply as text.

```blasto
postBytes("https://example.com/photos", "VGVh")
```

- `requestBytes(method: GET | POST | PUT | PATCH | DELETE | HEAD | OPTIONS, url: string, bodyBase64: string): string`: Send bytes with a named method and return the whole reply as JSON.

```blasto
requestBytes("PUT", "https://example.com/photos", "VGVh")
```

- `postJson(url: string, json: string): string`: POST JSON text. Check that the body and the reply are JSON.

```blasto
postJson("https://example.com/orders", "{\"item\":\"Tea\"}")
```

- `requestJson(method: GET | POST | PUT | PATCH | DELETE | HEAD | OPTIONS, url: string, json: string): string`: Send JSON with a named method. Leave json empty for GET.

```blasto
requestJson("PUT", "https://example.com/menu", "{\"item\":\"Tea\"}")
```

- `postForm(url: string, fields: string): string`: POST a JSON object of form fields. Spaces and accents are encoded.

```blasto
postForm("https://example.com/orders", "{\"item\":\"Mint tea\"}")
```

- `postMultipart(url: string, parts: string): string`: POST a JSON list of text or file parts.

```blasto
postMultipart("https://example.com/photos", "[{\"name\":\"note\",\"text\":\"Tea\"}]")
```

#### `blasto:sql`

Read and change rows in PostgreSQL, MySQL, SQLite or Cloudflare D1.

Runs on: native, workers.

```blasto
query("SELECT name FROM drinks", "[]")
```

- `urlEnv`: The variable with the database address. Native programs only.
- `binding`: The D1 binding name. Workers only.

- `query(sql: string, params?: string): string`: Run a statement and return every row as a JSON list of objects.

```blasto
query("SELECT name FROM drinks", "[]")
```

- `queryOne(sql: string, params?: string): string`: Return the first row as a JSON object. Fail if there is none.

```blasto
queryOne("SELECT name FROM drinks WHERE id = ?", "[1]")
```

- `execute(sql: string, params?: string): string`: Run a change and return how many rows changed, as text.

```blasto
execute("UPDATE drinks SET price = ?", "[3]")
```

- `transaction(statements: string): string`: Run a list of statements together. Return how many rows each one changed.

```blasto
transaction("[\"UPDATE drinks SET stock = stock - 1\",\"INSERT INTO sales (name) VALUES ('Tea')\"]")
```

#### `blasto:postgres`

Read and change rows in PostgreSQL, or through a REST gateway.

Runs on: native, workers.

```blasto
query("SELECT name FROM drinks")
```

- `urlEnv`: The variable with the PostgreSQL address. Native programs only.
- `restEnv`: The variable with the REST gateway address.

- `query(sql: string, params?: string): string`: Run a statement and return every row as a JSON list of objects.

```blasto
query("SELECT name FROM drinks")
```

- `queryOne(sql: string, params?: string): string`: Return the first row as a JSON object. Fail if there is none.

```blasto
queryOne("SELECT name FROM drinks WHERE id = $1", "[1]")
```

- `execute(sql: string, params?: string): string`: Run a change and return how many rows changed, as text.

```blasto
execute("UPDATE drinks SET price = $1", "[3]")
```

#### `blasto:mysql`

Read and change rows in MySQL, or through a REST gateway.

Runs on: native, workers.

```blasto
query("SELECT name FROM drinks")
```

- `urlEnv`: The variable with the MySQL address. Native programs only.
- `restEnv`: The variable with the REST gateway address.

- `query(sql: string, params?: string): string`: Run a statement and return every row as a JSON list of objects.

```blasto
query("SELECT name FROM drinks")
```

- `queryOne(sql: string, params?: string): string`: Return the first row as a JSON object. Fail if there is none.

```blasto
queryOne("SELECT name FROM drinks WHERE id = ?", "[1]")
```

- `execute(sql: string, params?: string): string`: Run a change and return how many rows changed, as text.

```blasto
execute("UPDATE drinks SET price = ?", "[3]")
```

#### `blasto:mongodb`

Read and change documents in MongoDB.

Runs on: native, workers.

```blasto
find("drinks")
```

- `uriEnv`: The variable with the MongoDB address.
- `databaseEnv`: The variable with the database name.
- `database`: The database name itself. Use it instead of databaseEnv.
- `restEnv`: The variable with the REST gateway address. Workers use this.

- `find(collection: string, filter?: string): string`: Return every matching document as a JSON list.

```blasto
find("drinks")
```

- `findOne(collection: string, filter?: string): string`: Return the first matching document as JSON. Fail if there is none.

```blasto
findOne("drinks", "{\"name\":\"Tea\"}")
```

- `insertOne(collection: string, document: string): string`: Insert one document and return its ID.

```blasto
insertOne("drinks", "{\"name\":\"Tea\"}")
```

- `updateOne(collection: string, filter: string, update: string): string`: Update the first match and return how many documents changed.

```blasto
updateOne("drinks", "{\"name\":\"Tea\"}", "{\"$set\":{\"price\":3}}")
```

- `deleteOne(collection: string, filter: string): string`: Delete the first match and return how many documents were removed.

```blasto
deleteOne("drinks", "{\"name\":\"Tea\"}")
```

#### `blasto:redis`

Save small pieces of text under a name, or use Workers KV.

Runs on: native, workers.

```blasto
get("drink")
```

- `urlEnv`: The variable with the Redis address. Native programs only.
- `binding`: The KV binding name. Workers only.
- `ttlSeconds`: How many seconds to keep a value. For set only.

- `get(key: string): string`: Read the text saved under a key. Fail if there is none.

```blasto
get("drink")
```

- `set(key: string, value: string): string`: Save text under a key. Replace any older value.

```blasto
set("drink", "Mint tea")
```

- `del(key: string): string`: Remove a key and return how many keys were removed.

```blasto
del("drink")
```

- `exists(key: string): string`: Return 1 if the key has a value and 0 if not.

```blasto
exists("drink")
```

- `incr(key: string): string`: Add one to a stored number and return the new value. Native programs and servers only.

```blasto
incr("visits")
```

#### `blasto:memcached`

Keep text for a short time so a program can reuse it.

Runs on: native.

```blasto
get("drink")
```

- `urlEnv`: The variable with the Memcached address.
- `ttlSeconds`: How many seconds to keep a value. For set only.

- `get(key: string): string`: Read the text saved under a key. Fail if there is none.

```blasto
get("drink")
```

- `set(key: string, value: string): string`: Save text under a key. Replace any older value.

```blasto
set("drink", "Mint tea")
```

- `del(key: string): string`: Remove a key and return how many keys were removed.

```blasto
del("drink")
```

- `incr(key: string): string`: Add one to a stored number and return the new value.

```blasto
incr("visits")
```

#### `blasto:kafka`

Send and read messages on a Kafka topic.

Runs on: native, workers.

```blasto
produce("orders", "Tea")
```

- `urlEnv`: The variable with the Kafka address. Native programs only.
- `restEnv`: The variable with the REST gateway address.

- `produce(topic: string, message: string): string`: Send a message to a topic and return OK.

```blasto
produce("orders", "Tea")
```

- `consume(topic: string): string`: Read waiting messages from a topic as a JSON list.

```blasto
consume("orders")
```

#### `blasto:rabbitmq`

Publish and read messages on a RabbitMQ queue.

Runs on: native, workers.

```blasto
publish("orders", "Tea")
```

- `urlEnv`: The variable with the RabbitMQ address. Native programs only.
- `restEnv`: The variable with the REST gateway address.

- `publish(queue: string, message: string): string`: Send a message to a queue and return OK.

```blasto
publish("orders", "Tea")
```

- `get(queue: string): string`: Read one waiting message from a queue.

```blasto
get("orders")
```

#### `blasto:sqs`

Send, receive and delete messages on Amazon SQS.

Runs on: native, workers.

```blasto
send("https://sqs.example/queue", "Tea")
```

- `urlEnv`: The variable with the AWS region. Native programs only.
- `restEnv`: The variable with a local SQS address for tests.

- `send(queueUrl: string, message: string): string`: Send a message to SQS and return the reply.

```blasto
send("https://sqs.example/queue", "Tea")
```

- `receive(queueUrl: string): string`: Read waiting messages from a queue.

```blasto
receive("https://sqs.example/queue")
```

- `delete(queueUrl: string, receipt: string): string`: Delete a received message with its receipt handle.

```blasto
delete("https://sqs.example/queue", "receipt")
```

#### `blasto:aws`

Save files in S3, send messages with SQS and read secrets on AWS.

Runs on: native.

```blasto
s3Get("cafe", "menu.txt")
```

- `regionEnv`: The variable with the AWS region.

- `s3Get(bucket: string, key: string): string`: Read a text file from S3. Fail if there is none.

```blasto
s3Get("cafe", "menu.txt")
```

- `s3Put(bucket: string, key: string, body: string): string`: Save text in S3. Replace an older file with the same key.

```blasto
s3Put("cafe", "menu.txt", "Tea")
```

- `s3Delete(bucket: string, key: string): string`: Delete an S3 object. Succeed even if it was already gone.

```blasto
s3Delete("cafe", "menu.txt")
```

- `sqsSend(queueUrl: string, message: string): string`: Send a message to SQS and return the message ID.

```blasto
sqsSend("https://sqs.example/queue", "Tea")
```

- `getSecret(secretId: string): string`: Read the current value of an AWS secret.

```blasto
getSecret("cafe/menu-token")
```

#### `blasto:gcp`

Save files, send messages and read secrets on Google Cloud.

Runs on: native.

```blasto
storageGet("cafe", "menu.txt")
```

- `projectEnv`: The variable with the Google Cloud project ID.

- `storageGet(bucket: string, object: string): string`: Read a text object from Cloud Storage. Fail if there is none.

```blasto
storageGet("cafe", "menu.txt")
```

- `storagePut(bucket: string, object: string, body: string): string`: Save text in Cloud Storage. Replace an older object with the same name.

```blasto
storagePut("cafe", "menu.txt", "Tea")
```

- `storageDelete(bucket: string, object: string): string`: Delete a Cloud Storage object. Fail if there is none.

```blasto
storageDelete("cafe", "menu.txt")
```

- `pubsubPublish(topic: string, message: string): string`: Publish a message and return its ID.

```blasto
pubsubPublish("orders", "Tea")
```

- `getSecret(name: string): string`: Read the latest value of a Google Cloud secret.

```blasto
getSecret("menu-token")
```

#### `blasto:azure`

Save files, send messages and read secrets on Azure.

Runs on: native.

```blasto
blobGet("cafe", "menu.txt")
```

- `accountEnv`: The variable with the storage account name.
- `vaultUrlEnv`: The variable with the Key Vault address.

- `blobGet(container: string, blob: string): string`: Read a text blob. Fail if there is none.

```blasto
blobGet("cafe", "menu.txt")
```

- `blobPut(container: string, blob: string, body: string): string`: Save a text blob. Replace an older file with the same name.

```blasto
blobPut("cafe", "menu.txt", "Tea")
```

- `blobDelete(container: string, blob: string): string`: Delete a blob. Fail if there is none.

```blasto
blobDelete("cafe", "menu.txt")
```

- `queueSend(queue: string, message: string): string`: Send a queue message and return its ID.

```blasto
queueSend("orders", "Tea")
```

- `getSecret(secretName: string): string`: Read the current value of a Key Vault secret.

```blasto
getSecret("menu-token")
```

#### `blasto:digitalocean`

Save files in Spaces and call the DigitalOcean API.

Runs on: native.

```blasto
spacesGet("cafe", "menu.txt")
```

- `tokenEnv`: The variable with the DigitalOcean API token.
- `regionEnv`: The variable with the Spaces region.

- `spacesGet(bucket: string, key: string): string`: Read a text file from Spaces. Fail if there is none.

```blasto
spacesGet("cafe", "menu.txt")
```

- `spacesPut(bucket: string, key: string, body: string): string`: Save text in Spaces. Replace an older file with the same key.

```blasto
spacesPut("cafe", "menu.txt", "Tea")
```

- `spacesDelete(bucket: string, key: string): string`: Delete a Spaces object. Succeed even if it was already gone.

```blasto
spacesDelete("cafe", "menu.txt")
```

- `apiGet(path: string): string`: Call the DigitalOcean API with GET and return the reply as text.

```blasto
apiGet("/v2/account")
```

- `apiPost(path: string, bodyJson: string): string`: Call the DigitalOcean API with POST. Return OK if the reply is empty.

```blasto
apiPost("/v2/tags", "{\"name\":\"cafe\"}")
```

- `apiDelete(path: string): string`: Call the DigitalOcean API with DELETE. Return OK if the reply is empty.

```blasto
apiDelete("/v2/tags/cafe")
```

#### `blasto:cloudflare`

Save files in R2, save text in Workers KV and call the Cloudflare API.

Runs on: native, workers.

```blasto
r2Get("menu.txt")
```

- `tokenEnv`: The variable with the Cloudflare API token.
- `accountIdEnv`: The variable with the Cloudflare account ID.
- `bucketEnv`: The variable with the R2 bucket name.
- `namespaceEnv`: The variable with the KV namespace ID.
- `binding`: The R2 or KV binding name. Workers only.

- `r2Get(key: string): string`: Read a text file from R2. Fail if there is none.

```blasto
r2Get("menu.txt")
```

- `r2Put(key: string, body: string): string`: Save text in R2. Replace an older file with the same key.

```blasto
r2Put("menu.txt", "Tea")
```

- `r2Delete(key: string): string`: Delete an R2 object. Succeed even if it was already gone.

```blasto
r2Delete("menu.txt")
```

- `kvGet(key: string): string`: Read text from Workers KV. Fail if there is none.

```blasto
kvGet("drink")
```

- `kvPut(key: string, value: string): string`: Save text in Workers KV. Replace any older value.

```blasto
kvPut("drink", "Mint tea")
```

- `kvDelete(key: string): string`: Delete a KV key. Succeed even if nothing was saved.

```blasto
kvDelete("drink")
```

- `apiGet(path: string): string`: Call the Cloudflare API with GET and return the reply as text.

```blasto
apiGet("/client/v4/user")
```

- `apiPost(path: string, bodyJson: string): string`: Call the Cloudflare API with POST. Return OK if the reply is empty.

```blasto
apiPost("/client/v4/accounts", "{}")
```

#### `blasto:bunny`

Save text files in Bunny Storage and clear the delivery cache.

Runs on: native, workers.

```blasto
getFile("menu.txt")
```

- `accessKeyEnv`: The variable with the Bunny Storage password.
- `apiKeyEnv`: The variable with the bunny.net API key.
- `zoneEnv`: The variable with the storage zone name.
- `regionEnv`: The variable with the storage region.

- `getFile(path: string): string`: Read a text file from Bunny Storage. Fail if there is none.

```blasto
getFile("menu.txt")
```

- `putFile(path: string, body: string): string`: Save a text file. Replace an older file and create missing folders.

```blasto
putFile("menu.txt", "Tea")
```

- `deleteFile(path: string): string`: Delete a file. If the path is a folder, delete everything in it.

```blasto
deleteFile("menu.txt")
```

- `listFiles(folderPath: string): string`: List a folder as JSON with the name and type of each entry.

```blasto
listFiles("/")
```

- `purgeCache(url: string): string`: Drop saved copies of one web address from the CDN.

```blasto
purgeCache("https://example.com/menu.txt")
```

#### `blasto:dropbox`

Save, read and list text files in Dropbox.

Runs on: native, workers.

```blasto
download("/menu.txt")
```

- `tokenEnv`: The variable with the Dropbox access token.

- `download(path: string): string`: Read a text file from Dropbox. Fail if there is none.

```blasto
download("/menu.txt")
```

- `upload(path: string, body: string): string`: Save a text file. Replace an older file and create missing folders.

```blasto
upload("/menu.txt", "Tea")
```

- `deleteFile(path: string): string`: Delete a file. If the path is a folder, delete everything in it.

```blasto
deleteFile("/menu.txt")
```

- `listFolder(path: string): string`: List a folder as JSON with the name, path and type of each entry.

```blasto
listFolder("/")
```

#### `blasto:gdrive`

Save, read and find text files in Google Drive.

Runs on: native, workers.

```blasto
download("file-id")
```

- `tokenEnv`: The variable with the Google Drive access token.

- `download(fileId: string): string`: Read a text file from Google Drive by ID.

```blasto
download("file-id")
```

- `upload(name: string, body: string): string`: Create a text file in the top folder and return its ID.

```blasto
upload("menu.txt", "Tea")
```

- `deleteFile(fileId: string): string`: Delete a file permanently. A folder ID deletes the files in it too.

```blasto
deleteFile("file-id")
```

- `listFiles(query: string): string`: Find files and return JSON with the id, name and mimeType of each.

```blasto
listFiles("name = 'menu.txt'")
```

#### `blasto:gmail`

Read the café inbox, save a draft and send a reply from Gmail.

Runs on: native, workers.

```blasto
listMessages("tea")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listMessages(query: string): string`: List messages that match a search.

```blasto
listMessages("tea")
```

- `listThreads(query: string): string`: List threads that match a search.

```blasto
listThreads("tea")
```

- `getMessage(id: string): string`: Read one message, including its text.

```blasto
getMessage("msg-1")
```

- `getAttachment(id: string, attachmentId: string): string`: Read one attachment as JSON with its bytes.

```blasto
getAttachment("msg-1", "att-1")
```

- `listDrafts(): string`: List saved drafts.

```blasto
listDrafts()
```

- `createDraft(json: string): string`: Save a draft from JSON with to, subject and body.

```blasto
createDraft("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `updateDraft(id: string, json: string): string`: Replace a saved draft.

```blasto
updateDraft("draft-1", "{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `deleteDraft(id: string): string`: Delete a saved draft.

```blasto
deleteDraft("draft-1")
```

- `send(json: string): string`: Send a message. JSON can include a reply, a forward or attachments.

```blasto
send("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `sendDraft(id: string): string`: Send a saved draft.

```blasto
sendDraft("draft-1")
```

- `listLabels(): string`: List labels or folders.

```blasto
listLabels()
```

- `createLabel(name: string): string`: Create a label or folder.

```blasto
createLabel("Orders")
```

- `deleteLabel(id: string): string`: Delete a label or folder.

```blasto
deleteLabel("label-1")
```

- `addLabel(id: string, labelId: string): string`: Add a label or folder to a message.

```blasto
addLabel("msg-1", "label-1")
```

- `removeLabel(id: string, labelId: string): string`: Remove a label or folder from a message.

```blasto
removeLabel("msg-1", "label-1")
```

- `markRead(id: string): string`: Mark a message as read.

```blasto
markRead("msg-1")
```

- `markUnread(id: string): string`: Mark a message as unread.

```blasto
markUnread("msg-1")
```

- `archive(id: string): string`: Archive a message.

```blasto
archive("msg-1")
```

- `trash(id: string): string`: Move a message to trash.

```blasto
trash("msg-1")
```

- `deleteMessage(id: string): string`: Delete a message.

```blasto
deleteMessage("msg-1")
```

#### `blasto:gdocs`

Create a menu document and read its text back.

Runs on: native, workers.

```blasto
getDocument("doc-1")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `getDocument(id: string): string`: Read a document by ID.

```blasto
getDocument("doc-1")
```

- `createDocument(json: string): string`: Create a document from JSON.

```blasto
createDocument("{\"title\":\"Menu\"}")
```

- `updateDocument(id: string, json: string): string`: Update a document from JSON.

```blasto
updateDocument("doc-1", "{\"title\":\"Menu\"}")
```

#### `blasto:gsheets`

Read and write the prices on a café spreadsheet.

Runs on: native, workers.

```blasto
getSpreadsheet("sheet-1")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `getSpreadsheet(id: string): string`: Read a spreadsheet by ID.

```blasto
getSpreadsheet("sheet-1")
```

- `getValues(id: string, range: string): string`: Read cells from a named range.

```blasto
getValues("sheet-1", "A1:B2")
```

- `updateValues(id: string, range: string, json: string): string`: Write cells in a named range.

```blasto
updateValues("sheet-1", "A1:B2", "[[\"Tea\",\"3\"]]")
```

- `createSpreadsheet(json: string): string`: Create a spreadsheet from JSON.

```blasto
createSpreadsheet("{\"title\":\"Prices\"}")
```

#### `blasto:gslides`

Create a short slide deck for the daily specials.

Runs on: native, workers.

```blasto
getPresentation("deck-1")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `getPresentation(id: string): string`: Read a slide deck by ID.

```blasto
getPresentation("deck-1")
```

- `createPresentation(json: string): string`: Create a slide deck from JSON.

```blasto
createPresentation("{\"title\":\"Specials\"}")
```

- `updatePresentation(id: string, json: string): string`: Update a slide deck from JSON.

```blasto
updatePresentation("deck-1", "{\"title\":\"Specials\"}")
```

#### `blasto:gcalendar`

List today's bookings and add a new one.

Runs on: native, workers.

```blasto
listEvents("today")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listEvents(query: string): string`: List events that match a search.

```blasto
listEvents("today")
```

- `getEvent(id: string): string`: Read one event by ID.

```blasto
getEvent("event-1")
```

- `createEvent(json: string): string`: Create an event from JSON.

```blasto
createEvent("{\"title\":\"Tasting\"}")
```

- `updateEvent(id: string, json: string): string`: Update an event from JSON.

```blasto
updateEvent("event-1", "{\"title\":\"Tasting\"}")
```

- `deleteEvent(id: string): string`: Delete an event.

```blasto
deleteEvent("event-1")
```

#### `blasto:gcontacts`

Find a customer and save a new contact.

Runs on: native, workers.

```blasto
listContacts("Sam")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listContacts(query: string): string`: List contacts that match a search.

```blasto
listContacts("Sam")
```

- `getContact(id: string): string`: Read one contact by ID.

```blasto
getContact("contact-1")
```

- `createContact(json: string): string`: Create a contact from JSON.

```blasto
createContact("{\"name\":\"Sam\"}")
```

- `updateContact(id: string, json: string): string`: Update a contact from JSON.

```blasto
updateContact("contact-1", "{\"name\":\"Sam\"}")
```

- `deleteContact(id: string): string`: Delete a contact.

```blasto
deleteContact("contact-1")
```

#### `blasto:outlook`

Read the café inbox, save a draft and send a reply from Outlook.

Runs on: native, workers.

```blasto
listMessages("tea")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listMessages(query: string): string`: List messages that match a search.

```blasto
listMessages("tea")
```

- `listThreads(query: string): string`: List threads that match a search.

```blasto
listThreads("tea")
```

- `getMessage(id: string): string`: Read one message, including its text.

```blasto
getMessage("msg-1")
```

- `getAttachment(id: string, attachmentId: string): string`: Read one attachment as JSON with its bytes.

```blasto
getAttachment("msg-1", "att-1")
```

- `listDrafts(): string`: List saved drafts.

```blasto
listDrafts()
```

- `createDraft(json: string): string`: Save a draft from JSON with to, subject and body.

```blasto
createDraft("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `updateDraft(id: string, json: string): string`: Replace a saved draft.

```blasto
updateDraft("draft-1", "{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `deleteDraft(id: string): string`: Delete a saved draft.

```blasto
deleteDraft("draft-1")
```

- `send(json: string): string`: Send a message. JSON can include a reply, a forward or attachments.

```blasto
send("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `sendDraft(id: string): string`: Send a saved draft.

```blasto
sendDraft("draft-1")
```

- `listLabels(): string`: List labels or folders.

```blasto
listLabels()
```

- `createLabel(name: string): string`: Create a label or folder.

```blasto
createLabel("Orders")
```

- `deleteLabel(id: string): string`: Delete a label or folder.

```blasto
deleteLabel("label-1")
```

- `addLabel(id: string, labelId: string): string`: Add a label or folder to a message.

```blasto
addLabel("msg-1", "label-1")
```

- `removeLabel(id: string, labelId: string): string`: Remove a label or folder from a message.

```blasto
removeLabel("msg-1", "label-1")
```

- `markRead(id: string): string`: Mark a message as read.

```blasto
markRead("msg-1")
```

- `markUnread(id: string): string`: Mark a message as unread.

```blasto
markUnread("msg-1")
```

- `archive(id: string): string`: Archive a message.

```blasto
archive("msg-1")
```

- `trash(id: string): string`: Move a message to trash.

```blasto
trash("msg-1")
```

- `deleteMessage(id: string): string`: Delete a message.

```blasto
deleteMessage("msg-1")
```

#### `blasto:onedrive`

Save a menu file in OneDrive and read it back.

Runs on: native, workers.

```blasto
listFiles("/")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listFiles(query: string): string`: List files in a folder.

```blasto
listFiles("/")
```

- `download(id: string): string`: Read a file as text or JSON.

```blasto
download("menu.txt")
```

- `upload(name: string, body: string): string`: Save a file. Replace an older file with the same name.

```blasto
upload("menu.txt", "Tea")
```

- `deleteFile(id: string): string`: Delete a file.

```blasto
deleteFile("menu.txt")
```

#### `blasto:teams`

List teams and send a short message to a channel.

Runs on: native, workers.

```blasto
listTeams()
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listTeams(): string`: List teams the account can see.

```blasto
listTeams()
```

- `listChannels(teamId: string): string`: List channels in a team.

```blasto
listChannels("team-1")
```

- `listMessages(teamId: string, channelId: string): string`: List messages in a channel.

```blasto
listMessages("team-1", "channel-1")
```

- `sendMessage(teamId: string, channelId: string, json: string): string`: Send a message to a channel.

```blasto
sendMessage("team-1", "channel-1", "{\"text\":\"Tea\"}")
```

#### `blasto:mscalendar`

List Outlook calendar events and add a booking.

Runs on: native, workers.

```blasto
listEvents("today")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listEvents(query: string): string`: List events that match a search.

```blasto
listEvents("today")
```

- `getEvent(id: string): string`: Read one event by ID.

```blasto
getEvent("event-1")
```

- `createEvent(json: string): string`: Create an event from JSON.

```blasto
createEvent("{\"title\":\"Tasting\"}")
```

- `updateEvent(id: string, json: string): string`: Update an event from JSON.

```blasto
updateEvent("event-1", "{\"title\":\"Tasting\"}")
```

- `deleteEvent(id: string): string`: Delete an event.

```blasto
deleteEvent("event-1")
```

#### `blasto:imap`

Read a mailbox on an IMAP server, save a draft and move messages.

Runs on: native.

```blasto
listMessages("tea")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.
- `userEnv`: The variable with the mailbox user name.

- `listMessages(query: string): string`: List messages that match a search.

```blasto
listMessages("tea")
```

- `listThreads(query: string): string`: List threads that match a search.

```blasto
listThreads("tea")
```

- `getMessage(id: string): string`: Read one message, including its text.

```blasto
getMessage("msg-1")
```

- `getAttachment(id: string, attachmentId: string): string`: Read one attachment as JSON with its bytes.

```blasto
getAttachment("msg-1", "att-1")
```

- `listDrafts(): string`: List saved drafts.

```blasto
listDrafts()
```

- `createDraft(json: string): string`: Save a draft from JSON with to, subject and body.

```blasto
createDraft("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `updateDraft(id: string, json: string): string`: Replace a saved draft.

```blasto
updateDraft("draft-1", "{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `deleteDraft(id: string): string`: Delete a saved draft.

```blasto
deleteDraft("draft-1")
```

- `send(json: string): string`: Send a message. JSON can include a reply, a forward or attachments.

```blasto
send("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `sendDraft(id: string): string`: Send a saved draft.

```blasto
sendDraft("draft-1")
```

- `listLabels(): string`: List labels or folders.

```blasto
listLabels()
```

- `createLabel(name: string): string`: Create a label or folder.

```blasto
createLabel("Orders")
```

- `deleteLabel(id: string): string`: Delete a label or folder.

```blasto
deleteLabel("label-1")
```

- `addLabel(id: string, labelId: string): string`: Add a label or folder to a message.

```blasto
addLabel("msg-1", "label-1")
```

- `removeLabel(id: string, labelId: string): string`: Remove a label or folder from a message.

```blasto
removeLabel("msg-1", "label-1")
```

- `markRead(id: string): string`: Mark a message as read.

```blasto
markRead("msg-1")
```

- `markUnread(id: string): string`: Mark a message as unread.

```blasto
markUnread("msg-1")
```

- `archive(id: string): string`: Archive a message.

```blasto
archive("msg-1")
```

- `trash(id: string): string`: Move a message to trash.

```blasto
trash("msg-1")
```

- `deleteMessage(id: string): string`: Delete a message.

```blasto
deleteMessage("msg-1")
```

#### `blasto:smtp`

Send a message, a reply or a forward through an SMTP server.

Runs on: native.

```blasto
send("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.
- `userEnv`: The variable with the mailbox user name.

- `send(json: string): string`: Send a message. JSON needs to, subject and body.

```blasto
send("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `reply(json: string): string`: Send a reply. JSON also needs inReplyTo.

```blasto
reply("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\",\"inReplyTo\":\"msg-1\"}")
```

- `forward(json: string): string`: Forward a message. JSON needs to, subject and body.

```blasto
forward("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

#### `blasto:fastmail`

Read the café inbox, save a draft and send a reply from Fastmail.

Runs on: native, workers.

```blasto
listMessages("tea")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listMessages(query: string): string`: List messages that match a search.

```blasto
listMessages("tea")
```

- `listThreads(query: string): string`: List threads that match a search.

```blasto
listThreads("tea")
```

- `getMessage(id: string): string`: Read one message, including its text.

```blasto
getMessage("msg-1")
```

- `getAttachment(id: string, attachmentId: string): string`: Read one attachment as JSON with its bytes.

```blasto
getAttachment("msg-1", "att-1")
```

- `listDrafts(): string`: List saved drafts.

```blasto
listDrafts()
```

- `createDraft(json: string): string`: Save a draft from JSON with to, subject and body.

```blasto
createDraft("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `updateDraft(id: string, json: string): string`: Replace a saved draft.

```blasto
updateDraft("draft-1", "{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `deleteDraft(id: string): string`: Delete a saved draft.

```blasto
deleteDraft("draft-1")
```

- `send(json: string): string`: Send a message. JSON can include a reply, a forward or attachments.

```blasto
send("{\"to\":\"a@b.c\",\"subject\":\"Hi\",\"body\":\"Tea\"}")
```

- `sendDraft(id: string): string`: Send a saved draft.

```blasto
sendDraft("draft-1")
```

- `listLabels(): string`: List labels or folders.

```blasto
listLabels()
```

- `createLabel(name: string): string`: Create a label or folder.

```blasto
createLabel("Orders")
```

- `deleteLabel(id: string): string`: Delete a label or folder.

```blasto
deleteLabel("label-1")
```

- `addLabel(id: string, labelId: string): string`: Add a label or folder to a message.

```blasto
addLabel("msg-1", "label-1")
```

- `removeLabel(id: string, labelId: string): string`: Remove a label or folder from a message.

```blasto
removeLabel("msg-1", "label-1")
```

- `markRead(id: string): string`: Mark a message as read.

```blasto
markRead("msg-1")
```

- `markUnread(id: string): string`: Mark a message as unread.

```blasto
markUnread("msg-1")
```

- `archive(id: string): string`: Archive a message.

```blasto
archive("msg-1")
```

- `trash(id: string): string`: Move a message to trash.

```blasto
trash("msg-1")
```

- `deleteMessage(id: string): string`: Delete a message.

```blasto
deleteMessage("msg-1")
```

#### `blasto:shopify`

List products and read an order from a Shopify shop.

Runs on: native, workers.

```blasto
listProducts("tea")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listProducts(query: string): string`: List products that match a search.

```blasto
listProducts("tea")
```

- `getProduct(id: string): string`: Read one product by ID.

```blasto
getProduct("prod-1")
```

- `createProduct(json: string): string`: Create a product from JSON.

```blasto
createProduct("{\"title\":\"Tea\"}")
```

- `updateProduct(id: string, json: string): string`: Update a product from JSON.

```blasto
updateProduct("prod-1", "{\"title\":\"Tea\"}")
```

- `deleteProduct(id: string): string`: Delete a product.

```blasto
deleteProduct("prod-1")
```

- `listOrders(query: string): string`: List orders that match a search.

```blasto
listOrders("open")
```

- `getOrder(id: string): string`: Read one order by ID.

```blasto
getOrder("order-1")
```

#### `blasto:woocommerce`

List products and read an order from a WooCommerce shop.

Runs on: native, workers.

```blasto
listProducts("tea")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listProducts(query: string): string`: List products that match a search.

```blasto
listProducts("tea")
```

- `getProduct(id: string): string`: Read one product by ID.

```blasto
getProduct("prod-1")
```

- `createProduct(json: string): string`: Create a product from JSON.

```blasto
createProduct("{\"title\":\"Tea\"}")
```

- `updateProduct(id: string, json: string): string`: Update a product from JSON.

```blasto
updateProduct("prod-1", "{\"title\":\"Tea\"}")
```

- `deleteProduct(id: string): string`: Delete a product.

```blasto
deleteProduct("prod-1")
```

- `listOrders(query: string): string`: List orders that match a search.

```blasto
listOrders("open")
```

- `getOrder(id: string): string`: Read one order by ID.

```blasto
getOrder("order-1")
```

#### `blasto:square`

List payments and save a customer in Square.

Runs on: native, workers.

```blasto
listPayments("today")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listPayments(query: string): string`: List payments that match a search.

```blasto
listPayments("today")
```

- `getPayment(id: string): string`: Read one payment by ID.

```blasto
getPayment("pay-1")
```

- `listCustomers(query: string): string`: List customers that match a search.

```blasto
listCustomers("Sam")
```

- `createCustomer(json: string): string`: Create a customer from JSON.

```blasto
createCustomer("{\"name\":\"Sam\"}")
```

- `listCatalog(query: string): string`: List catalog items.

```blasto
listCatalog("")
```

#### `blasto:paypal`

Create a PayPal order and capture the payment.

Runs on: native, workers.

```blasto
createOrder("{\"amount\":\"3.00\"}")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `createOrder(json: string): string`: Create an order from JSON.

```blasto
createOrder("{\"amount\":\"3.00\"}")
```

- `getOrder(id: string): string`: Read one order by ID.

```blasto
getOrder("order-1")
```

- `captureOrder(id: string): string`: Capture payment for an order.

```blasto
captureOrder("order-1")
```

- `listOrders(query: string): string`: List orders that match a search.

```blasto
listOrders("open")
```

#### `blasto:amazon`

List Amazon orders and look up a catalog item.

Runs on: native, workers.

```blasto
listOrders("open")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listOrders(query: string): string`: List orders that match a search.

```blasto
listOrders("open")
```

- `getOrder(id: string): string`: Read one order by ID.

```blasto
getOrder("order-1")
```

- `listCatalog(query: string): string`: List catalog items.

```blasto
listCatalog("")
```

- `getCatalogItem(id: string): string`: Read one catalog item by ID.

```blasto
getCatalogItem("item-1")
```

#### `blasto:x`

Search posts and publish a short update on X.

Runs on: native, workers.

```blasto
searchPosts("tea")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `searchPosts(query: string): string`: Search posts.

```blasto
searchPosts("tea")
```

- `getPost(id: string): string`: Read one post by ID.

```blasto
getPost("post-1")
```

- `createPost(json: string): string`: Publish a post from JSON.

```blasto
createPost("{\"text\":\"Tea today\"}")
```

- `deletePost(id: string): string`: Delete a post.

```blasto
deletePost("post-1")
```

- `getUser(id: string): string`: Read the signed-in user or a named user.

```blasto
getUser("me")
```

#### `blasto:meta`

List posts and publish an update on a Meta page.

Runs on: native, workers.

```blasto
listPosts("page-1")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listPosts(id: string): string`: List posts on a page.

```blasto
listPosts("page-1")
```

- `getPost(id: string): string`: Read one post by ID.

```blasto
getPost("post-1")
```

- `createPost(id: string, json: string): string`: Publish a post from JSON.

```blasto
createPost("page-1", "{\"text\":\"Tea today\"}")
```

- `deletePost(id: string): string`: Delete a post.

```blasto
deletePost("post-1")
```

#### `blasto:linkedin`

Read a LinkedIn profile and publish a post.

Runs on: native, workers.

```blasto
getProfile()
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `getProfile(): string`: Read the signed-in profile.

```blasto
getProfile()
```

- `createPost(json: string): string`: Publish a post from JSON.

```blasto
createPost("{\"text\":\"Tea today\"}")
```

- `getPost(id: string): string`: Read one post by ID.

```blasto
getPost("post-1")
```

- `deletePost(id: string): string`: Delete a post.

```blasto
deletePost("post-1")
```

#### `blasto:youtube`

Search videos and list playlists on YouTube.

Runs on: native, workers.

```blasto
search("tea")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `search(query: string): string`: Search videos.

```blasto
search("tea")
```

- `getVideo(id: string): string`: Read one video by ID.

```blasto
getVideo("video-1")
```

- `listPlaylists(query: string): string`: List playlists.

```blasto
listPlaylists("tea")
```

#### `blasto:tiktok`

List videos on a TikTok account.

Runs on: native, workers.

```blasto
listVideos("tea")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listVideos(query: string): string`: List videos.

```blasto
listVideos("tea")
```

- `getVideo(id: string): string`: Read one video by ID.

```blasto
getVideo("video-1")
```

#### `blasto:reddit`

List posts and submit a post on Reddit.

Runs on: native, workers.

```blasto
listPosts("tea")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listPosts(query: string): string`: List posts that match a search.

```blasto
listPosts("tea")
```

- `getPost(id: string): string`: Read one post by ID.

```blasto
getPost("post-1")
```

- `submitPost(json: string): string`: Submit a post from JSON.

```blasto
submitPost("{\"title\":\"Tea\"}")
```

- `comment(json: string): string`: Add a comment from JSON.

```blasto
comment("{\"text\":\"Thanks\"}")
```

#### `blasto:airtable`

List and update rows in a café base.

Runs on: native, workers.

```blasto
listRecords("base-1", "Menu")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listRecords(base: string, table: string): string`: List records in a table.

```blasto
listRecords("base-1", "Menu")
```

- `getRecord(base: string, table: string, id: string): string`: Read one record by ID.

```blasto
getRecord("base-1", "Menu", "rec-1")
```

- `createRecord(base: string, table: string, json: string): string`: Create a record from JSON.

```blasto
createRecord("base-1", "Menu", "{\"name\":\"Tea\"}")
```

- `updateRecord(base: string, table: string, id: string, json: string): string`: Update a record from JSON.

```blasto
updateRecord("base-1", "Menu", "rec-1", "{\"name\":\"Tea\"}")
```

- `deleteRecord(base: string, table: string, id: string): string`: Delete a record.

```blasto
deleteRecord("base-1", "Menu", "rec-1")
```

#### `blasto:asana`

List and update tasks in an Asana project.

Runs on: native, workers.

```blasto
listTasks("today")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listTasks(query: string): string`: List tasks that match a search.

```blasto
listTasks("today")
```

- `getTask(id: string): string`: Read one task by ID.

```blasto
getTask("task-1")
```

- `createTask(json: string): string`: Create a task from JSON.

```blasto
createTask("{\"name\":\"Order tea\"}")
```

- `updateTask(id: string, json: string): string`: Update a task from JSON.

```blasto
updateTask("task-1", "{\"name\":\"Order tea\"}")
```

- `deleteTask(id: string): string`: Delete a task.

```blasto
deleteTask("task-1")
```

#### `blasto:jira`

Search and update issues in Jira.

Runs on: native, workers.

```blasto
searchIssues("tea")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `searchIssues(query: string): string`: Search issues.

```blasto
searchIssues("tea")
```

- `getIssue(id: string): string`: Read one issue by ID.

```blasto
getIssue("CAFE-1")
```

- `createIssue(json: string): string`: Create an issue from JSON.

```blasto
createIssue("{\"summary\":\"Order tea\"}")
```

- `updateIssue(id: string, json: string): string`: Update an issue from JSON.

```blasto
updateIssue("CAFE-1", "{\"summary\":\"Order tea\"}")
```

- `commentIssue(id: string, json: string): string`: Add a comment to an issue.

```blasto
commentIssue("CAFE-1", "{\"body\":\"Done\"}")
```

- `deleteIssue(id: string): string`: Delete an issue.

```blasto
deleteIssue("CAFE-1")
```

#### `blasto:clickup`

List and update tasks in ClickUp.

Runs on: native, workers.

```blasto
listTasks("list-1")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listTasks(id: string): string`: List tasks in a list.

```blasto
listTasks("list-1")
```

- `getTask(id: string): string`: Read one task by ID.

```blasto
getTask("task-1")
```

- `createTask(id: string, json: string): string`: Create a task from JSON.

```blasto
createTask("list-1", "{\"name\":\"Order tea\"}")
```

- `updateTask(id: string, json: string): string`: Update a task from JSON.

```blasto
updateTask("task-1", "{\"name\":\"Order tea\"}")
```

- `deleteTask(id: string): string`: Delete a task.

```blasto
deleteTask("task-1")
```

#### `blasto:trello`

List boards and update cards in Trello.

Runs on: native, workers.

```blasto
listBoards()
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listBoards(): string`: List boards.

```blasto
listBoards()
```

- `listCards(id: string): string`: List cards on a board.

```blasto
listCards("board-1")
```

- `getCard(id: string): string`: Read one card by ID.

```blasto
getCard("card-1")
```

- `createCard(json: string): string`: Create a card from JSON.

```blasto
createCard("{\"name\":\"Order tea\"}")
```

- `updateCard(id: string, json: string): string`: Update a card from JSON.

```blasto
updateCard("card-1", "{\"name\":\"Order tea\"}")
```

- `deleteCard(id: string): string`: Delete a card.

```blasto
deleteCard("card-1")
```

#### `blasto:calendly`

List Calendly events and cancel a booking.

Runs on: native, workers.

```blasto
getUser()
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `getUser(): string`: Read the signed-in user.

```blasto
getUser()
```

- `listEvents(query: string): string`: List events that match a search.

```blasto
listEvents("today")
```

- `getEvent(id: string): string`: Read one event by ID.

```blasto
getEvent("event-1")
```

- `listInvitees(id: string): string`: List invitees for an event.

```blasto
listInvitees("event-1")
```

- `cancelEvent(id: string, json: string): string`: Cancel an event.

```blasto
cancelEvent("event-1", "{\"reason\":\"Closed\"}")
```

#### `blasto:docusign`

List envelopes and send a document for signature.

Runs on: native, workers.

```blasto
listEnvelopes("sent")
```

- `tokenEnv`: The variable with the access token or password.
- `urlEnv`: The variable with the base address.

- `listEnvelopes(query: string): string`: List envelopes that match a search.

```blasto
listEnvelopes("sent")
```

- `getEnvelope(id: string): string`: Read one envelope by ID.

```blasto
getEnvelope("env-1")
```

- `createEnvelope(json: string): string`: Create an envelope from JSON.

```blasto
createEnvelope("{\"subject\":\"Menu\"}")
```

- `updateEnvelope(id: string, json: string): string`: Update an envelope from JSON.

```blasto
updateEnvelope("env-1", "{\"status\":\"sent\"}")
```

#### `blasto:supabase`

Read and change tables through the Supabase REST API.

Runs on: native, workers.

```blasto
select("menu", "select=name")
```

- `endpointEnv`: The variable with the Supabase project address.
- `tokenEnv`: The variable with the Supabase API key.
- `extraEnv`: The variable with the database schema name.

- `select(table: string, query: string): string`: Read rows from a table with a PostgREST query.

```blasto
select("menu", "select=name")
```

- `insert(table: string, row: string): string`: Insert one JSON row into a table.

```blasto
insert("menu", "{\"name\":\"Tea\"}")
```

- `update(table: string, query: string, row: string): string`: Change matching rows with a JSON object.

```blasto
update("menu", "name=eq.Tea", "{\"price\":3}")
```

- `remove(table: string, query: string): string`: Delete matching rows from a table.

```blasto
remove("menu", "name=eq.Tea")
```

#### `blasto:firebase`

Read and change documents through the Firebase REST API.

Runs on: native, workers.

```blasto
get("menus/today")
```

- `endpointEnv`: The variable with the Firebase database address.
- `tokenEnv`: The variable with the Firebase access token.
- `extraEnv`: The variable with the Firebase project ID.

- `get(path: string): string`: Read the JSON saved at a path.

```blasto
get("menus/today")
```

- `set(path: string, document: string): string`: Save JSON at a path. Replace any older value.

```blasto
set("menus/today", "{\"item\":\"Tea\"}")
```

- `remove(path: string): string`: Delete the value at a path.

```blasto
remove("menus/today")
```

#### `blasto:auth0`

Look up and create users through the Auth0 API.

Runs on: native, workers.

```blasto
getUser("auth0|1")
```

- `endpointEnv`: The variable with the Auth0 domain.
- `tokenEnv`: The variable with the Auth0 management token.
- `extraEnv`: The variable with the Auth0 API audience.

- `getUser(id: string): string`: Read one user by ID.

```blasto
getUser("auth0|1")
```

- `createUser(body: string): string`: Create a user from JSON.

```blasto
createUser("{\"email\":\"sam@example.com\"}")
```

- `listUsers(query: string): string`: List users with a query string.

```blasto
listUsers("q=email:sam@example.com")
```

#### `blasto:clerk`

Look up and create users through the Clerk API.

Runs on: native, workers.

```blasto
getUser("user_1")
```

- `endpointEnv`: The variable with the Clerk API address.
- `tokenEnv`: The variable with the Clerk secret key.
- `extraEnv`: The variable with the Clerk frontend API address.

- `getUser(id: string): string`: Read one user by ID.

```blasto
getUser("user_1")
```

- `listUsers(query: string): string`: List users with a query string.

```blasto
listUsers("limit=10")
```

- `createUser(body: string): string`: Create a user from JSON.

```blasto
createUser("{\"email_address\":[\"sam@example.com\"]}")
```

#### `blasto:s3`

Save, read and delete files in Amazon S3.

Runs on: native, workers.

```blasto
get("cafe", "menu.txt")
```

- `urlEnv`: The variable with the AWS region. Native programs only.
- `restEnv`: The variable with a local S3 address for tests.

- `get(bucket: string, key: string): string`: Read a text file from S3. Fail if there is none.

```blasto
get("cafe", "menu.txt")
```

- `put(bucket: string, key: string, body: string): string`: Save text in S3. Replace an older file with the same key.

```blasto
put("cafe", "menu.txt", "Tea")
```

- `delete(bucket: string, key: string): string`: Delete an S3 object. Succeed even if it was already gone.

```blasto
delete("cafe", "menu.txt")
```

#### `blasto:r2`

Save, read and delete files in Cloudflare R2.

Runs on: native, workers.

```blasto
get("menu.txt")
```

- `urlEnv`: The variable with the AWS region. Native programs only.
- `restEnv`: The variable with the R2 address.

- `get(key: string): string`: Read a text file from R2. Fail if there is none.

```blasto
get("menu.txt")
```

- `put(key: string, body: string): string`: Save text in R2. Replace an older file with the same key.

```blasto
put("menu.txt", "Tea")
```

- `delete(key: string): string`: Delete an R2 object.

```blasto
delete("menu.txt")
```

#### `blasto:datadog`

Send metrics, logs and events to Datadog.

Runs on: native, workers.

```blasto
metric("cafe.cups", "3")
```

- `endpointEnv`: The variable with the Datadog API address.
- `tokenEnv`: The variable with the Datadog API key.
- `extraEnv`: The variable with the Datadog application key.

- `metric(name: string, value: string): string`: Send one metric value.

```blasto
metric("cafe.cups", "3")
```

- `log(message: string): string`: Send one log message.

```blasto
log("menu missing")
```

- `event(title: string, text: string): string`: Send one event with a title and text.

```blasto
event("Oven", "The oven is down")
```

#### `blasto:sentry`

Send error reports to Sentry.

Runs on: native, workers.

```blasto
capture("menu missing")
```

- `endpointEnv`: The variable with the Sentry API address.
- `tokenEnv`: The variable with the Sentry auth token.
- `extraEnv`: The variable with the Sentry DSN.

- `capture(message: string): string`: Send one error message.

```blasto
capture("menu missing")
```

- `event(body: string): string`: Send one JSON event.

```blasto
event("{\"message\":\"menu missing\"}")
```

#### `blasto:pagerduty`

Open, acknowledge and resolve PagerDuty alerts.

Runs on: native, workers.

```blasto
trigger("oven down")
```

- `endpointEnv`: The variable with the PagerDuty API address.
- `tokenEnv`: The variable with the PagerDuty API token.
- `extraEnv`: The variable with the PagerDuty routing key.

- `trigger(summary: string): string`: Open an alert with a short summary.

```blasto
trigger("oven down")
```

- `resolve(dedupKey: string): string`: Resolve an alert with its dedup key.

```blasto
resolve("oven-1")
```

- `acknowledge(dedupKey: string): string`: Acknowledge an alert with its dedup key.

```blasto
acknowledge("oven-1")
```

#### `blasto:appstore`

Call the App Store from a Blasto program.

Runs on: native, workers.

```blasto
getTransaction("123")
```

- `tokenEnv`: The variable with the the App Store token or key.
- `baseUrlEnv`: The variable with another the App Store address, such as a local test server.

- `getTransaction(id: string): string`: Read transaction on the App Store and return the reply as text.

```blasto
getTransaction("123")
```

- `getTransactionHistory(id: string): string`: Read transaction history on the App Store and return the reply as text.

```blasto
getTransactionHistory("123")
```

- `getSubscriptionStatuses(id: string): string`: Read subscription statuses on the App Store and return the reply as text.

```blasto
getSubscriptionStatuses("123")
```

- `lookupOrder(id: string): string`: Look up order on the App Store and return the reply as text.

```blasto
lookupOrder("123")
```

#### `blasto:apns`

Call Apple Push Notification service from a Blasto program.

Runs on: native, workers.

```blasto
send("123", "{}")
```

- `tokenEnv`: The variable with the Apple Push Notification service token or key.
- `baseUrlEnv`: The variable with another Apple Push Notification service address, such as a local test server.
- `topicEnv`: The variable with the app bundle ID sent as the push topic.

- `send(id: string, json: string): string`: Send items on Apple Push Notification service and return the reply as text.

```blasto
send("123", "{}")
```

#### `blasto:applepay`

Call Apple Pay from a Blasto program.

Runs on: native, workers.

```blasto
startSession("{}")
```

- `tokenEnv`: The variable with the Apple Pay token or key.
- `baseUrlEnv`: The variable with another Apple Pay address, such as a local test server.

- `startSession(json: string): string`: Start session on Apple Pay and return the reply as text.

```blasto
startSession("{}")
```

#### `blasto:cloudkit`

Call CloudKit from a Blasto program.

Runs on: native, workers.

```blasto
queryRecords("123", "{}")
```

- `tokenEnv`: The variable with the CloudKit token or key.
- `baseUrlEnv`: The variable with another CloudKit address, such as a local test server.

- `queryRecords(id: string, json: string): string`: Call queryRecords on CloudKit and return the reply as text.

```blasto
queryRecords("123", "{}")
```

- `lookupRecords(id: string, json: string): string`: Look up records on CloudKit and return the reply as text.

```blasto
lookupRecords("123", "{}")
```

- `modifyRecords(id: string, json: string): string`: Change records on CloudKit and return the reply as text.

```blasto
modifyRecords("123", "{}")
```

#### `blasto:quickbooks`

Call QuickBooks from a Blasto program.

Runs on: native, workers.

```blasto
getCompany("123")
```

- `tokenEnv`: The variable with the QuickBooks token or key.
- `baseUrlEnv`: The variable with another QuickBooks address, such as a local test server.

- `getCompany(id: string): string`: Read company on QuickBooks and return the reply as text.

```blasto
getCompany("123")
```

- `getInvoice(companyId: string, id: string): string`: Read invoice on QuickBooks and return the reply as text.

```blasto
getInvoice("c1", "123")
```

- `createInvoice(id: string, json: string): string`: Create invoice on QuickBooks and return the reply as text.

```blasto
createInvoice("123", "{}")
```

- `query(id: string, query: string): string`: Run a query on QuickBooks and return the reply as text.

```blasto
query("123", "tea")
```

#### `blasto:xero`

Call Xero from a Blasto program.

Runs on: native, workers.

```blasto
getOrganisation()
```

- `tokenEnv`: The variable with the Xero token or key.
- `baseUrlEnv`: The variable with another Xero address, such as a local test server.
- `tenantEnv`: The variable with the Xero tenant ID.

- `getOrganisation(): string`: Read organisation on Xero and return the reply as text.

```blasto
getOrganisation()
```

- `getInvoices(): string`: Read invoices on Xero and return the reply as text.

```blasto
getInvoices()
```

- `createInvoice(json: string): string`: Create invoice on Xero and return the reply as text.

```blasto
createInvoice("{}")
```

- `getContacts(): string`: Read contacts on Xero and return the reply as text.

```blasto
getContacts()
```

#### `blasto:plaid`

Call Plaid from a Blasto program.

Runs on: native, workers.

```blasto
createLinkToken("{}")
```

- `tokenEnv`: The variable with the Plaid token or key.
- `baseUrlEnv`: The variable with another Plaid address, such as a local test server.
- `clientIdEnv`: The variable with the Plaid client ID.

- `createLinkToken(json: string): string`: Create link token on Plaid and return the reply as text.

```blasto
createLinkToken("{}")
```

- `exchangePublicToken(json: string): string`: Exchange public token on Plaid and return the reply as text.

```blasto
exchangePublicToken("{}")
```

- `getAccounts(json: string): string`: Read accounts on Plaid and return the reply as text.

```blasto
getAccounts("{}")
```

- `getTransactions(json: string): string`: Read transactions on Plaid and return the reply as text.

```blasto
getTransactions("{}")
```

#### `blasto:coinbase`

Call Coinbase from a Blasto program.

Runs on: native, workers.

```blasto
getAccounts()
```

- `tokenEnv`: The variable with the Coinbase token or key.
- `baseUrlEnv`: The variable with another Coinbase address, such as a local test server.

- `getAccounts(): string`: Read accounts on Coinbase and return the reply as text.

```blasto
getAccounts()
```

- `getAccount(id: string): string`: Read account on Coinbase and return the reply as text.

```blasto
getAccount("123")
```

- `sendMoney(id: string, json: string): string`: Send money on Coinbase and return the reply as text.

```blasto
sendMoney("123", "{}")
```

- `getExchangeRates(): string`: Read exchange rates on Coinbase and return the reply as text.

```blasto
getExchangeRates()
```

#### `blasto:zendesk`

Call Zendesk from a Blasto program.

Runs on: native, workers.

```blasto
getTicket("123")
```

- `tokenEnv`: The variable with the Zendesk token or key.
- `baseUrlEnv`: The variable with another Zendesk address, such as a local test server.

- `getTicket(id: string): string`: Read ticket on Zendesk and return the reply as text.

```blasto
getTicket("123")
```

- `createTicket(json: string): string`: Create ticket on Zendesk and return the reply as text.

```blasto
createTicket("{}")
```

- `listTickets(): string`: List tickets on Zendesk and return the reply as text.

```blasto
listTickets()
```

- `updateTicket(id: string, json: string): string`: Change ticket on Zendesk and return the reply as text.

```blasto
updateTicket("123", "{}")
```

#### `blasto:intercom`

Call Intercom from a Blasto program.

Runs on: native, workers.

```blasto
getContact("123")
```

- `tokenEnv`: The variable with the Intercom token or key.
- `baseUrlEnv`: The variable with another Intercom address, such as a local test server.

- `getContact(id: string): string`: Read contact on Intercom and return the reply as text.

```blasto
getContact("123")
```

- `createContact(json: string): string`: Create contact on Intercom and return the reply as text.

```blasto
createContact("{}")
```

- `listConversations(): string`: List conversations on Intercom and return the reply as text.

```blasto
listConversations()
```

- `reply(id: string, json: string): string`: Reply with items on Intercom and return the reply as text.

```blasto
reply("123", "{}")
```

#### `blasto:freshdesk`

Call Freshdesk from a Blasto program.

Runs on: native, workers.

```blasto
getTicket("123")
```

- `tokenEnv`: The variable with the Freshdesk token or key.
- `baseUrlEnv`: The variable with another Freshdesk address, such as a local test server.

- `getTicket(id: string): string`: Read ticket on Freshdesk and return the reply as text.

```blasto
getTicket("123")
```

- `createTicket(json: string): string`: Create ticket on Freshdesk and return the reply as text.

```blasto
createTicket("{}")
```

- `listTickets(): string`: List tickets on Freshdesk and return the reply as text.

```blasto
listTickets()
```

- `updateTicket(id: string, json: string): string`: Change ticket on Freshdesk and return the reply as text.

```blasto
updateTicket("123", "{}")
```

#### `blasto:shippo`

Call Shippo from a Blasto program.

Runs on: native, workers.

```blasto
createShipment("{}")
```

- `tokenEnv`: The variable with the Shippo token or key.
- `baseUrlEnv`: The variable with another Shippo address, such as a local test server.

- `createShipment(json: string): string`: Create shipment on Shippo and return the reply as text.

```blasto
createShipment("{}")
```

- `getRates(id: string): string`: Read rates on Shippo and return the reply as text.

```blasto
getRates("123")
```

- `createTransaction(json: string): string`: Create transaction on Shippo and return the reply as text.

```blasto
createTransaction("{}")
```

- `getTracking(id: string, id2: string): string`: Read tracking on Shippo and return the reply as text.

```blasto
getTracking("123", "abc")
```

#### `blasto:easypost`

Call EasyPost from a Blasto program.

Runs on: native, workers.

```blasto
createShipment("{}")
```

- `tokenEnv`: The variable with the EasyPost token or key.
- `baseUrlEnv`: The variable with another EasyPost address, such as a local test server.

- `createShipment(json: string): string`: Create shipment on EasyPost and return the reply as text.

```blasto
createShipment("{}")
```

- `buyShipment(id: string, json: string): string`: Buy shipment on EasyPost and return the reply as text.

```blasto
buyShipment("123", "{}")
```

- `getTracker(id: string): string`: Read tracker on EasyPost and return the reply as text.

```blasto
getTracker("123")
```

- `createTracker(json: string): string`: Create tracker on EasyPost and return the reply as text.

```blasto
createTracker("{}")
```

#### `blasto:ups`

Call UPS from a Blasto program.

Runs on: native, workers.

```blasto
track("123")
```

- `tokenEnv`: The variable with the UPS token or key.
- `baseUrlEnv`: The variable with another UPS address, such as a local test server.

- `track(id: string): string`: Track items on UPS and return the reply as text.

```blasto
track("123")
```

- `rate(json: string): string`: Get rates for items on UPS and return the reply as text.

```blasto
rate("{}")
```

- `ship(json: string): string`: Ship items on UPS and return the reply as text.

```blasto
ship("{}")
```

#### `blasto:fedex`

Call FedEx from a Blasto program.

Runs on: native, workers.

```blasto
track("{}")
```

- `tokenEnv`: The variable with the FedEx token or key.
- `baseUrlEnv`: The variable with another FedEx address, such as a local test server.

- `track(json: string): string`: Track items on FedEx and return the reply as text.

```blasto
track("{}")
```

- `rate(json: string): string`: Get rates for items on FedEx and return the reply as text.

```blasto
rate("{}")
```

- `ship(json: string): string`: Ship items on FedEx and return the reply as text.

```blasto
ship("{}")
```

#### `blasto:usps`

Call USPS from a Blasto program.

Runs on: native, workers.

```blasto
track("123")
```

- `tokenEnv`: The variable with the USPS token or key.
- `baseUrlEnv`: The variable with another USPS address, such as a local test server.

- `track(id: string): string`: Track items on USPS and return the reply as text.

```blasto
track("123")
```

- `rate(json: string): string`: Get rates for items on USPS and return the reply as text.

```blasto
rate("{}")
```

- `createLabel(json: string): string`: Create label on USPS and return the reply as text.

```blasto
createLabel("{}")
```

#### `blasto:mux`

Call Mux from a Blasto program.

Runs on: native, workers.

```blasto
createAsset("{}")
```

- `tokenEnv`: The variable with the Mux token or key.
- `baseUrlEnv`: The variable with another Mux address, such as a local test server.

- `createAsset(json: string): string`: Create asset on Mux and return the reply as text.

```blasto
createAsset("{}")
```

- `getAsset(id: string): string`: Read asset on Mux and return the reply as text.

```blasto
getAsset("123")
```

- `createLiveStream(json: string): string`: Create live stream on Mux and return the reply as text.

```blasto
createLiveStream("{}")
```

- `getLiveStream(id: string): string`: Read live stream on Mux and return the reply as text.

```blasto
getLiveStream("123")
```

#### `blasto:cloudinary`

Call Cloudinary from a Blasto program.

Runs on: native, workers.

```blasto
upload("123", "{}")
```

- `tokenEnv`: The variable with the Cloudinary token or key.
- `baseUrlEnv`: The variable with another Cloudinary address, such as a local test server.

- `upload(id: string, json: string): string`: Upload items on Cloudinary and return the reply as text.

```blasto
upload("123", "{}")
```

- `getResource(id: string, id2: string): string`: Read resource on Cloudinary and return the reply as text.

```blasto
getResource("123", "abc")
```

- `deleteResource(id: string, id2: string, json: string): string`: Delete resource on Cloudinary and return the reply as text.

```blasto
deleteResource("123", "abc", "{}")
```

#### `blasto:elevenlabs`

Call ElevenLabs from a Blasto program.

Runs on: native, workers.

```blasto
textToSpeech("123", "{}")
```

- `tokenEnv`: The variable with the ElevenLabs token or key.
- `baseUrlEnv`: The variable with another ElevenLabs address, such as a local test server.

- `textToSpeech(id: string, json: string): string`: Turn text into speech with ElevenLabs and return the audio as base64.

```blasto
textToSpeech("123", "{}")
```

- `listVoices(): string`: List voices on ElevenLabs and return the reply as text.

```blasto
listVoices()
```

- `getVoice(id: string): string`: Read voice on ElevenLabs and return the reply as text.

```blasto
getVoice("123")
```

#### `blasto:spotify`

Call Spotify from a Blasto program.

Runs on: native, workers.

```blasto
getTrack("123")
```

- `tokenEnv`: The variable with the Spotify token or key.
- `baseUrlEnv`: The variable with another Spotify address, such as a local test server.

- `getTrack(id: string): string`: Read track on Spotify and return the reply as text.

```blasto
getTrack("123")
```

- `search(q: string): string`: Search Spotify and return the reply as text.

```blasto
search("tea")
```

- `getPlaylist(id: string): string`: Read playlist on Spotify and return the reply as text.

```blasto
getPlaylist("123")
```

- `getMe(): string`: Read the signed-in Spotify account.

```blasto
getMe()
```

#### `blasto:figma`

Call Figma from a Blasto program.

Runs on: native, workers.

```blasto
getFile("123")
```

- `tokenEnv`: The variable with the Figma token or key.
- `baseUrlEnv`: The variable with another Figma address, such as a local test server.

- `getFile(id: string): string`: Read file on Figma and return the reply as text.

```blasto
getFile("123")
```

- `getFileNodes(id: string, ids: string): string`: Read file nodes on Figma and return the reply as text.

```blasto
getFileNodes("123", "1,2")
```

- `getComments(id: string): string`: Read comments on Figma and return the reply as text.

```blasto
getComments("123")
```

- `postComment(id: string, json: string): string`: Post comment on Figma and return the reply as text.

```blasto
postComment("123", "{}")
```

#### `blasto:gmaps`

Call Google Maps from a Blasto program.

Runs on: native, workers.

```blasto
geocode("1 Main St")
```

- `tokenEnv`: The variable with the Google Maps token or key.
- `baseUrlEnv`: The variable with another Google Maps address, such as a local test server.

- `geocode(address: string): string`: Look up items on Google Maps and return the reply as text.

```blasto
geocode("1 Main St")
```

- `reverseGeocode(latlng: string): string`: Look up the address of a map point with Google Maps and return the reply as text.

```blasto
reverseGeocode("43.1,-77.4")
```

- `directions(origin: string, destination: string): string`: Call directions on Google Maps and return the reply as text.

```blasto
directions("Rochester", "Buffalo")
```

- `distanceMatrix(origins: string, destinations: string): string`: Call distanceMatrix on Google Maps and return the reply as text.

```blasto
distanceMatrix("Rochester", "Buffalo")
```

#### `blasto:mapbox`

Call Mapbox from a Blasto program.

Runs on: native, workers.

```blasto
geocode("123")
```

- `tokenEnv`: The variable with the Mapbox token or key.
- `baseUrlEnv`: The variable with another Mapbox address, such as a local test server.

- `geocode(id: string): string`: Look up items on Mapbox and return the reply as text.

```blasto
geocode("123")
```

- `reverseGeocode(id: string): string`: Look up the address of a map point with Mapbox and return the reply as text.

```blasto
reverseGeocode("123")
```

- `directions(id: string): string`: Call directions on Mapbox and return the reply as text.

```blasto
directions("123")
```

#### `blasto:openweather`

Call OpenWeather from a Blasto program.

Runs on: native, workers.

```blasto
current("tea")
```

- `tokenEnv`: The variable with the OpenWeather token or key.
- `baseUrlEnv`: The variable with another OpenWeather address, such as a local test server.

- `current(q: string): string`: Read the current weather from OpenWeather and return the reply as text.

```blasto
current("tea")
```

- `forecast(q: string): string`: Read the weather forecast from OpenWeather and return the reply as text.

```blasto
forecast("tea")
```

- `geocode(q: string): string`: Look up items on OpenWeather and return the reply as text.

```blasto
geocode("tea")
```

#### `blasto:stripe`

Create customers, take card payments and refund a charge with Stripe.

Runs on: native, workers.

```blasto
createCustomer("{\"name\":\"Tea\"}")
```

- `tokenEnv`: The variable with the Stripe secret key.
- `baseUrlEnv`: The variable with another Stripe address for a local test server.
- `maxRetries`: How many more times to try after a failed Stripe call.

- `createCustomer(fieldsJson: string): string`: Create a Stripe customer from a JSON object of fields.

```blasto
createCustomer("{\"name\":\"Tea\"}")
```

- `getCustomer(id: string): string`: Read a Stripe customer by ID.

```blasto
getCustomer("cus_tea")
```

- `createPaymentIntent(fieldsJson: string): string`: Create a Stripe payment from a JSON object of fields.

```blasto
createPaymentIntent("{\"amount\":500,\"currency\":\"usd\"}")
```

- `getPaymentIntent(id: string): string`: Read a Stripe payment by ID.

```blasto
getPaymentIntent("pi_tea")
```

- `createRefund(fieldsJson: string): string`: Refund a Stripe payment from a JSON object of fields.

```blasto
createRefund("{\"payment_intent\":\"pi_tea\"}")
```

#### `blasto:slack`

Post, update and read messages in Slack.

Runs on: native, workers.

```blasto
postMessage("cafe", "Tea is ready")
```

- `tokenEnv`: The variable with the Slack bot token.
- `baseUrlEnv`: The variable with another Slack address for a local test server.
- `maxRetries`: How many more times to try after a failed Slack call.

- `postMessage(channel: string, text: string): string`: Post a message to a Slack channel.

```blasto
postMessage("cafe", "Tea is ready")
```

- `updateMessage(channel: string, ts: string, text: string): string`: Change a Slack message.

```blasto
updateMessage("cafe", "123.456", "Tea is ready")
```

- `listChannels(): string`: List Slack channels as JSON.

```blasto
listChannels()
```

- `getUser(id: string): string`: Read a Slack user by ID.

```blasto
getUser("U123")
```

#### `blasto:twilio`

Send a text message and read Twilio replies.

Runs on: native, workers.

```blasto
sendSms("+15555550100", "+15555550101", "Tea is ready")
```

- `tokenEnv`: The variable with the Twilio auth token.
- `baseUrlEnv`: The variable with another Twilio address for a local test server.
- `accountEnv`: The variable with the Twilio account SID.
- `maxRetries`: How many more times to try after a failed Twilio call.

- `sendSms(to: string, from: string, body: string): string`: Send a text message with Twilio.

```blasto
sendSms("+15555550100", "+15555550101", "Tea is ready")
```

- `getMessage(sid: string): string`: Read a Twilio message by SID.

```blasto
getMessage("SM123")
```

- `listMessages(): string`: List recent Twilio messages as JSON.

```blasto
listMessages()
```

#### `blasto:sendgrid`

Send an email with SendGrid.

Runs on: native, workers.

```blasto
sendEmail("{\"personalizations\":[]}")
```

- `tokenEnv`: The variable with the SendGrid API key.
- `baseUrlEnv`: The variable with another SendGrid address for a local test server.
- `maxRetries`: How many more times to try after a failed SendGrid call.

- `sendEmail(mailJson: string): string`: Send an email with SendGrid from a JSON body.

```blasto
sendEmail("{\"personalizations\":[]}")
```

#### `blasto:resend`

Send an email with Resend and read the saved message.

Runs on: native, workers.

```blasto
sendEmail("{\"from\":\"cafe@example.com\",\"to\":[\"guest@example.com\"],\"subject\":\"Tea\",\"text\":\"Ready\"}")
```

- `tokenEnv`: The variable with the Resend API key.
- `baseUrlEnv`: The variable with another Resend address for a local test server.
- `maxRetries`: How many more times to try after a failed Resend call.

- `sendEmail(mailJson: string): string`: Send an email with Resend from a JSON body.

```blasto
sendEmail("{\"from\":\"cafe@example.com\",\"to\":[\"guest@example.com\"],\"subject\":\"Tea\",\"text\":\"Ready\"}")
```

- `getEmail(id: string): string`: Read a Resend email by ID.

```blasto
getEmail("email_tea")
```

#### `blasto:discord`

Send, edit and delete messages in Discord.

Runs on: native, workers.

```blasto
sendMessage("123", "Tea is ready")
```

- `tokenEnv`: The variable with the Discord bot token.
- `baseUrlEnv`: The variable with another Discord address for a local test server.
- `maxRetries`: How many more times to try after a failed Discord call.

- `sendMessage(channelId: string, content: string): string`: Post a message to a Discord channel.

```blasto
sendMessage("123", "Tea is ready")
```

- `getChannel(channelId: string): string`: Read a Discord channel by ID.

```blasto
getChannel("123")
```

- `editMessage(channelId: string, messageId: string, content: string): string`: Change a Discord message.

```blasto
editMessage("123", "456", "Tea is ready")
```

- `deleteMessage(channelId: string, messageId: string): string`: Delete a Discord message.

```blasto
deleteMessage("123", "456")
```

- `getMe(): string`: Read the Discord bot that owns the token.

```blasto
getMe()
```

#### `blasto:openai`

Ask OpenAI for a chat reply, embeddings or the model list.

Runs on: native, workers.

```blasto
chat("{\"model\":\"gpt-4.1-mini\",\"messages\":[]}")
```

- `tokenEnv`: The variable with the OpenAI API key.
- `baseUrlEnv`: The variable with another OpenAI address for a local test server.
- `maxRetries`: How many more times to try after a failed OpenAI call.

- `chat(bodyJson: string): string`: Send a chat request to OpenAI as JSON.

```blasto
chat("{\"model\":\"gpt-4.1-mini\",\"messages\":[]}")
```

- `embeddings(bodyJson: string): string`: Ask OpenAI for embeddings from a JSON body.

```blasto
embeddings("{\"model\":\"text-embedding-3-small\",\"input\":\"Tea\"}")
```

- `listModels(): string`: List OpenAI models as JSON.

```blasto
listModels()
```

#### `blasto:anthropic`

Ask Anthropic for a message reply.

Runs on: native, workers.

```blasto
messages("{\"model\":\"claude-3-5-haiku-latest\",\"max_tokens\":32,\"messages\":[]}")
```

- `tokenEnv`: The variable with the Anthropic API key.
- `baseUrlEnv`: The variable with another Anthropic address for a local test server.
- `maxRetries`: How many more times to try after a failed Anthropic call.

- `messages(bodyJson: string): string`: Send a message request to Anthropic as JSON.

```blasto
messages("{\"model\":\"claude-3-5-haiku-latest\",\"max_tokens\":32,\"messages\":[]}")
```

#### `blasto:xai`

Ask xAI for a chat reply or the model list.

Runs on: native, workers.

```blasto
chat("{\"model\":\"grok-2\",\"messages\":[]}")
```

- `tokenEnv`: The variable with the xAI API key.
- `baseUrlEnv`: The variable with another xAI address for a local test server.
- `maxRetries`: How many more times to try after a failed xAI call.

- `chat(bodyJson: string): string`: Send a chat request to xAI as JSON.

```blasto
chat("{\"model\":\"grok-2\",\"messages\":[]}")
```

- `listModels(): string`: List xAI models as JSON.

```blasto
listModels()
```

#### `blasto:github`

Read a GitHub repository, issues, pull requests and users.

Runs on: native, workers.

```blasto
getRepo("cafe", "menu")
```

- `tokenEnv`: The variable with the GitHub token.
- `baseUrlEnv`: The variable with another GitHub address for a local test server.
- `maxRetries`: How many more times to try after a failed GitHub call.

- `getRepo(owner: string, repo: string): string`: Read a GitHub repository.

```blasto
getRepo("cafe", "menu")
```

- `listIssues(owner: string, repo: string): string`: List issues in a GitHub repository.

```blasto
listIssues("cafe", "menu")
```

- `createIssue(owner: string, repo: string, issueJson: string): string`: Create a GitHub issue from a JSON body.

```blasto
createIssue("cafe", "menu", "{\"title\":\"Tea\"}")
```

- `getUser(login: string): string`: Read a GitHub user by login.

```blasto
getUser("cafe")
```

- `listPulls(owner: string, repo: string): string`: List pull requests in a GitHub repository.

```blasto
listPulls("cafe", "menu")
```

#### `blasto:linear`

Query Linear and create or read an issue.

Runs on: native, workers.

```blasto
query("{\"query\":\"{ viewer { id } }\"}")
```

- `tokenEnv`: The variable with the Linear API key.
- `baseUrlEnv`: The variable with another Linear address for a local test server.
- `maxRetries`: How many more times to try after a failed Linear call.

- `query(bodyJson: string): string`: Send a GraphQL request to Linear as JSON.

```blasto
query("{\"query\":\"{ viewer { id } }\"}")
```

- `createIssue(issueJson: string): string`: Create a Linear issue from a JSON body.

```blasto
createIssue("{\"title\":\"Tea\"}")
```

- `getIssue(id: string): string`: Read a Linear issue by ID.

```blasto
getIssue("issue-id")
```

#### `blasto:notion`

Read, search and create Notion pages.

Runs on: native, workers.

```blasto
getPage("page-id")
```

- `tokenEnv`: The variable with the Notion token.
- `baseUrlEnv`: The variable with another Notion address for a local test server.
- `maxRetries`: How many more times to try after a failed Notion call.

- `getPage(id: string): string`: Read a Notion page by ID.

```blasto
getPage("page-id")
```

- `queryDatabase(id: string, bodyJson: string): string`: Query a Notion database with a JSON body.

```blasto
queryDatabase("db-id", "{}")
```

- `createPage(bodyJson: string): string`: Create a Notion page from a JSON body.

```blasto
createPage("{\"parent\":{}}")
```

- `search(bodyJson: string): string`: Search Notion with a JSON body.

```blasto
search("{\"query\":\"Tea\"}")
```

#### `blasto:hubspot`

Read, create and update HubSpot contacts.

Runs on: native, workers.

```blasto
getContact("123")
```

- `tokenEnv`: The variable with the HubSpot access token.
- `baseUrlEnv`: The variable with another HubSpot address for a local test server.
- `maxRetries`: How many more times to try after a failed HubSpot call.

- `getContact(id: string): string`: Read a HubSpot contact by ID.

```blasto
getContact("123")
```

- `createContact(bodyJson: string): string`: Create a HubSpot contact from a JSON body.

```blasto
createContact("{\"properties\":{}}")
```

- `updateContact(id: string, bodyJson: string): string`: Update a HubSpot contact from a JSON body.

```blasto
updateContact("123", "{\"properties\":{}}")
```

- `listContacts(): string`: List HubSpot contacts as JSON.

```blasto
listContacts()
```

#### `blasto:salesforce`

Query Salesforce and read, create or update a record.

Runs on: native, workers.

```blasto
query("SELECT Id FROM Account")
```

- `tokenEnv`: The variable with the Salesforce access token.
- `baseUrlEnv`: The variable with the Salesforce instance address.
- `maxRetries`: How many more times to try after a failed Salesforce call.

- `query(soql: string): string`: Run a Salesforce SOQL query.

```blasto
query("SELECT Id FROM Account")
```

- `getRecord(sobject: string, id: string): string`: Read a Salesforce record by type and ID.

```blasto
getRecord("Account", "001")
```

- `createRecord(sobject: string, bodyJson: string): string`: Create a Salesforce record from a JSON body.

```blasto
createRecord("Account", "{\"Name\":\"Tea\"}")
```

- `updateRecord(sobject: string, id: string, bodyJson: string): string`: Update a Salesforce record from a JSON body.

```blasto
updateRecord("Account", "001", "{\"Name\":\"Tea\"}")
```

#### `blasto:cgi`

Read a URL-encoded POST form in a native CGI program.

Runs on: native.

```blasto
formField("name")
```

- `formField(name: string): string`: Read one field from a POST body of up to 8192 bytes. Reject missing or duplicate fields.

```blasto
formField("name")
```

#### `blasto:fs`

Read and save files on the computer that runs the program.

Runs on: native.

```blasto
readBytes("photo.png")
```

- `readBytes(path: string): bytes`: Read up to 1 MiB, including binary data.

```blasto
readBytes("photo.png")
```

- `readText(path: string): string`: Read a UTF-8 file. Fail if it is missing, too large or not text.

```blasto
readText("menu.txt")
```

- `writeText(path: string, content: string): string`: Replace a file or create a new one. Return OK.

```blasto
writeText("menu.txt", "Tea")
```

- `appendText(path: string, content: string): string`: Add text to the end of a file or create a new one. Return OK.

```blasto
appendText("orders.txt", "Tea\n")
```

- `exists(path: string): boolean`: Return true if a file or folder has this path.

```blasto
exists("menu.txt")
```

- `removeFile(path: string): string`: Delete a file. Folders stay. Return OK.

```blasto
removeFile("menu.txt")
```

- `createDir(path: string): string`: Create a folder and any missing parents. An existing folder is fine.

```blasto
createDir("orders")
```

- `listDir(path: string): string`: Return a JSON array of names in a folder, in order.

```blasto
listDir("orders")
```

#### `blasto:path`

Join, split and tidy file paths as text.

Runs on: native, workers.

```blasto
join("cafe", "menu.txt")
```

- `join(base: string, child: string): string`: Join a folder and a child path.

```blasto
join("cafe", "menu.txt")
```

- `dirname(path: string): string`: Return the folder part of a path.

```blasto
dirname("cafe/menu.txt")
```

- `basename(path: string): string`: Return the last name in a path.

```blasto
basename("cafe/menu.txt")
```

- `extension(path: string): string`: Return the file extension without the dot.

```blasto
extension("cafe/menu.txt")
```

- `normalize(path: string): string`: Remove . and .. from a path.

```blasto
normalize("cafe/../menu.txt")
```

#### `blasto:env`

Read settings from the environment or a Worker's variables.

Runs on: native, workers.

```blasto
get("CAFE_NAME")
```

- `get(name: string): string`: Read an environment variable. Fail if it is not set.

```blasto
get("CAFE_NAME")
```

- `has(name: string): boolean`: Return true if the variable is set.

```blasto
has("CAFE_NAME")
```

- `currentDir(): string`: Return the folder where the program runs. Native programs and servers only.

```blasto
currentDir()
```

#### `blasto:time`

Read the clock, write dates and pause for a short time.

Runs on: native, workers.

```blasto
nowIso()
```

- `nowIso(): string`: Return the current UTC time as ISO text.

```blasto
nowIso()
```

- `nowUnixMs(): string`: Return the current time in milliseconds since 1970, as text.

```blasto
nowUnixMs()
```

- `formatUtc(unixMs: string, pattern: string): string`: Write a Unix millisecond time with a UTC pattern.

```blasto
formatUtc("1798018200000", "%Y-%m-%d")
```

- `parseIso(isoText: string): string`: Turn an ISO date or time into milliseconds, as text.

```blasto
parseIso("2026-12-25")
```

- `sleepMs(ms: string): string`: Pause, then return OK. ms is a u32.

```blasto
sleepMs(500)
```

#### `blasto:json`

Find a value in JSON text and tidy the text.

Runs on: native, workers.

```blasto
get("{\"name\":\"Tea\"}", "/name")
```

- `get(jsonText: string, pointer: string): string`: Read one value from JSON with a pointer such as /items/0/name.

```blasto
get("{\"name\":\"Tea\"}", "/name")
```

- `pretty(jsonText: string): string`: Write JSON on many lines so it is easy to read.

```blasto
pretty("{\"name\":\"Tea\"}")
```

- `minify(jsonText: string): string`: Write JSON without extra spaces.

```blasto
minify("{ \"name\": \"Tea\" }")
```

- `validate(jsonText: string): boolean`: Return true if the text is valid JSON.

```blasto
validate("{\"name\":\"Tea\"}")
```

#### `blasto:regex`

Find and replace text with a pattern.

Runs on: native, workers.

```blasto
isMatch("[0-9]+", "Table 12")
```

- `isMatch(pattern: string, text: string): boolean`: Return true if any part of the text matches the pattern.

```blasto
isMatch("[0-9]+", "Table 12")
```

- `find(pattern: string, text: string): string`: Return the first match. Fail if there is none.

```blasto
find("[0-9]+", "Table 12")
```

- `replaceAll(pattern: string, text: string, replacement: string): string`: Replace every match. $1 to $9 stand for groups.

```blasto
replaceAll("Table ([0-9]+)", "Table 12", "Seat $1")
```

#### `blasto:url`

Take a web address apart or build one.

Runs on: native, workers.

```blasto
parse("https://example.com/menu?day=fri")
```

- `parse(urlText: string): string`: Split a web address into a JSON object of parts.

```blasto
parse("https://example.com/menu?day=fri")
```

- `encode(text: string): string`: Encode text for use in a URL.

```blasto
encode("tea & cake")
```

- `decode(text: string): string`: Decode URL text.

```blasto
decode("tea%20%26%20cake")
```

- `join(base: string, relative: string): string`: Resolve a relative address against a base URL.

```blasto
join("https://example.com/menu/", "tea")
```

#### `blasto:compress`

Make long text smaller with gzip.

Runs on: native, workers.

```blasto
gzip("Mint tea")
```

- `gzip(text: string): string`: Pack text with gzip and return base64.

```blasto
gzip("Mint tea")
```

- `gunzip(base64Data: string): string`: Unpack gzip data from base64.

```blasto
gunzip(gzip("Mint tea"))
```

#### `blasto:process`

Read arguments, run another program and set the exit code.

Runs on: native.

```blasto
args()
```

- `args(): string`: Return the program arguments as a JSON array. The program name is omitted.

```blasto
args()
```

- `run(program: string, argsJson: string): string`: Run another program and return JSON with code, stdout and stderr.

```blasto
run("echo", "[\"Tea\"]")
```

- `exit(code: string): void`: End a command-line program with a u32 code from 0 to 255.

```blasto
exit(0)
```

#### `blasto:sync`

Keep values that every part of a running program can share.

Runs on: native.

```blasto
set("drink", "Mint tea")
```

- `set(name: string, value: string): string`: Save a shared value. Replace an older value. Return OK.

```blasto
set("drink", "Mint tea")
```

- `get(name: string): string`: Read a shared value. Fail if there is none.

```blasto
get("drink")
```

- `has(name: string): boolean`: Return true if a shared value has this name.

```blasto
has("drink")
```

- `remove(name: string): string`: Remove a shared value. Succeed even if it was already gone.

```blasto
remove("drink")
```

- `add(name: string, amount: string): string`: Add an i64 amount to a stored number and return the new total.

```blasto
add("visits", "1")
```

- `swap(name: string, value: string): string`: Replace a shared value and return the previous text, or empty text.

```blasto
swap("drink", "Chai")
```

#### `blasto:crypto`

Hash, lock, sign and encode text, and make random values.

Runs on: native, workers.

```blasto
sha256Bytes(Bytes.fromString("Tea"))
```

- `keyEnv`: The variable with a 32-byte key in base64 or hex.

- `sha256Bytes(data: bytes): string`: Return the SHA-256 fingerprint of raw bytes as lowercase hex.

```blasto
sha256Bytes(Bytes.fromString("Tea"))
```

- `sha256(text: string): string`: Return a SHA-256 fingerprint as 64 lowercase hex digits.

```blasto
sha256("Tea")
```

- `sha512(text: string): string`: Return a SHA-512 fingerprint as 128 lowercase hex digits.

```blasto
sha512("Tea")
```

- `hmacSha256(text: string): string`: Return an HMAC-SHA256 code as 64 lowercase hex digits.

```blasto
hmacSha256("Tea", { keyEnv: "NOTE_KEY" })
```

- `verifyHmacSha256(text: string, macHex: string): boolean`: Return true if the HMAC matches and false if not.

```blasto
verifyHmacSha256("Tea", hmacSha256("Tea", { keyEnv: "NOTE_KEY" }), { keyEnv: "NOTE_KEY" })
```

- `encrypt(plaintext: string): string`: Lock text with AES-GCM and return base64.

```blasto
encrypt("No nuts, please", { keyEnv: "NOTE_KEY" })
```

- `decrypt(encrypted: string): string`: Open text locked by encrypt. Fail if the text or key is wrong.

```blasto
decrypt(encrypt("Tea", { keyEnv: "NOTE_KEY" }), { keyEnv: "NOTE_KEY" })
```

- `hashPassword(password: string): string`: Return an Argon2id password hash. Native programs and servers only.

```blasto
hashPassword("mint tea at noon")
```

- `verifyPassword(password: string, hash: string): boolean`: Return true if the password matches the saved hash. Native programs and servers only.

```blasto
verifyPassword("mint tea at noon", hashPassword("mint tea at noon"))
```

- `randomBytes(count: u32): string`: Return random bytes as lowercase hex, two digits for each byte.

```blasto
randomBytes(8)
```

- `randomUuid(): string`: Return a random version 4 ID.

```blasto
randomUuid()
```

- `base64Encode(text: string): string`: Encode text as base64.

```blasto
base64Encode("Tea")
```

- `base64Decode(encoded: string): string`: Decode base64 text.

```blasto
base64Decode("VGVh")
```

- `base64UrlEncode(text: string): string`: Encode text as web-safe base64.

```blasto
base64UrlEncode("Tea")
```

- `base64UrlDecode(encoded: string): string`: Decode web-safe base64 text.

```blasto
base64UrlDecode("VGVh")
```

- `hexEncode(text: string): string`: Encode text as lowercase hex.

```blasto
hexEncode("Tea")
```

- `hexDecode(encoded: string): string`: Decode hex text.

```blasto
hexDecode("546561")
```

#### `blasto:csv`

Read and write rows for a spreadsheet.

Runs on: native, workers.

```blasto
parse("name,price
Tea,3")
```

- `parse(csvText: string): string`: Read CSV text and return a JSON list of rows, where every cell is text.

```blasto
parse("name,price
Tea,3")
```

- `parseRecords(csvText: string): string`: Read CSV text whose first row names the columns and return a JSON list of objects.

```blasto
parseRecords("name,price
Tea,3")
```

- `stringify(jsonText: string): string`: Turn a JSON list of rows into CSV text.

```blasto
stringify("[[\"name\",\"price\"],[\"Tea\",\"3\"]]")
```

- `stringifyRecords(jsonText: string): string`: Turn a JSON list of objects into CSV text, with their names in the first row.

```blasto
stringifyRecords("[{\"name\":\"Tea\"}]")
```

#### `blasto:yaml`

Read and write YAML settings as JSON text.

Runs on: native, workers.

```blasto
parse("name: Tea")
```

- `parse(yamlText: string): string`: Read YAML text and return it as JSON text.

```blasto
parse("name: Tea")
```

- `stringify(jsonText: string): string`: Turn JSON text into YAML text.

```blasto
stringify("{\"name\":\"Tea\"}")
```

#### `blasto:toml`

Read and write TOML settings as JSON text.

Runs on: native, workers.

```blasto
parse("name = \"Tea\"")
```

- `parse(tomlText: string): string`: Read TOML text and return it as JSON text.

```blasto
parse("name = \"Tea\"")
```

- `stringify(jsonText: string): string`: Turn JSON text into TOML text.

```blasto
stringify("{\"name\":\"Tea\"}")
```

### Built-in types

- `u8 u16 u32 u64`: Whole numbers from zero up. Use u32 for counts.
- `i8 i16 i32 i64`: Whole numbers that can be negative.
- `float`: Numbers with a fraction. Write 3.0, not 3. Keep money in whole cents.
- `string`: Text.
- `boolean`: True or false.
- `bytes`: Raw data.
- `u32[]`: A list of one type.
- `Map<string, u32>`: A value for each key, sorted by key.
- `Set<string>`: One of each value.
- `interface`: Named fields that belong together.
- `enum`: One choice from a fixed list.

### Built-in functions

- `Bytes.from(u8[]): bytes`: Make bytes from a list of u8 numbers.

```blasto
Bytes.from([72, 105]).length
```

- `Bytes.fromBase64(string): bytes`: Read standard base64. Handle invalid text with ?? or an if binding.

```blasto
Bytes.fromBase64("SGk=").length
```

- `Bytes.fromBase64Url(string): bytes`: Read base64url without padding. Handle invalid text with ?? or an if binding.

```blasto
Bytes.fromBase64Url("SGk").length
```

- `Bytes.fromHex(string): bytes`: Read hex text. Handle invalid text with ?? or an if binding.

```blasto
Bytes.fromHex("4869").length
```

- `Bytes.fromString(string): bytes`: Get the UTF-8 bytes of text.

```blasto
Bytes.fromString("Café").length
```

- `Bytes.toBase64(bytes): string`: Write bytes as standard base64 with padding.

```blasto
Bytes.toBase64(Bytes.fromString("Hi"))
```

- `Bytes.toBase64Url(bytes): string`: Write bytes as base64url without padding, safe in links.

```blasto
Bytes.toBase64Url(Bytes.fromString("Hi"))
```

- `Bytes.toHex(bytes): string`: Write bytes as lowercase hex.

```blasto
Bytes.toHex(Bytes.fromString("Hi"))
```

- `Bytes.toString(bytes): string`: Read bytes as UTF-8 text. Handle bytes that are not text with ?? or an if binding.

```blasto
Bytes.toString(Bytes.fromString("Tea")) ?? "Not text"
```

- `JSON.parse(string): interface | T[]`: Read one object with a declared interface or a typed array of up to 1,024 items. In a guarded read, else (const tooBig) gives true for a size limit and false for invalid data.

```blasto
const prices: u32[] = JSON.parse("[4,3,2]");
```

- `JSON.stringify(value): string`: Encode an integer, boolean, string, record or list as JSON.

```blasto
JSON.stringify([4, 3, 2])
```

- `Map.delete(Map<K, V>, K): boolean`: Remove one entry. The result says whether it was there.

```blasto
const counts = new Map<string, u32>(); counts.delete("Tea");
```

- `Map.get(Map<K, V>, K): V`: Read the value for a key. Handle a missing key with ?? or an if binding with else.

```blasto
new Map<string, u32>().get("Tea") ?? 0
```

- `Map.has(Map<K, V>, K): boolean`: Check for a key.

```blasto
new Map<string, u32>().has("Tea")
```

- `Map.keys(Map<K, V>): K[]`: Copy the keys into an array in sorted order.

```blasto
new Map<string, u32>().keys().join(", ")
```

- `Map.set(Map<K, V>, K, V): void`: Add an entry or replace the value of a key.

```blasto
const counts = new Map<string, u32>(); counts.set("Tea", 2);
```

- `Map.size(Map<K, V>): u32`: Count the entries. `.length` gives the same number.

```blasto
new Map<string, u32>().size
```

- `Map.values(Map<K, V>): V[]`: Copy the values into an array, sorted by key.

```blasto
JSON.stringify(new Map<string, u32>().values())
```

- `Math.abs(i64): i64`: Return the absolute value. The smallest i64 causes overflow.

```blasto
Math.abs(-3)
```

- `Math.ceil(float): float`: Round a float up to a whole number.

```blasto
Math.ceil(2.25)
```

- `Math.clamp(i64, i64, i64): i64`: Keep a number between two limits. The lower limit must come first.

```blasto
Math.clamp(12, 0, 10)
```

- `Math.floor(float): float`: Round a float down to a whole number.

```blasto
Math.floor(2.75)
```

- `Math.max(i64, i64): i64`: Return the larger number.

```blasto
Math.max(4, 7)
```

- `Math.min(i64, i64): i64`: Return the smaller number.

```blasto
Math.min(4, 7)
```

- `Math.round(float): float`: Round a float to the nearest whole number. Halves move away from zero.

```blasto
Math.round(2.5)
```

- `Math.sqrt(float): float`: Return the square root of a float. A negative number stops the program.

```blasto
Math.sqrt(6.25)
```

- `Math.trunc(float): float`: Drop the fraction of a float.

```blasto
Math.trunc(-2.75)
```

- `Set.add(Set<T>, T): void`: Add a value. A value already there changes nothing.

```blasto
const seen = new Set<string>(); seen.add("Tea");
```

- `Set.delete(Set<T>, T): boolean`: Remove a value. The result says whether it was there.

```blasto
const seen = new Set(["Tea", "Milk"]); seen.delete("Tea");
```

- `Set.has(Set<T>, T): boolean`: Check for a value.

```blasto
new Set(["Tea", "Milk"]).has("Tea")
```

- `Set.size(Set<T>): u32`: Count the values. `.length` gives the same number.

```blasto
new Set(["Tea", "Milk"]).size
```

- `Set.values(Set<T>): T[]`: Copy the values into an array in sorted order.

```blasto
new Set(["Tea", "Milk"]).values().join(", ")
```

- `array.all(T[], (item: T) => boolean): boolean`: The same check as every.

```blasto
[1, 2, 3].all(n => n > 0)
```

- `array.any(T[], (item: T) => boolean): boolean`: The same check as some.

```blasto
[1, 2, 3].any(n => n > 2)
```

- `array.at(T[], i64): T`: Read one item. Count from zero or use -1 for the last item. Handle a missing position with ?? or an if binding with else.

```blasto
["Milk", "Tea"].at(-1) ?? "Empty"
```

- `array.chunk(T[], u32): T[][]`: Split a list into lists of this many items. The last one can be shorter.

```blasto
JSON.stringify([1, 2, 3].chunk(2))
```

- `array.contains(T[], T): boolean`: The same check as includes.

```blasto
[1, 2, 3].contains(2)
```

- `array.every(T[], (item: T) => boolean): boolean`: Use an arrow or a named helper taking one item. Stop at the first item that fails the check. An empty array gives true.

```blasto
[1, 2, 3].every(n => n > 1)
```

- `array.filter(T[], (item: T) => boolean): T[]`: Use an arrow or a named helper taking one item. Keep only the items that pass the callback.

```blasto
JSON.stringify([1, 2, 3].filter(n => n > 1))
```

- `array.find(T[], (item: T) => boolean): T`: Use an arrow or a named helper taking one item. Get the first match. Handle a missing match with ?? or if (const item = items.find(...)).

```blasto
[1, 2, 3].find(n => n > 1) ?? 0
```

- `array.findLast(T[], (item: T) => boolean): T`: Use an arrow or a named helper taking one item. Search from the end and stop at the first match. Handle a miss with ?? or an if binding with else.

```blasto
[4, 0, 6].findLast(price => price <= 5) ?? 5
```

- `array.flatMap(T[], (item: T) => U[]): U[]`: Use an arrow that gives an array for each item. Join the results into one array.

```blasto
["a b", "c"].flatMap(line => line.split(" ")).join(",")
```

- `array.includes(T[], T): boolean`: Check for an item of the same type in an array.

```blasto
[1, 2, 3].includes(2)
```

- `array.indexOf(T[], T): u32`: Find the position of the first equal item. Handle a missing item with ?? or an if binding with else.

```blasto
["Milk", "Tea"].indexOf("Tea") ?? 0
```

- `array.join(string[], string): string`: Join strings with a separator. Omit the separator for a comma.

```blasto
["Tea", " time"].join("")
```

- `array.length(T[]): u32`: Count the items in an array.

```blasto
[4, 3, 2].length
```

- `array.map(T[], (item: T) => U): U[]`: Use an arrow or a named helper taking one item. Build an array by applying the callback to each item.

```blasto
JSON.stringify([1, 2, 3].map(n => n * 2))
```

- `array.parallelMap(T[], (item: T) => U, 2..8): U[]`: Native host CLI only. Map independent items with 2 to 8 workers in input order. Use .map() for portable code.

```blasto
JSON.stringify([1, 2, 3].parallelMap(n => n * 2, 2))
```

- `array.reduce(T[], (total: U, item: T) => U, U): U`: Use an arrow or a named helper taking the total and item. Combine items from left to right, starting with an explicit initial value.

```blasto
[1, 2, 3].reduce((total, n) => total + n, 0)
```

- `array.reverse(T[]): T[]`: Copy the items in the opposite order. The original list stays the same.

```blasto
JSON.stringify([1, 2, 3].reverse())
```

- `array.slice(T[], u32, u32): T[]`: Copy items from start up to, but excluding, end. Positions past the list stop at its length.

```blasto
["Milk", "Bread", "Tea"].slice(0, 2).join(", ")
```

- `array.some(T[], (item: T) => boolean): boolean`: Use an arrow or a named helper taking one item. Stop at the first match. An empty array gives false.

```blasto
[1, 2, 3].some(n => n > 1)
```

- `array.sort(T[]): T[]`: Copy numbers, strings or booleans from smallest to largest. The original list stays the same.

```blasto
JSON.stringify([10, 9, 1].sort())
```

- `array.sortBy(T[], (item: T) => number | string | boolean): T[]`: Copy the items in the order of the value the callback gives. Equal ones keep their order.

```blasto
JSON.stringify([1, 2, 3].sortBy(n => 3 - n))
```

- `array.unique(T[]): T[]`: Copy each different item once, in the order it first appears.

```blasto
JSON.stringify([1, 2, 1].unique())
```

- `array.zip(T[], U[], (first: T, second: U) => V): V[]`: Combine items at the same position. Without the callback, two arrays of one type give pairs as T[][]. Stop at the end of the shorter array.

```blasto
["Tea", "Milk"].zip([4, 3], (name, price) => `${name} $${price}`).join(", ")
```

- `bytes.length(bytes): u32`: Count the bytes.

```blasto
Bytes.fromString("Tea").length
```

- `bytes.slice(bytes, u32, u32): bytes`: Copy bytes from start up to, but excluding, end.

```blasto
Bytes.toHex(Bytes.fromString("Tea").slice(0, 2))
```

- `float(number | boolean | string): float`: Convert to a float without rounding. Text needs a plain decimal number. Handle a failure with ?? or an if binding.

```blasto
float("2.5") ?? 0.0
```

- `html.escape(string): string`: Escape special characters for HTML text.

```blasto
html.escape("Tea & milk")
```

- `html.template(string): string`: Build HTML from a string literal. Insert plain text with {{ name }}.

```blasto
html.template("<p>Tea</p>")
```

- `scalar.toString(integer | boolean | string): string`: Write an integer in decimal, a boolean as true or false, or keep a string unchanged.

```blasto
(42).toString()
```

- `string.bytes(string): i64`: Count UTF-8 bytes.

```blasto
"Café".bytes()
```

- `string.charAt(string, u32): string`: Read one Unicode scalar at a zero-based index. Choose a fallback with ?? or stop on a missing position.

```blasto
"Café".charAt(3) ?? "?"
```

- `string.chars(string): i64`: Count Unicode scalar values.

```blasto
"Café".chars()
```

- `string.contains(string, string): boolean`: The same check as includes.

```blasto
"Iced tea".contains("tea")
```

- `string.endsWith(string, string): boolean`: Check the end of the text.

```blasto
"Iced tea".endsWith("tea")
```

- `string.includes(string, string): boolean`: Check for an exact match anywhere in the text.

```blasto
"Iced tea".includes("tea")
```

- `string.indexOf(string, string): u32`: Find the position of the first match, counting characters from zero. Handle a missing match with ?? or an if binding with else.

```blasto
"Café tea".indexOf("tea") ?? 0
```

- `string.length(string): u32`: Count Unicode scalar values, including each emoji once per scalar.

```blasto
"Café".length
```

- `string.padEnd(string, i64, string): string`: Add text after the end until the result has this many characters. Omit the text for spaces.

```blasto
"Tea".padEnd(6, ".")
```

- `string.padStart(string, i64, string): string`: Add text before the start until the result has this many characters. Omit the text for spaces.

```blasto
"7".padStart(3, "0")
```

- `string.repeat(string, i64): string`: Repeat text a nonnegative number of times.

```blasto
"Hi".repeat(2)
```

- `string.replace(string, string, string): string`: Replace only the first match. An empty search leaves the text unchanged.

```blasto
"Tea, Tea".replace("Tea", "Milk")
```

- `string.replaceAll(string, string, string): string`: Replace each non-overlapping match. An empty search leaves the text unchanged.

```blasto
"Tea".replaceAll("Tea", "Coffee")
```

- `string.slice(string, i64, i64): string`: Read from start up to, but excluding, end. Negative offsets count from the end.

```blasto
"Café".slice(2, 4)
```

- `string.split(string, string): string[]`: Split on a nonempty separator into up to 1,024 strings, including empty parts.

```blasto
const items: string[] = "Tea,Milk".split(",");
```

- `string.startsWith(string, string): boolean`: Check the beginning of the text.

```blasto
"Iced tea".startsWith("Iced")
```

- `string.stripPrefix(string, string): string`: Remove one exact match from the start. Otherwise return the original text.

```blasto
"Iced tea".stripPrefix("Iced ")
```

- `string.stripSuffix(string, string): string`: Remove one exact match from the end. Otherwise return the original text.

```blasto
"Iced tea".stripSuffix(" tea")
```

- `string.substr(string, i64, i64): string`: Read up to count characters from a zero-based start. Both numbers must be nonnegative.

```blasto
"Café".substr(2, 2)
```

- `string.toLower(string): string`: Short for toLowerCase.

```blasto
"TEA".toLower()
```

- `string.toLowerCase(string): string`: Change ASCII letters to lowercase.

```blasto
"TEA".toLowerCase()
```

- `string.toUpper(string): string`: Short for toUpperCase.

```blasto
"tea".toUpper()
```

- `string.toUpperCase(string): string`: Change ASCII letters to uppercase.

```blasto
"tea".toUpperCase()
```

- `string.trim(string): string`: Remove spaces, tabs, line breaks, vertical tabs and NUL from both ends.

```blasto
"  Tea  ".trim()
```

- `string.trimEnd(string): string`: Remove the same characters as trim, only from the end.

```blasto
"Tea  ".trimEnd()
```

- `string.trimStart(string): string`: Remove the same characters as trim, only from the start.

```blasto
"  Tea".trimStart()
```

### Error codes

- `parse`: The file has a syntax or type mistake.

```sh
blasto check broken.blasto --json
```

- `usage`: The command line is incomplete or mixes flags that cannot go together.

```sh
blasto check --json --openapi
```

- `io`: A file could not be read or written.

```sh
blasto check missing.blasto --json
```

- `target`: This build target cannot run the requested module or feature.

```sh
blasto build app.blasto --target wasm32-wasip1
```

- `toolchain`: A required tool such as Cargo, a linker or Node.js is missing.

```sh
blasto doctor
```

- `compile`: The generated Rust program failed to compile.

```sh
blasto build app.blasto --emit=rust
```

- `runtime`: A test or program stopped while running.

```sh
blasto test app.blasto --json
```

- `no_tests`: The file has no test cases for this command.

```sh
blasto test examples/hello.blasto
```

- `import`: A PHP import or file import could not be read.

```sh
blasto import php missing.php --list --json
```

- `browser`: A browser build needs a pure helper and supported types.

```sh
blasto build app.blasto --emit=browser --function price
```

- `route`: A Worker or public route check failed.

```sh
blasto doctor --target=cloudflare-workers app.blasto --json
```

- `function`: The named function is missing.

```sh
blasto doc app.blasto --affected missing --json
```

- `inputs`: Command-line or reading-prompt inputs do not match main.

```sh
blasto doc --read-prompt app.blasto --json -- 1
```

- `scope`: The selected helper cannot be used for this repair or generation step.

```sh
blasto replay app.blasto --function price --json
```

- `expression`: A replacement expression is not allowed.

```sh
blasto replay app.blasto --function price --reply reply.json --json
```

- `stale`: The source changed after the saved reply or report was made.

```sh
blasto replay app.blasto --function price --reply reply.json --json
```

- `reply`: A saved model reply is missing or invalid.

```sh
blasto fix app.blasto --function price --reply reply.json --json
```

- `model`: A model request failed or was not configured.

```sh
blasto suggest-tests app.blasto --function price --configured --json
```

- `isolation`: The isolated Docker test environment is not ready.

```sh
blasto test app.blasto --isolate --json
```

- `map`: A project map lookup failed.

```sh
blasto map examples/shopping --find missing --json
```

- `save`: A new output file could not be saved.

```sh
blasto check guests.blasto --json --suggest --save-as fixed.blasto
```

- `hidden_tests`: Hidden tests are missing or invalid.

```sh
blasto fix app.blasto --function price --reply reply.json --hidden-tests hidden.tests --json
```

- `extra_tests`: An extra tests file is missing or invalid.

```sh
blasto test app.blasto --extra-tests extra.tests --json
```
