# Install Blasto

Blasto is free for teams of every size. You need no account at Blasto, no card and no key. An AI provider, Cloudflare or a database company may still charge you for their own service.

Choose the way that suits you:

| Way | Good for |
| --- | --- |
| [Installer app](#use-the-installer-app) | Most people. It sets up every Blasto product together, on your computer, your server or Cloudflare. |
| [Docker](#use-docker) | People who already run containers. |
| [Cloudflare](#use-cloudflare) | People who don't want to look after a computer or server. |

Every download comes from [GitHub](https://github.com/blastoinc). [blasto.dev/download](https://blasto.dev/download/) lists the apps that are ready.

## Use the installer app

The installer is a separate app that runs on your computer. The most you need to know is your domain, such as `example.com`. Download it from [blasto.dev/download](https://blasto.dev/download/) once it is listed there. Until then, its [GitHub page](https://github.com/blastoinc/stack-installer) shows the current state. Use its window, or run it from the command line if you prefer. Both follow the same steps.

Before you start:

- **For Cloudflare:** your domain must already be active in your Cloudflare account.
- **For your own computer or server:** install [Docker Desktop](https://www.docker.com/products/docker-desktop/) first and open it once.

### 1. Open the installer

Open the app and follow the steps on the screen.

### 2. Choose where Blasto runs

- **Cloudflare** is the easiest. You have no servers to manage.
- **This computer or server** keeps your data on a machine you control. It must stay switched on.

### 3. Choose your domain

On Cloudflare, sign in to Cloudflare in your browser and pick your domain from the list.

On your own server, type your domain. If it does not point to your server yet, the installer shows you what to add where you bought the domain. The server must accept web traffic on ports 80 and 443. If only this computer will use Blasto, you don't need a domain.

Your website does not change. Blasto adds its own addresses, such as `core.example.com`.

### 4. Choose a database

If you aren't sure, keep the recommended choice.

| Choice | On Cloudflare | On your computer or server |
| --- | --- | --- |
| **MySQL (recommended)**, more reliable | Provided by PlanetScale, connected with Hyperdrive. Has a monthly price. | Runs on your server. |
| **D1**, fine for many cases | Used by every app. No separate database to pay for. | Covers Blasto Core only and needs a Cloudflare account. The other apps use MySQL on your server. |
| **Your own MySQL server** | Connects to a server you already have. | Connects to a server you already have. |

**What MySQL needs on Cloudflare.** You sign in to PlanetScale in your browser. If you are new there, create a free login on the same page.

**What MySQL costs on Cloudflare.** Cloudflare adds the price to your bill every month until you delete the database, even if nobody uses it. The installer shows the price and asks before it creates anything.

**Using your own MySQL server.** The installer asks for the server address, port, database name, username and password. If someone else runs the server, ask them for these. You need MySQL 8 or newer and an empty database only for Blasto. MariaDB does not work. For Cloudflare, the server also needs a public address and encrypted connections (TLS). The installer tests the connection and tells you what to correct.

### 5. Install

Choose **Install** and keep the window open. At the end you see the address of each app and one sign-in for them. Save the password in your password manager.

**Command Center** needs your own domain. If only this computer uses Blasto, Command Center is installed, but you cannot sign in to it yet.

If something stops, read the message and choose **Try again**. The installer continues where it stopped.

## Use Docker

Each product has its own image. The guide next to it has the current commands and settings.

| Product | Image | Guide |
| --- | --- | --- |
| Blasto Core | `ghcr.io/blastoinc/core` | [Guide](https://github.com/blastoinc/core/blob/main/docs/self-hosting.md) |
| Blasto Vibe | `ghcr.io/blastoinc/vibe` | [Guide](https://github.com/blastoinc/vibe/blob/main/docs/self-hosting.md) |
| Blasto Bots | `ghcr.io/blastoinc/bots` | [Guide](https://github.com/blastoinc/bots/blob/main/docs/self-hosting.md) |
| Blasto Pulse | `ghcr.io/blastoinc/pulse` | [Guide](https://github.com/blastoinc/pulse/blob/main/docs/self-hosting.md) |
| Command Center | `ghcr.io/blastoinc/command-center` | [Guide](https://github.com/blastoinc/command-center/blob/main/docs/self-hosting.md) |

Start with Blasto Core, because the other apps connect to it. You need no sign-in to download an image.

## Use Cloudflare

The easiest way is the [installer app](#use-the-installer-app): choose **Cloudflare** when it asks where Blasto runs. Your domain must already be active in your Cloudflare account. Cloudflare may charge you for what you use there.

## Add computers with Blasto Node

Blasto Node installs compute and the AI worker on a computer, so Blasto can run jobs there. Install it on each computer you want to use. Download it from [blasto.dev/download](https://blasto.dev/download/#node-desktop), then [open the Node setup instructions](https://blasto.dev/node/#add-machine). Run Node as a desktop app or from the command line, and sign in to your own Blasto Core through your browser.

## Check a download

Every release on GitHub has a `SHA256SUMS` file and its signature, `SHA256SUMS.asc`. [blasto.dev/download](https://blasto.dev/download/) shows the fingerprint of the release key and the commands that check a download on Linux.

## Get new versions

The apps look on GitHub for a new version when you ask them to. To hear about new versions, follow [the updates feed](https://blasto.dev/updates/feed.xml) in a feed reader, or choose **Watch**, then **Custom**, then **Releases** on a [Blasto repository](https://github.com/blastoinc). Blasto does not ask for your email address.

## Get help

Each Blasto product has guides for your version under Help & Docs. [Report a problem or ask for a feature](https://github.com/blastoinc/bugs) on GitHub, or see [other ways to reach Blasto Inc](https://blasto.dev/contact/).
