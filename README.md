# ServiceDesk — call center & service desk

One app for a small support team: the phone queue **and** ticket handling, together.
Free, no sign-in, no backend — all data lives in the browser (localStorage).

## The 3 steps

1. **Take the call / log the ticket** — answer a call from the queue or log a ticket
   (name, contact, channel, category, priority, description).
2. **Work it** — assign it, reply with a canned answer, add internal notes, move it
   through New → In progress → Waiting on customer → Resolved → Closed.
3. **Resolve & track** — SLA countdowns per ticket (response + resolution targets by
   priority), dashboard with open/at-risk/breached counts, calls waiting, agents online,
   resolved today.

## Honest note

There are **no real phone lines in v1**. The call queue is an in-app simulation for
handling and training (a new demo call arrives about every 2 minutes, or tap
"Simulate an incoming call"). Real telephony would need a paid provider, which the
always-free rule excludes. The app says this plainly in its demo banner.

## Run locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```

## Test

```sh
node tests/store.test.mjs   # store unit tests
node tests/e2e.spec.mjs     # Playwright, headless Chromium, 390px viewport
```

Both must exit 0 — see `QUALITY-BAR.md` for the regression gate.

## Deploy note

This Vercel project is **not Git-linked** — the team's GitHub integration is not
installed, so `git push` does **not** deploy it. Redeploy with
`node scripts/deploy-vercel.mjs` (uploads files via the Vercel API and creates a
production deployment). SSO protection is disabled on the project so the URL serves
publicly.
