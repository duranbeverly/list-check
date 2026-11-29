# List Check

**[Try List Check](https://duranbeverly.github.io/list-check/)** · no sign-up, and the sample list is made of fake people.

List Check makes a member list safe to text. It finds bad phone numbers, duplicate people, and people who opted out, then gives you a clean list to import.

| Light mode | Dark mode |
|---|---|
| ![List Check in light mode](./e2e/visual.spec.ts-snapshots/step-one-light.png) | ![List Check in dark mode](./e2e/visual.spec.ts-snapshots/step-one-dark.png) |

**[Watch the 2-minute demo](https://www.loom.com/share/df035709d48c45869327055687bf8f57)**

## The problem

Member lists come from many places: sign-in sheets, event RSVPs, Action Network exports, spreadsheets passed between people. Before a text goes out, someone has to catch the numbers that won't work, the people listed twice, and above all the people who said STOP.

Opt-outs are the hard part, because they don't travel between tools. Someone who unsubscribed in Action Network can show up again in a list exported from somewhere else. Texting them anyway breaks their trust and can break texting rules.

List Check does those checks in a couple of minutes, in the browser, without the list ever leaving the computer.

## What it does

Choose a CSV or try the sample list. List Check checks phone numbers, duplicate contacts, and opt-outs, then sorts everyone into three groups you can download:

- **Ready:** safe to import. There's also a **For Solidarity Tech** download with just First Name, Last Name, Phone Number, and Email.
- **To review:** something needs a person's judgment, with a plain note saying what was found and what to do.
- **Opted out:** kept out of texts, with the reason.

If List Check doesn't recognize the opt-out column, it stops and asks before showing results. You choose the right column or confirm that the list has no opt-outs. Opt-out values it doesn't recognize go to review instead of being guessed.

The review table groups shared email and phone findings, and shows the rows, people, value, what was found, and what to do next.

## What it doesn't do

- It doesn't merge or remove people from your list.
- It doesn't upload your CSV or send it to a server.
- It doesn't connect to your texting platform or any account. The Action Network check below only downloads opt-outs. It never sends your list anywhere.

## How it works

```text
CSV file → decode text → parse rows → map columns → confirm opt-outs if needed
         → check people (and match Action Network opt-outs, if turned on)
         → ready / review / opted-out groups → download CSVs
```

The list is read and checked in a Web Worker in your browser, which keeps the page responsive on big lists. Downloads are created on your device.

## Action Network opt-outs

The live site also blocks anyone who opted out of texts in Action Network.

```text
Action Network API ──every 15 min──▶ opt-out server ──hashes only──▶ List Check in your browser
                                    (stores SHA-256 of               (hashes each number on the list
                                     opted-out numbers)               and matches locally)
```

- **How it stays private:** a small companion server syncs opted-out people from Action Network's API and stores only SHA-256 hashes of their phone numbers. List Check downloads the hashes and matches them in the browser. Your list never leaves your computer, and the server never sees it.
- **What staff see:** a status line that says how fresh the opt-outs are (Up to date, Out of date, or Not checked), a **Request a sync** button when they're not fresh, and an "Opted out by source" line showing how many people Action Network blocked and how many the file did.
- **When the data can't be trusted:** if the last sync failed, it's more than three days old, or the server can't be reached, the ready downloads wait until you type CONTINUE. That way nobody sends a list by accident without current opt-outs. When the server can't be reached, the results also say that only your file was used.
- **Results left open too long:** opt-outs are downloaded fresh every time a list is checked. If results sit for more than an hour, for example in a tab left open overnight, the status changes to Out of date and the ready downloads lock until you check the file again or type CONTINUE.
- **Shared numbers:** if anyone on a number opted out, everyone on that number is kept out of texts, same as opt-outs in the file.

**The server:** it's a separate small Node service built on Node's own HTTP module, with no framework. It follows Action Network's documented API (OSDI v2): it pages through people modified since the last sync, stays under the rate limit, retries with backoff, and allows only one sync at a time. The live demo runs against a built-in mock of that API with 83 fake people, because it doesn't have a real Action Network API key yet.

**Turning it on:** build with `VITE_OPTOUT_API_URL=https://your-server.example`. The Content Security Policy then allows that one extra origin. Without it, List Check makes no extra requests and works on the file alone.

## What's tested, and what isn't

**Tested**

- **List checks:** unit, property-based (fast-check), CSV fixture, and golden-file tests for phone cleanup, duplicates, opt-out values, and CSV safety (`npm test`).
- **In real browsers:** Playwright in Chromium, Firefox, and WebKit against the production build. This covers privacy (no other hosts contacted, no data posted), file formats and encodings, downloads, opt-out decisions, keyboard use, axe accessibility checks, phone widths, dark mode, and lists up to 100,000 people (`npm run test:e2e`).
- **Action Network matching in the browser:** unit tests check that the hashes match the server's, that opted-out people move to Opted out with a plain reason, that nothing is requested when the check is off, that an unreachable server falls back to the file, the freshness labels, the CONTINUE gate, the one-hour limit on results, and the Solidarity Tech file.
- **The opt-out server:** its own tests cover the API client (paging, rate limits, Retry-After, backoff), the sync (cursor, overlap window, one run at a time, failures), the routes (secret check, ETag and gzip, request-sync cooldown), and the Postgres store. They run in CI with a real Postgres database and a secret scan.
- GitHub Actions runs the tests on every change, and the site only deploys if they pass.

**Not tested yet**

- **A real Action Network account.** The sync is tested against a mock built from Action Network's API documentation, not live data. That's the next step once API access comes through.
- **The Action Network screens in the browser tests.** The browser tests run with the check turned off. Its screens are covered by unit tests and were checked by hand on the live site.
- **A real Solidarity Tech import.** The file's columns are tested, but it hasn't been imported into a Solidarity Tech account.

## Privacy

Checking a file and creating downloads happen in your browser. The app does not send list contents anywhere, and its Content Security Policy only allows connections to this site (plus the opt-out server, when that's turned on). The privacy browser test checks this.

## Decisions

- Shared phone groups need human review. A text to a shared number can reach more than one person, so someone should confirm who will receive it.
- If anyone sharing a phone number opts out, the whole number is treated as opted out. A STOP applies to the number, so no one sharing it should be texted.
- Subscription-status columns treat values such as `unsubscribed` and `stopped` as opted out, and `subscribed` and `active` as not opted out. Unfamiliar values need review.
- Duplicate groups are flags only. The tool never merges people.
- Downloads add an apostrophe in front of formula-like values in original columns and notes, so spreadsheets don't run them. The cleaned `phone_clean` column is left as is so it imports cleanly.
- Downloads include a UTF-8 byte order mark so Excel shows accented names correctly. The Solidarity Tech file leaves it out.

## Limits

Files are limited to 50 MB and 500,000 rows. The app is tested with lists of up to 100,000 people. Split bigger lists into smaller files.

## Design and voice

List Check is meant to feel calm, clear, and helpful. It talks about people, not records, and explains what to do next without blaming anyone.

It uses a contrast-checked palette, Atkinson Hyperlegible type, and accessibility patterns inspired by GOV.UK, including clear focus handling when a new step appears. See [BRAND.md](./BRAND.md) for the palette, type, icons, spacing, shape, and motion rules.

## Run locally

```sh
npm ci
npm run dev
npm test
npm run test:e2e
```

Install the Playwright browsers if needed:

```sh
npx playwright install chromium firefox webkit
```

Scaffolded with [Vite](https://vite.dev/).
