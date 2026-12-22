# Kryje Studio

A small tool for making example content for [Kryje](https://kryje.com): Albanian clients, masters, service requests and offers. You generate a batch, read and correct it, approve what is good, and put it in a queue.

Studio runs only on your own computer. **It cannot publish to Kryje yet.** See [What works and what does not](#what-works-and-what-does-not).

## Run it

You need [Node.js](https://nodejs.org) 22.13 or newer (choose the LTS version) and [Git](https://git-scm.com). The commands are the same on Windows, macOS and Linux.

```bash
git clone https://github.com/AntonGjoka-coder/kryjestudio.git
cd kryjestudio
npm install
npm start
```

Open <http://localhost:4310>. Press `Ctrl+C` in the terminal to stop.

To update later, stop Studio and run `git pull`, `npm install` and `npm start`.

| Problem | What to do |
|---|---|
| `node` or `npm` is not recognised | Install Node.js, then open a new terminal. |
| `Port 4310 is already in use` | Studio is already running in another terminal, or set another `PORT` in `.env`. |
| `No such built-in module: node:sqlite` | Your Node.js is too old. `node --version` must show 22.13 or newer. |

## First steps

1. **Generate**: press *Generate everything*. You get 30 clients, 15 masters, 60 requests and their offers in about a second. Choose amounts, towns and trades if you want.
2. **Review**: open a record, then *Approve*, *Reject*, *Edit* or draw a new name or text. `A` approves, `R` rejects, `J` and `K` move down and up. *Approve with offers and people* approves a request together with its client, offers and masters. *Approve all* applies to everything that matches the filters.
3. **Queue**: add the approved records. A request joins only when its client is approved, and an offer only when its master and request are approved. You can see what would be sent and download it as JSON.
4. **Batches**: delete one batch, several, all, or the expired ones. Studio always asks first and keeps a log. Expired batches are only marked; nothing is deleted by itself.

One batch can hold 3,000 clients, 2,000 masters and 5,000 requests with up to 5 offers each.

## Texts written by Claude

Studio has its own Albanian texts, so it works without Claude. To add new ones, open **Claude texts**:

- **Without a key:** choose trades, press *Copy prompt*, paste it into a chat with Claude, and paste the answer back.
- **With a key:** create an API key in the [Claude Console](https://platform.claude.com), copy `.env.example` to `.env`, fill in `ANTHROPIC_API_KEY`, and restart Studio. *Ask Claude* then does it in one step. The Claude API is billed by use. The default model, `claude-opus-5-6`, needs 30-day data retention on your Anthropic account.

Studio skips texts that contain phone numbers, emails, links, or words such as "demo" and "test". The next batch uses the new texts first. Notes you write under **Research** go into every prompt.

## Photos

The library starts empty. Under **Photos**, add JPG, PNG or WebP files up to 5 MB, with the trade they show, where they come from and their licence. Each photo is used on one record only. Without photos, requests are text only and people show initials.

Use only photos you may publish. Do not take photos from private Facebook or Instagram posts.

## Connect to the Kryje API

Generating and reviewing need no connection. Under **Settings**:

- **API address**: `https://kryje.com` at first. A Kryje API on your own computer is usually `http://localhost:5091`.
- **Access token**: paste one or sign in with a Kryje account. It stays in memory and is forgotten when Studio stops. You can set `KRYJE_API_TOKEN` in `.env` instead.
- **API description**: the API explorer needs the file `kryje-api.json`. It is not in this repository, because the repository is public and the Kryje API code is private. Load the file here. It then stays in your `data` folder. A Kryje API running in development can also supply its specification with *Read the specification from this API*, but without the access levels.

Studio only reads from the live site. The explorer can send changes only to a development API: an address on your computer or local network, or a host you name in `KRYJE_TEST_HOSTS`.

## What works and what does not

| Part | State |
|---|---|
| Generating people, requests and offers | Works |
| Review, editing, filters, approval, batches | Works |
| Photo library | Works, with photos you add |
| Claude texts by copy and paste | Works |
| Claude texts with an API key | Built and tested with stand-in answers. Not yet run against the real Claude API |
| API explorer, sign-in, categories | Works, after you load the API description |
| Queue, preview and JSON download | Works |
| **Publishing to Kryje** | **Locked.** The Kryje API has no endpoint yet that keeps a generated batch apart from real users. The live site also needs the owner's explicit approval |
| Deleting published batches | Not available, for the same reason |

About the content:

- Prices are Claude's estimates, not market research. Check them as you review.
- People have no phone numbers, because a random number can belong to someone.
- Emails end in `kryje-studio.invalid`, an address that can never receive mail.
- Studio never writes ratings, reviews or claims that a master is verified.

## Your data

Everything is in the `data` folder: `studio.db`, your photos and the API description. Copy the folder to back it up. To start over, stop Studio and delete it. `data` and `.env` are never committed.

Studio has no login. It accepts connections only from the computer it runs on, so do not put it on a server.

## Development

```bash
npm test
```

There is no build step. `src/server.js` lists all routes, `src/generate.js` makes the batches, `src/content/` holds the Albanian names and texts, `src/queue.js` holds the queue and the publishing lock, and `public/` is the interface.
