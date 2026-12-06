# ServiceDesk — Quality Bar

Standing rules + proven-good list + regression gate. No fix or update ships unless the
regression gate is green. Phone-only items are marked as phone tests, never claimed verified.

## Standing rules (user-set)

- **3-step UI** (Dec 1, 2026): simple 3-step process UI, each step with its own background
  image and interactive animation, plus a sample image/video showing how it works.
  Mobile-fit at 390px (no overflow), swipe-enabled navigation, less clutter, short crisp
  screens with few words, visuals explain instead of paragraphs, clear Next options.
- **User testing** (Nov 29, 2026): for ANY new feature, perform user testing to verify it
  pulls the right values and works as intended, then apply fixes for anything found.
  Live browser verification of every new feature is part of the job, not optional.
- **UAT as a user** (Dec 4, 2026): every build and every fix round gets a user-perspective
  acceptance test (live browser tap-through of the real flows, as the user would do them,
  plus his phone test) before it is called done. A green suite alone is never the proof.
- **Regression gate** (Dec 3, 2026): new fixes must never compromise the basics — a
  regression suite runs after each fix or update to hold the good aspects, and no
  fix/update ships unless it is green.
- **Always free** (Dec 4, 2026): free model tiers only, no paid keys, no spending, no
  capped free minutes, no paywall. If a model or feature is paid-only, skip it.
- **Seamless switching** (Dec 4, 2026): when one model/engine falters, the fallback must
  engage seamlessly with no dropped turns or gaps. Applies to every new build too.
- **Honesty**: the call queue is an in-app simulation for handling and training — no real
  phone lines in v1. The app says so plainly in its demo banner; never imply real calls.
- **Quality benchmark — DocketCA "Matter financial intelligence" dashboard** (Dec 5, 2026):
  the bar for every screen, dashboard, report and transition in this app, not just the
  dashboard. Clean typography and hierarchy, generous spacing, restrained colour (one
  accent + muted neutrals; colour is never the only signal — every state also has text),
  a visible value on every bar/segment (count AND its share of the total, with units),
  every label fully legible at 390px (no truncated labels, no dropped labels, no clipped
  pills, no mid-number/mid-value line breaks — phone numbers and durations stay whole),
  every figure computed live from the underlying data (never hard-coded showcase numbers
  — including the tour's "Today so far" sample), smooth transitions between screens and
  states (fade/slide, respecting prefers-reduced-motion), and no horizontal overflow at
  390px. Source: `~/workspace/docketca/DOCKETCA-MATTER-PAGE-REVIEW.md` and
  `~/workspace/docketca/DOCKETCA-FINANCIAL-INTELLIGENCE.md`. Audit each screen against
  it with the repo's Playwright harness (390px + desktop screenshots, overflow scan).

## Proven-good list (each item is covered by the regression suite)

1. Tour: 3 steps (Take the call / Work it / Resolve & track), each with its own local photo,
   animation, and a sample card. Next/Back/dots work; swipe works with pointer AND touch;
   tour-seen persists across reloads.
2. Dashboard seed numbers are exact: 6 open tickets, 1 SLA breached, 1 at risk, 3 calls
   waiting, 3/5 agents online, 2 resolved today.
3. SLA targets by priority: Urgent 30m/4h, High 1h/8h, Medium 4h/24h, Low 8h/72h
   (response/resolution). Breached / at-risk (<25% left) / ok computed live; first reply
   marks the response SLA met.
4. Ticket intake: name, contact, channel (Call/Email/Chat), category, priority, description.
   Creating a ticket raises the open count by 1 and opens its detail.
5. Status flow New → In progress → Waiting on customer → Resolved → Closed. Resolving
   stamps resolvedAt and raises "resolved today"; reopening clears it; closing keeps it.
6. Canned responses insert into the reply box with the customer's first name; sending a
   reply stores it and marks first response.
7. Internal notes are stored separately from replies and never shown as replies.
8. Assigning a ticket updates that agent's open-ticket count.
9. Call queue: simulated calls arrive (button + 2-minute auto timer); Answer opens the
   call sheet with a live timer; Create ticket from the call prefills caller/phone and
   links the new ticket; End call with a disposition saves to history; resolving a linked
   ticket on a Resolved disposition closes the loop. Answering moves the caller out of
   the waiting queue at once — the waiting count (dashboard, nav badge, home preview,
   queue header) drops on answer, not only on save, and the caller shows under
   "On call now".
10. Agents: changing a status updates the dashboard online count immediately.
11. Filters: status chips, priority chips, and search filter the ticket list correctly.
12. Two-tap Reset demo restores the exact seed (6 open, 3 waiting, 2 resolved today) and
    shows the tour again (fresh demo). The first tap arms only and changes nothing. The
    arm never expires on its own — the second tap always fires the reset, even minutes
    later (the old 4s auto-disarm expired silently while the user was reading, so the
    confirm needed a third tap). A reset refreshes an open detail view in place: the
    detail stays open and re-renders from the re-seeded state immediately (incident,
    change, or ticket) — no stale status behind the tour, no navigation away; nav badges
    refresh at the same time. (Dec 6, 2026 fix: the reset branch re-seeded state but
    never re-rendered, so an approved CHG-3001 detail kept showing "Approved".)
13. No horizontal overflow at 390px (scrollWidth == 390).
14. No sign-in, no payment, no backend — localStorage only, $0.
15. Swipe: unified Pointer Events (touch + mouse); drags starting on a form control do not
    navigate; a drag-end click is suppressed only by position (>30px from pointerdown), so
    real taps always work.
16. Sheets stack correctly: the new-ticket sheet opens above the call sheet.
17. Tour photos are local files (img/step1-3.jpg) — the app never depends on an external
    image host at runtime.
18. Demo banner states the simulation plainly on every screen.
19. Answered callers leave the waiting queue immediately (see 9): waiting count, nav
    badge, and home preview all exclude the on-call caller; the caller stays visible
    under "On call now" until the call is saved.
20. A reload mid-call returns the caller to the waiting queue (the call sheet is
    runtime-only; a stale on-call flag is cleared on load).
21. Benchmark (Dec 5, 2026): every bar shows its value and its % of the total; queue
    phone numbers and the call-sheet queued time never split across lines; the tour's
    "Today so far" sample is computed live from the desk; agent roles sit on their own
    line; screen changes animate (fade/slide) instead of cutting hard. Covered by the
    store tests (`tourTodayStats`) and the e2e checks (bar %, one-line phones, call-sheet
    meta/reason, tour sample, agent role, view transition class).
22. Incidents (Dec 5, 2026): P1–P4 priority + severity, lifecycle New → Triaged →
    In progress → Resolved → Closed, SLA by P-level (P1 15m/4h, P2 30m/8h, P3 2h/24h,
    P4 4h/72h) reusing the ticket SLA pattern, triage marks the response SLA met.
    Seed: 5 incidents — 3 open, 3 P1/P2, 2 response-breached (INC-2001 P1 outage,
    INC-2002 P2 mail delay). A ticket escalates to an incident (prefilled form, linked
    both ways, ticket timeline records it); incidents link/unlink open tickets.
23. Changes (Dec 5, 2026): types Standard / Normal / Emergency, lifecycle Requested →
    In review → Approved / Rejected → Scheduled → Implementing → Implemented →
    Reviewed / Closed, CAB approve/reject buttons while In review, risk + rollback plan
    on every change, schedule card grouping this week's scheduled changes by day.
    Seed: 6 changes — 1 awaiting approval (CHG-3001), 1 scheduled this week
    (CHG-3002). Changes link/unlink incidents and tickets.
24. Dashboard (Dec 5, 2026): open incidents + P1/P2 count, changes awaiting approval,
    changes scheduled this week — all computed live; an "Incidents & changes" card
    lists open incidents and changes awaiting CAB. Nav badges show open incidents and
    changes awaiting approval.
25. 3-step flow strips (Dec 5, 2026): incidents show Log & triage → Resolve →
    Review & close; changes show Request → Approve & schedule → Implement & review;
    the current step is highlighted from the item's status on list and detail.
26. Migration (Dec 5, 2026): a browser saved before incidents/changes existed keeps
    its tickets and gains the seeded incidents/changes on load — nothing is lost.

## Regression gate

```sh
node tests/store.test.mjs   # store unit tests (pure logic, exact numbers)
node tests/e2e.spec.mjs     # Playwright, headless Chromium, 390px, real flows
```

Both must exit 0. No deploy, no "done", unless green.

## Phone-only items (phone test, never claimed verified)

- Real finger swipe between views on a phone (mouse/pointer + CDP touch are covered by the suite).
- 390px rendering on a real device (headless 390px is covered by the suite).
- Call-sheet flow with a real thumb (tap targets, sheet stacking).
- Incident and change flows with a real thumb (new-incident / new-change sheets,
  stepper taps, link selects, CAB approve/reject).
