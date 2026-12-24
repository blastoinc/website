# Blasto Language Guide

> Learn Blasto 0.7.0 with short, working examples. Covers types, functions, errors, tests, the standard library, Cloudflare Workers and the command line.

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
npm install --global blasto@0.7.0
blasto --version
blasto doctor
```

[See every way to install Blasto](https://blasto.dev/blasto/#install)

This guide covers Blasto 0.7.0. Other installers may still offer an older version without some of these features.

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

### Choose a module

| Module | What it does | In a Worker |
| --- | --- | --- |
| `blasto:http` | Sends requests to web services. | Yes |
| `blasto:sql` | Reads and changes rows in a SQL database. | Yes |
| `blasto:fs` | Reads and saves files. | No |
| `blasto:path` | Works with file and folder names. | Yes |
| `blasto:env` | Reads settings from the environment. | Yes |
| `blasto:time` | Tells the time and writes dates. | Yes |
| `blasto:json` | Finds one value in JSON text. | Yes |
| `blasto:regex` | Finds and replaces text with a pattern. | Yes |
| `blasto:url` | Builds web addresses or takes them apart. | Yes |
| `blasto:crypto` | Encrypts text, protects passwords and makes random values. Password hashing is not available in a Worker. | Yes |
| `blasto:csv` `blasto:yaml` `blasto:toml` | Read and write spreadsheets and settings files. | Yes |
| `blasto:process` | Runs another program and sets the exit code. | No |

There are also modules for databases, email, payments, cloud storage and AI services. List every module and function in your version with this command.

`blasto doc --stdlib`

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

## CLI cheatsheet

Most commands use src/main.blasto when you leave out the file. Add --json to check, test and doc for output that tools can read.

| Command | What it does |
| --- | --- |
| `blasto new hello` | Create a project. |
| `blasto doctor` | Check that your tools are ready. |
| `blasto check main.blasto` | Check types without running the program. |
| `blasto check main.blasto --json --suggest` | Show a possible fix without changing your file. |
| `blasto run main.blasto -- 5 3` | Compile and run with inputs. |
| `blasto test main.blasto` | Run the tests. |
| `blasto build main.blasto --release` | Build an optimized program. |
| `blasto serve main.blasto --port 3000` | Serve your routes on this computer. |
| `blasto build main.blasto --emit=server --release` | Build a standalone web server. |
| `blasto build main.blasto --emit=worker --release` | Build a Cloudflare Worker. |
| `blasto build main.blasto --emit=browser --function total` | Build a function that JavaScript can call. |
| `blasto doc main.blasto` | Show the functions, types and comments in a file. |
| `blasto map --find total` | Find a function in a project. |

Working with an AI assistant? These commands print a short writing guide and the full function lists. They work offline and never call a model.

```sh
blasto doc --agent
blasto doc --builtins --json
blasto doc --stdlib --json
```

[Read the full language reference on GitHub](https://github.com/blastoinc/blasto/tree/main/docs/language)
