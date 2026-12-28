# Install Blasto

## Use Blasto Cloud

During the invitation pilot, open [Blasto Cloud signup](https://blasto.dev/signup/?hosting=cloud) or choose **Blasto Cloud** in the installer. The installer opens your browser and stops there. You can skip the rest of this guide.

1. Choose the apps you need. Pick a short workspace name such as `acme`. Blasto provides `acme.core.blasto.dev`. You cannot bring your own address.
2. Include yourself when counting paid users. Count each person once across apps. The price shows software, one hosting fee for the workspace and a fee per person. Bots and connected computers do not add hosting seats.
3. Enter your invitation and work email. A free trial requires no card and ends unless you choose to subscribe. If a subscription is available, check the billing period and total before paying.
4. Watch for an email when the workspace is ready. Follow the link to set a password, then sign in at the address you chose. If you need to run work on your own machine, you can install Blasto Node separately.

## Run Blasto yourself

The Blasto stack installer sets up every Blasto product together, on Cloudflare or on your own computer or server. The most you need to know is your domain, such as `example.com`. You never need to paste a key.

The installer is a separate app that runs on your computer. Download it from [blasto.dev/download](https://blasto.dev/download/) once it is listed there. Until then, your Blasto contact sends it to you. Use its window, or run it from the command line if you prefer. Both follow the same steps.

## Before you start

- **A Blasto account.** [Request early access](https://blasto.dev/#waitlist), or [sign up](https://blasto.dev/signup/) with your invite code.
- **For Cloudflare:** your domain must already be active in your Cloudflare account.
- **For your own computer or server (on-premise):** install [Docker Desktop](https://www.docker.com/products/docker-desktop/) first and open it once.

## Install the stack

### 1. Sign in

Open the installer and choose **Sign in and start**. Your browser opens. Check that the page shows the same code as the installer, then enter the email of your Blasto account. We email you a second code to enter on that page. The installer then takes care of your licenses and keys.

### 2. Choose where Blasto runs

- **Cloudflare** runs Blasto in your own account. You manage that account and its hosting bill.
- **This computer or server** keeps your data on a machine you control. It must stay switched on.

### 3. Choose your domain

On Cloudflare, sign in to Cloudflare in your browser and pick your domain from the list.

On-premise, type your domain. If it does not point to your server yet, the installer shows you what to add where you bought the domain. The server must accept web traffic on ports 80 and 443. If only this computer will use Blasto, you don't need a domain.

Your website does not change. Blasto adds its own addresses, such as `core.example.com`.

### 4. Choose a database

If you aren't sure, keep the recommended choice.

| Choice | On Cloudflare | On-premise |
| --- | --- | --- |
| **MySQL (recommended)**, more reliable | Provided by PlanetScale, connected with Hyperdrive. Has a monthly price. | Runs on your server. |
| **D1**, fine for many cases | Used by every app. No separate database to pay for. | Covers Blasto Core only and needs a Cloudflare account. The other apps use MySQL on your server. |
| **Your own MySQL server** | Connects to a server you already have. | Connects to a server you already have. |

**What MySQL needs on Cloudflare.** You sign in to PlanetScale in your browser. If you are new there, create a free login on the same page.

**What MySQL costs on Cloudflare.** Cloudflare adds the price to your bill every month until you delete the database, even if nobody uses it. The installer shows the price and asks before it creates anything.

**Using your own MySQL server.** The installer asks for the server address, port, database name, username and password. If someone else runs the server, ask them for these. You need MySQL 8 or newer and an empty database only for Blasto. MariaDB does not work. For Cloudflare, the server also needs a public address and encrypted connections (TLS). The installer tests the connection and tells you what to correct.

### 5. Install

Choose **Install** and keep the window open. At the end you see the address of each app and one sign-in for them. Save the password in your password manager.

**Command Center** is installed too, but you cannot sign in to it yet.

If something stops, read the message and choose **Try again**. The installer continues where it stopped.

## Add computers with Blasto Node

Blasto Node installs compute and the AI worker on a computer, so Blasto can run jobs there. Install it on each computer you want to use. Download it from [blasto.dev/download](https://blasto.dev/download/#node-desktop), then [open the Node setup instructions](https://blasto.dev/node/#add-machine). Staff can download private development packages from the [Node CI workflow](https://github.com/blastoinc/node-desktop/actions/workflows/ci.yml); these are unsigned test artifacts, not customer releases. Run Node as a desktop app or from the command line, and sign in through your browser.

## Get help

Each Blasto product has guides for your version under Help & Docs. For anything else, [contact Blasto Inc](https://blasto.dev/contact/).
