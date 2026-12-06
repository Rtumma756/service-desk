// ServiceDesk end-to-end regression — Playwright, headless Chromium, 390px viewport.
// Serves the app locally, drives the real flows, asserts the numbers move.
// Run: node tests/e2e.spec.mjs  (exit 0 = green; needs `npm i -D playwright`)
import http from 'node:http';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 8933;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png' };
// LIVE_URL env: run the same suite against a deployed URL instead of localhost.
const LIVE_URL = process.env.LIVE_URL || null;

const server = LIVE_URL ? null : http.createServer((req, res) => {
  const p = path.join(DIR, req.url === '/' ? 'index.html' : decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(DIR) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

let failures = 0;
function check(name, ok, extra = '') {
  console.log((ok ? '  PASS ' : '  FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!ok) failures++;
}

/* Real touch swipe via CDP — generates genuine touch -> pointer events. */
async function touchSwipe(pg, x0, y0, x1, y1) {
  const cdp = await pg.context().newCDPSession(pg);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps, id: 1 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function mouseSwipe(pg, x0, y0, x1, y1) {
  await pg.mouse.move(x0, y0);
  await pg.mouse.down();
  await pg.mouse.move(x1, y1, { steps: 10 });
  await pg.mouse.up();
}

const RELAY_PORT = 3129;
function waitForPort(port, tries = 20) {
  return new Promise((resolve) => {
    let n = 0;
    const tick = () => {
      const s = net.connect(port, '127.0.0.1');
      s.on('connect', () => { s.end(); resolve(true); });
      s.on('error', () => { if (++n >= tries) resolve(false); else setTimeout(tick, 500); });
    };
    tick();
  });
}
// Live https runs go through the VM egress proxy via the local CONNECT relay
// (tests/proxy-relay.mjs), which injects the proxy auth itself. Chromium's own
// proxy-auth handling fails against this proxy (ERR_TUNNEL_CONNECTION_FAILED).
async function startRelay() {
  if (await waitForPort(RELAY_PORT, 2)) return null;
  const proc = spawn(process.execPath, [path.join(DIR, 'tests', 'proxy-relay.mjs')], { stdio: 'ignore' });
  proc.on('error', () => undefined);
  return (await waitForPort(RELAY_PORT)) ? proc : null;
}

if (server) await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
let relayProc = null;
const contextOpts = { viewport: { width: 390, height: 844 } };
if (LIVE_URL && LIVE_URL.startsWith('https://')) {
  relayProc = await startRelay();
  if (relayProc || (await waitForPort(RELAY_PORT, 2))) {
    contextOpts.proxy = { server: `http://127.0.0.1:${RELAY_PORT}` };
  } else {
    console.log('WARN: proxy relay unavailable; live run may fail to reach the site');
  }
  // The egress proxy terminates TLS with its own CA, which Playwright's
  // bundled Chromium does not trust (ERR_CERT_AUTHORITY_INVALID). The site
  // itself serves a valid Vercel cert (verified via curl); ignore the error
  // in the test browser only.
  contextOpts.ignoreHTTPSErrors = true;
}
const browser = await chromium.launch();
const ctx = await browser.newContext(contextOpts);
const page = await ctx.newPage();
page.on('pageerror', (e) => { console.log('  PAGEERROR ' + e.message); failures++; });
page.on('console', (m) => { if (m.type() === 'error') { console.log('  CONSOLE-ERROR ' + m.text()); failures++; } });

try {
  await page.goto(LIVE_URL || `http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });

  // 1. Tour renders: 3 steps, each with its own photo + sample
  check('tour step 1 shows', await page.locator('#tour-title', { hasText: 'Take the call' }).isVisible());
  check('tour sample renders', await page.locator('#tour-sample', { hasText: 'Ravi Patel' }).isVisible());
  await mouseSwipe(page, 300, 400, 180, 400);
  check('pointer swipe tour 1 -> 2', await page.locator('#tour-title', { hasText: 'Work it' }).isVisible());
  await touchSwipe(page, 300, 400, 180, 400);
  check('touch swipe tour 2 -> 3', await page.locator('#tour-title', { hasText: 'Resolve it' }).isVisible());
  // Benchmark: tour step-3 sample figures are computed live from the desk,
  // never hard-coded showcase numbers.
  check('tour step 3 sample shows live desk figures', (await page.locator('#tour-sample').textContent()).includes('6 open · 1 at risk · 1 breached · 3 calls waiting'));
  check('tour step 3 sample resolved today is live', (await page.locator('#tour-sample').textContent()).includes('Resolved today 2'));
  await page.locator('#tour-next').click(); // "Open the desk"
  check('tour closes after step 3', await page.locator('#tour').isHidden());

  // 1b. Tour-seen persists: reload lands on the dashboard, not the tour
  await page.reload({ waitUntil: 'networkidle' });
  check('reload lands on dashboard', await page.locator('[data-testid="open-count"]').isVisible());
  check('tour does not reappear after reload', await page.locator('#tour').isHidden());

  // 2. Dashboard seed numbers are exact
  check('open tickets 6', (await page.locator('[data-testid="open-count"]').textContent()) === '6');
  check('SLA breached 1', (await page.locator('[data-testid="breached-count"]').textContent()) === '1');
  check('SLA at risk 1', (await page.locator('[data-testid="atrisk-count"]').textContent()) === '1');
  check('calls waiting 3', (await page.locator('[data-testid="calls-waiting"]').textContent()) === '3');
  check('agents online 3 / 5', (await page.locator('[data-testid="agents-online"]').textContent()) === '3 / 5');
  check('resolved today 2', (await page.locator('[data-testid="resolved-today"]').textContent()) === '2');
  check('demo banner states simulation plainly', await page.locator('.demo-banner', { hasText: 'simulation' }).isVisible());
  // Benchmark: every bar shows its value AND its share of the total.
  const barPcts = await page.locator('.bar-pct').allTextContents();
  check('status bars show % of open (50/33/17)', barPcts.join(',') === '50%,33%,17%', barPcts.join(','));
  // Benchmark: screen changes animate (fade/slide), not a hard cut.
  check('view carries the transition class after render', await page.locator('#view.view-in').count() === 1);

  // 3. No horizontal overflow at 390px
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  check('no horizontal overflow at 390px', sw <= 390, 'scrollWidth=' + sw);

  // 4. Swipe between views — pointer (mouse) and touch
  await mouseSwipe(page, 300, 400, 180, 400);
  check('pointer swipe home -> tickets', await page.locator('h2', { hasText: 'Tickets' }).isVisible());
  await touchSwipe(page, 300, 400, 180, 400);
  check('touch swipe tickets -> queue', await page.locator('h2', { hasText: 'Call queue' }).isVisible());
  await mouseSwipe(page, 180, 400, 300, 400);
  check('pointer swipe queue -> tickets', await page.locator('h2', { hasText: 'Tickets' }).isVisible());

  // 5. Create a ticket -> open count 7, detail opens
  await page.locator('[data-action="open-new"]').first().click();
  await page.locator('#form-new [name="customer"]').fill('Test Person');
  await page.locator('#form-new [name="contact"]').fill('test@example.com');
  await page.locator('#form-new [name="description"]').fill('Test issue from e2e');
  await page.locator('#form-new button[type="submit"]').click();
  check('new ticket detail opens (T-1010)', await page.locator('h2', { hasText: 'T-1010' }).isVisible());
  await page.locator('[data-action="goto"][data-view="home"]').click();
  check('open count 7 after create', (await page.locator('[data-testid="open-count"]').textContent()) === '7');

  // 6. Move it through statuses: New -> In progress -> Resolved; dashboard moves
  await page.locator('[data-action="goto"][data-view="tickets"]').click();
  await page.locator('[data-action="open-ticket"][data-id="T-1010"]').click();
  await page.locator('[data-action="set-status"][data-value="In progress"]').click();
  check('status In progress shown', await page.locator('.pill.Inprogress', { hasText: 'In progress' }).first().isVisible());
  await page.locator('[data-action="set-status"][data-value="Resolved"]').click();
  check('status Resolved shown', await page.locator('.pill.Resolved', { hasText: 'Resolved' }).first().isVisible());
  await page.locator('[data-action="goto"][data-view="home"]').click();
  check('open count back to 6 after resolve', (await page.locator('[data-testid="open-count"]').textContent()) === '6');
  check('resolved today 3 after resolve', (await page.locator('[data-testid="resolved-today"]').textContent()) === '3');

  // 7. Canned response inserts into the reply box
  await page.locator('[data-action="goto"][data-view="tickets"]').click();
  await page.locator('[data-action="open-ticket"][data-id="T-1001"]').click();
  await page.locator('[data-action="insert-canned"][data-id="c1"]').click();
  const replyVal = await page.locator('#reply-box').inputValue();
  check('canned greeting inserted with name', replyVal.includes('Hi Sarah'), replyVal.slice(0, 40));
  await page.locator('#reply-box').fill('Looking into the double charge now.');
  await page.locator('[data-action="send-reply"][data-id="T-1001"]').click();
  check('reply appears on ticket', await page.locator('.reply', { hasText: 'Looking into the double charge' }).isVisible());
  check('first response clears the breached chip', (await page.locator('.sla', { hasText: 'Resp answered' }).count()) >= 1);

  // 8. Internal note (separate from replies)
  await page.locator('#note-box').fill('VIP customer — prioritise.');
  await page.locator('[data-action="add-note"][data-id="T-1001"]').click();
  check('note appears', await page.locator('.note', { hasText: 'VIP customer' }).isVisible());

  // 9. Assign to an agent
  await page.locator('[data-input="assign"]').selectOption('Jordan Lee');
  check('assign shows Jordan Lee', await page.locator('dd', { hasText: 'Jordan Lee' }).first().isVisible());

  // 10. Call queue: simulate a call, answer it, end it with a disposition
  await page.locator('[data-action="goto"][data-view="queue"]').click();
  check('queue shows 3 waiting', (await page.locator('[data-testid="queue-count"]').textContent()).includes('3 waiting'));
  // Benchmark: a phone number never splits across lines mid-number.
  const phoneRects = await page.evaluate(() => [...document.querySelectorAll('.call-card .nowrap')].map((el) => el.getClientRects().length));
  check('queue phone numbers render on one line each', phoneRects.length === 3 && phoneRects.every((n) => n === 1), JSON.stringify(phoneRects));
  await page.locator('[data-action="simulate-call"]').click();
  check('queue shows 4 waiting after simulate', (await page.locator('[data-testid="queue-count"]').textContent()).includes('4 waiting'));
  await page.locator('[data-action="answer-call"]').first().click();
  check('call sheet opens', await page.locator('#sheet-call').isVisible());
  // Benchmark: call-sheet header shows the phone on its own line, and the
  // queued duration never splits ("2m 18s" stays whole).
  check('call sheet meta is the phone only', (await page.locator('#call-meta').textContent()).trim() === '+1 (416) 555-0132');
  check('call sheet reason keeps the queued time whole', await page.locator('#call-reason .nowrap', { hasText: 'queued' }).isVisible());
  check('waiting drops to 3 immediately on answer (not only on save)', (await page.locator('[data-testid="queue-count"]').textContent()).includes('3 waiting'));
  check('answered caller leaves the waiting list', (await page.locator('[data-testid="queue-list"] .call-card', { hasText: 'Ravi Patel' }).count()) === 0);
  check('answered caller shows as on call now', await page.locator('[data-testid="oncall-now"]', { hasText: 'Ravi Patel' }).isVisible());
  check('call timer ticks', await page.locator('#call-timer').isVisible());
  await page.waitForTimeout(3000);
  const timerText = (await page.locator('#call-timer').textContent()).trim();
  // Window is 0:02–0:05 (not 0:02–0:03): on the live path the locator checks
  // between opening the sheet and this read take ~1s, so the timer — which
  // counts up correctly — legitimately reads 0:04. The intent is "counts up".
  check('call timer counts up (0:02–0:05)', /^0:0[2-5]$/.test(timerText), timerText);
  await page.locator('[data-action="call-create-ticket"]').click();
  check('new-ticket sheet prefilled from call', (await page.locator('#form-new [name="customer"]').inputValue()) === 'Ravi Patel');
  await page.locator('#form-new [name="description"]').fill('Billing question — discussed on the call.');
  await page.locator('#form-new button[type="submit"]').click();
  check('call linked to new ticket', await page.locator('#call-linked', { hasText: 'T-1011' }).isVisible());
  await page.locator('[data-action="call-end"]').click();
  await page.locator('[data-action="call-save"]').click();
  check('call sheet closes after save', await page.locator('#sheet-call').isHidden());
  await page.locator('[data-action="goto"][data-view="queue"]').click();
  check('queue back to 3 waiting after call saved', (await page.locator('[data-testid="queue-count"]').textContent()).includes('3 waiting'));
  check('history shows the saved call', await page.locator('.card', { hasText: 'Ravi Patel' }).first().isVisible());
  // Intended behaviour — keep: a Resolved disposition resolves the linked ticket.
  await page.locator('[data-action="goto"][data-view="home"]').click();
  check('resolved today 4 after Resolved call saves linked ticket', (await page.locator('[data-testid="resolved-today"]').textContent()) === '4');
  await page.locator('[data-action="goto"][data-view="tickets"]').click();
  await page.locator('[data-action="open-ticket"][data-id="T-1011"]').click();
  check('linked ticket T-1011 shows Resolved', await page.locator('.pill.Resolved', { hasText: 'Resolved' }).first().isVisible());

  // 11. Agents: change a status, dashboard online count moves
  await page.locator('[data-action="goto"][data-view="agents"]').click();
  // Benchmark: the role sits on its own line under the name, never split
  // mid-phrase ("Senior / agent").
  check('agent role is its own line', (await page.locator('.agent', { hasText: 'Maya Chen' }).locator('.muted.small').first().textContent()).trim() === 'Senior agent');
  await page.locator('[data-input="agent-status"][data-id="a4"]').selectOption('Available');
  await page.locator('[data-action="goto"][data-view="home"]').click();
  check('agents online 4 / 5 after Sam Available', (await page.locator('[data-testid="agents-online"]').textContent()) === '4 / 5');

  // 12. Filters: status filter + search
  await page.locator('[data-action="goto"][data-view="tickets"]').click();
  await page.locator('[data-action="filter-status"][data-value="New"]').click();
  check('New filter shows 3 tickets', (await page.locator('[data-testid="tickets-count"]').textContent()) === '(3)');
  await page.locator('[data-input="ticket-q"]').fill('checkout');
  check('search checkout -> 1 result', (await page.locator('[data-testid="tickets-list"] .item').count()) === 1);

  // 13. Two-tap Reset demo restores the exact seed
  await page.locator('[data-action="goto"][data-view="home"]').click();
  await page.locator('[data-action="reset-demo"]').click();
  check('first tap arms only (open still 6)', (await page.locator('[data-testid="open-count"]').textContent()) === '6');
  await page.locator('[data-action="reset-demo"]').click();
  await page.waitForTimeout(300);
  check('after reset, tour shows again (fresh demo)', await page.locator('#tour').isVisible());
  await page.locator('#tour-open').click();
  check('open count back to 6 after reset', (await page.locator('[data-testid="open-count"]').textContent()) === '6');
  check('calls waiting back to 3 after reset', (await page.locator('[data-testid="calls-waiting"]').textContent()) === '3');
  check('resolved today back to 2 after reset', (await page.locator('[data-testid="resolved-today"]').textContent()) === '2');
  check('no horizontal overflow after reset', (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);

  // 14. Reset arm never expires: arm, wait past the old 4s auto-disarm window,
  // second tap must still fire the reset (bug fix — the live check needed 3 taps)
  await page.locator('[data-action="reset-demo"]').click();
  check('reset arms on first tap', (await page.locator('#reset-demo').textContent()).includes('Tap again'));
  await page.waitForTimeout(5000);
  check('arm still held after 5s (no silent expiry)', (await page.locator('#reset-demo').textContent()).includes('Tap again'));
  await page.locator('[data-action="reset-demo"]').click();
  await page.waitForTimeout(300);
  check('second tap after 5s fires the reset (tour shows)', await page.locator('#tour').isVisible());
  await page.locator('#tour-open').click();
  check('seed intact after delayed reset', (await page.locator('[data-testid="open-count"]').textContent()) === '6');

  // 15. Incidents: dashboard tiles, list, detail, status flow, link, escalate
  check('dashboard open incidents 3', (await page.locator('[data-testid="incidents-open"]').textContent()) === '3');
  check('dashboard changes awaiting approval 1', (await page.locator('[data-testid="changes-awaiting"]').textContent()) === '1');
  check('dashboard changes scheduled this week 1', (await page.locator('[data-testid="changes-this-week"]').textContent()) === '1');
  await page.locator('.bottomnav [data-action="goto"][data-view="incidents"]').click();
  check('incidents list shows 5', (await page.locator('[data-testid="incidents-count"]').textContent()) === '(5)');
  check('P1 outage listed', await page.locator('[data-testid="incidents-list"]', { hasText: 'INC-2001' }).isVisible());
  check('no horizontal overflow on incidents view', (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  await page.locator('[data-action="open-incident"][data-id="INC-2001"]').click();
  check('incident detail opens (INC-2001)', await page.locator('h2', { hasText: 'INC-2001' }).isVisible());
  check('incident flow stepper shows 3 steps', (await page.locator('.stepper .step').count()) === 3);
  check('incident stepper highlights Resolve for In progress', (await page.locator('.stepper .step.on .step-t').textContent()) === 'Resolve');
  check('incident links ticket T-1006', await page.locator('.card', { hasText: 'T-1006' }).first().isVisible());
  await page.locator('[data-action="set-incident-status"][data-value="Resolved"]').click();
  check('incident status Resolved shown', await page.locator('.pill.Resolved', { hasText: 'Resolved' }).first().isVisible());
  await page.locator('[data-action="goto"][data-view="home"]').click();
  check('dashboard open incidents 2 after resolve', (await page.locator('[data-testid="incidents-open"]').textContent()) === '2');
  // Create a new incident
  await page.locator('.bottomnav [data-action="goto"][data-view="incidents"]').click();
  await page.locator('[data-action="open-new-incident"]').click();
  await page.locator('#form-incident [name="title"]').fill('Test outage from e2e');
  await page.locator('#form-incident [name="description"]').fill('Test incident created by the e2e suite.');
  await page.locator('#form-incident button[type="submit"]').click();
  check('new incident detail opens (INC-2006)', await page.locator('h2', { hasText: 'INC-2006' }).isVisible());
  // Link a ticket to it
  await page.locator('[data-action="link-incident-ticket"]').click();
  check('linked ticket shows on incident', await page.locator('.card', { hasText: 'T-1001' }).first().isVisible());
  // Escalate a ticket to an incident (clear the step-12 list filters first)
  await page.locator('[data-action="goto"][data-view="tickets"]').click();
  await page.locator('[data-action="filter-status"][data-value="All"]').click();
  await page.locator('[data-input="ticket-q"]').fill('');
  await page.locator('[data-action="open-ticket"][data-id="T-1004"]').click();
  await page.locator('[data-action="escalate-ticket"][data-id="T-1004"]').click();
  check('escalate prefills the incident form', (await page.locator('#form-incident [name="title"]').inputValue()).includes('dark mode'));
  await page.locator('#form-incident button[type="submit"]').click();
  check('escalated incident opens (INC-2007)', await page.locator('h2', { hasText: 'INC-2007' }).isVisible());
  check('escalated incident links T-1004', await page.locator('.card', { hasText: 'T-1004' }).first().isVisible());
  await page.locator('[data-action="goto"][data-view="tickets"]').click();
  await page.locator('[data-action="open-ticket"][data-id="T-1004"]').click();
  check('ticket timeline records the escalation', await page.locator('.tl', { hasText: 'Escalated to incident INC-2007' }).isVisible());

  // 16. Changes: list, schedule card, CAB approve, schedule, create, link
  await page.locator('.bottomnav [data-action="goto"][data-view="changes"]').click();
  check('changes list shows 6', (await page.locator('[data-testid="changes-count"]').textContent()) === '(6)');
  check('schedule card shows 1 this week', (await page.locator('[data-testid="changes-week-count"]').textContent()) === '(1)');
  check('no horizontal overflow on changes view', (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
  await page.locator('[data-action="open-change"][data-id="CHG-3001"]').click();
  check('change detail opens (CHG-3001)', await page.locator('h2', { hasText: 'CHG-3001' }).isVisible());
  check('change flow stepper shows 3 steps', (await page.locator('.stepper .step').count()) === 3);
  check('rollback plan shown', await page.locator('.card', { hasText: 'Restore from the pre-upgrade snapshot' }).first().isVisible());
  check('CAB approve button shown while In review', await page.locator('[data-action="cab-approve"]').isVisible());
  await page.locator('[data-action="cab-approve"]').click();
  check('change status Approved shown', await page.locator('.pill.Approved', { hasText: 'Approved' }).first().isVisible());
  await page.locator('[data-action="goto"][data-view="home"]').click();
  check('dashboard changes awaiting 0 after approve', (await page.locator('[data-testid="changes-awaiting"]').textContent()) === '0');
  // Schedule the approved change 3 days out
  await page.locator('.bottomnav [data-action="goto"][data-view="changes"]').click();
  await page.locator('[data-action="open-change"][data-id="CHG-3001"]').click();
  const schedDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  await page.locator('#schedule-date').fill(schedDate);
  await page.locator('[data-action="schedule-change"]').click();
  check('change status Scheduled shown', await page.locator('.pill.Scheduled', { hasText: 'Scheduled' }).first().isVisible());
  await page.locator('[data-action="goto"][data-view="home"]').click();
  check('dashboard changes scheduled this week 2 after scheduling', (await page.locator('[data-testid="changes-this-week"]').textContent()) === '2');
  // Create a new change
  await page.locator('.bottomnav [data-action="goto"][data-view="changes"]').click();
  await page.locator('[data-action="open-new-change"]').click();
  await page.locator('#form-change [name="title"]').fill('Test change from e2e');
  await page.locator('#form-change [name="description"]').fill('Test change created by the e2e suite.');
  await page.locator('#form-change [name="rollback"]').fill('Flag off — one click.');
  await page.locator('#form-change button[type="submit"]').click();
  check('new change detail opens (CHG-3007)', await page.locator('h2', { hasText: 'CHG-3007' }).isVisible());
  check('new change starts Requested', await page.locator('.pill.Requested', { hasText: 'Requested' }).first().isVisible());
  await page.locator('[data-action="link-change-incident"]').click();
  check('change links incident INC-2001', await page.locator('.card', { hasText: 'INC-2001' }).first().isVisible());

  // 17. Reset restores the incident/change seeds too
  await page.locator('[data-action="goto"][data-view="home"]').click();
  await page.locator('[data-action="reset-demo"]').click();
  await page.locator('[data-action="reset-demo"]').click();
  await page.waitForTimeout(300);
  await page.locator('#tour-open').click();
  check('incidents open back to 3 after reset', (await page.locator('[data-testid="incidents-open"]').textContent()) === '3');
  check('changes awaiting back to 1 after reset', (await page.locator('[data-testid="changes-awaiting"]').textContent()) === '1');
  check('changes this week back to 1 after reset', (await page.locator('[data-testid="changes-this-week"]').textContent()) === '1');
  check('no horizontal overflow after final reset', (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);

  // 18. Reset refreshes an open detail view in place (no stale status)
  // Open CHG-3001, approve it, reset while the detail is open: the detail
  // must show the seed status again without navigating away.
  await page.locator('.bottomnav [data-action="goto"][data-view="changes"]').click();
  await page.locator('[data-action="open-change"][data-id="CHG-3001"]').click();
  await page.locator('[data-action="cab-approve"]').click();
  check('change status Approved before reset', (await page.locator('#view .pill.Approved').count()) === 1);
  await page.locator('[data-action="reset-demo"]').click();
  await page.locator('[data-action="reset-demo"]').click();
  check('tour shows again after reset from detail', await page.locator('#tour').isVisible());
  check('open detail still CHG-3001 after reset (no navigation away)', (await page.locator('#view h2').textContent()) === 'CHG-3001');
  check('open detail shows seed status In review after reset', (await page.locator('#view .pill.Inreview').count()) === 1);
  check('no stale Approved pill in open detail after reset', (await page.locator('#view .pill.Approved').count()) === 0);
  check('changes badge back to 1 immediately after reset', (await page.locator('#nav-change-badge').textContent()) === '1');
  await page.locator('#tour-open').click();
  check('detail still open after tour dismissed', (await page.locator('#view h2').textContent()) === 'CHG-3001');
  check('detail still seed status after tour dismissed', (await page.locator('#view .pill.Inreview').count()) === 1);
  check('no horizontal overflow on refreshed detail', (await page.evaluate(() => document.documentElement.scrollWidth)) <= 390);
} catch (err) {
  console.log('  ERROR ' + (err && err.message));
  failures++;
} finally {
  await browser.close();
  if (server) server.close();
  if (relayProc) relayProc.kill();
}

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
