// ServiceDesk app — call center + service desk, browser storage only.
import * as S from './store.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const VIEWS = ['home', 'tickets', 'queue', 'agents', 'incidents', 'changes'];
let state = load();
let view = 'home';
let detailId = null;
let detailKind = 'ticket'; // 'ticket' | 'incident' | 'change'
let tourStep = 0;
let filter = { status: 'All', priority: 'All', q: '' };
let incFilter = { status: 'All', priority: 'All', q: '' };
let chgFilter = { status: 'All', type: 'All', q: '' };
let activeCall = null; // { call, startedAt, linkedTicketId }
let simOn = true;

function load() {
  try {
    const raw = localStorage.getItem(S.STORE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.v === 1 && Array.isArray(s.tickets)) {
        // A reload mid-call loses the call sheet (runtime-only), so a stale
        // onCall flag would strand the caller with no way back — return them
        // to the waiting queue.
        if (Array.isArray(s.queue)) s.queue.forEach((c) => { delete c.onCall; });
        // Migrate pre-incident/change saves: seed the new sections so an
        // old browser keeps its tickets and gains the new screens.
        if (!Array.isArray(s.incidents) || !Array.isArray(s.changes)) {
          const fresh = S.seedState();
          if (!Array.isArray(s.incidents)) { s.incidents = fresh.incidents; s.nextIncidentNum = 2006; }
          if (!Array.isArray(s.changes)) { s.changes = fresh.changes; s.nextChangeNum = 3007; }
          try { localStorage.setItem(S.STORE_KEY, JSON.stringify(s)); } catch (e) {}
        }
        return s;
      }
    }
  } catch (e) { /* corrupted storage -> reseed */ }
  const s = S.seedState();
  try { localStorage.setItem(S.STORE_KEY, JSON.stringify(s)); } catch (e) {}
  return s;
}
function save() { try { localStorage.setItem(S.STORE_KEY, JSON.stringify(state)); } catch (e) {} }

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

// ---------- tour ----------
const TOUR = [
  {
    kicker: 'Step 1 · Take the call',
    title: 'Take the call, log the ticket',
    text: 'A call comes in, you answer it, and the ticket writes itself. Name, channel, priority — done in seconds.',
    img: 'img/step1.jpg',
    bg: 'linear-gradient(135deg,#0b5fff,#00b4a2)',
    anim: '<span class="anim ring">☎ Incoming — Ravi Patel · Billing question</span>',
    sample: `<div class="s-title">Ravi Patel — Billing question</div><div class="s-sub">Waiting 2m 14s · +1 (416) 555-0132</div><div class="s-row"><span class="pill ok">Answer</span><span class="pill">New ticket T-1010</span></div>`,
  },
  {
    kicker: 'Step 2 · Work it',
    title: 'Work it — assign, reply, note',
    text: 'One place for the whole job: assign it, reply with a canned answer, add a note. Nothing falls through.',
    img: 'img/step2.jpg',
    bg: 'linear-gradient(135deg,#5b2ea6,#0b5fff)',
    anim: '<span class="anim">▸ Working T-1002 — password reset</span>',
    sample: `<div class="s-title">T-1002 · Can’t reset my password</div><div class="s-sub">Maya Chen · High · In progress</div><div class="s-row"><span class="pill ok">Canned: password reset steps</span></div><div class="bar" style="margin-top:10px"><i class="slidebar" style="background:#0b5fff"></i></div>`,
  },
  {
    kicker: 'Step 3 · Resolve & track',
    title: 'Resolve it, track the SLA',
    text: 'Close the loop and see the day at a glance: what’s at risk, what’s breached, who’s free.',
    img: 'img/step3.jpg',
    bg: 'linear-gradient(135deg,#0f7b3d,#00b4a2)',
    // Sample figures are computed live from the desk (see tourTodayStats) —
    // the tour must never show hard-coded showcase numbers.
    anim: () => {
      const st = S.tourTodayStats(state, Date.now());
      return `<span class="anim float">✓ Resolved today — ${st.resolvedToday} ticket${st.resolvedToday === 1 ? '' : 's'}</span>`;
    },
    sample: () => {
      const st = S.tourTodayStats(state, Date.now());
      return `<div class="s-title">Today so far</div><div class="s-sub">${st.line}</div><div class="s-row"><span class="pill ok">Resolved today ${st.resolvedToday}</span><span class="pill breached">SLA breached ${st.breached}</span></div>`;
    },
  },
];

function showTour(step) {
  tourStep = step;
  const t = TOUR[step];
  const card = $('#tour-card');
  $('#tour-media').style.backgroundImage = `linear-gradient(180deg,rgba(0,0,0,0) 30%,rgba(0,0,0,.5)), url("${t.img}"), ${t.bg}`;
  $('#tour-media').innerHTML = typeof t.anim === 'function' ? t.anim() : t.anim;
  $('#tour-kicker').textContent = t.kicker;
  $('#tour-title').textContent = t.title;
  $('#tour-text').textContent = t.text;
  $('#tour-sample').innerHTML = typeof t.sample === 'function' ? t.sample() : t.sample;
  $('#tour-dots').innerHTML = TOUR.map((_, i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('');
  $('#tour-back').style.visibility = step === 0 ? 'hidden' : 'visible';
  $('#tour-next').textContent = step === TOUR.length - 1 ? 'Open the desk' : 'Next';
  $('#tour').hidden = false;
  card.dataset.step = String(step);
}
function closeTour() {
  try { localStorage.setItem(S.TOUR_KEY, '1'); } catch (e) {}
  $('#tour').hidden = true;
  render();
}

// ---------- swipe (unified Pointer Events; learned from the CRM/HCM fixes) ----------
function attachSwipe(el, onLeft, onRight) {
  let sx = 0, sy = 0, tracking = false, moved = false;
  el.addEventListener('pointerdown', (e) => {
    // Only form controls opt out of swipe; buttons stay swipeable (the
    // positional click filter below stops a drag turning into a tap).
    if (e.target.closest('input,select,textarea,[data-noswipe]')) return;
    sx = e.clientX; sy = e.clientY; tracking = true; moved = false;
  });
  el.addEventListener('pointermove', (e) => {
    if (!tracking) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 24 && Math.abs(dx) > Math.abs(dy) * 1.4) { moved = true; el.style.userSelect = 'none'; }
  });
  const end = (e) => {
    if (!tracking) return;
    tracking = false;
    el.style.userSelect = '';
    if (!moved) return;
    const dx = e.clientX - sx;
    if (dx < -60) onLeft();
    else if (dx > 60) onRight();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', () => { tracking = false; el.style.userSelect = ''; });
  // Positional click filter: a click is only a drag-end click when it lands
  // >30px from the pointerdown point; real taps always pass.
  let downX = 0, downY = 0;
  el.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; }, true);
  el.addEventListener('click', (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 30) { e.stopPropagation(); e.preventDefault(); }
  }, true);
}

function swipeView(dir) {
  const i = VIEWS.indexOf(view);
  const next = dir === 'left' ? Math.min(VIEWS.length - 1, i + 1) : Math.max(0, i - 1);
  if (next !== i) goto(VIEWS[next]);
}

// ---------- render ----------
function goto(v) {
  view = v; detailId = null; detailKind = 'ticket';
  render();
  window.scrollTo(0, 0);
}

function slaChip(t, kind, now) {
  const s = S.slaFor(t, now)[kind];
  if (s.state === 'met') return `<span class="sla ok" data-tick="sla" data-ticket="${t.id}" data-kind="${kind}">${kind === 'response' ? 'Resp' : 'Res'} answered</span>`;
  const label = kind === 'response' ? 'Resp' : 'Res';
  const txt = s.dueInMin >= 0 ? `${label} due in ${S.formatDue(s.dueInMin)}` : `${label} breached ${S.formatDue(s.dueInMin)} ago`;
  return `<span class="sla ${s.state}" data-tick="sla" data-ticket="${t.id}" data-kind="${kind}">${txt}</span>`;
}

function prioPill(p) { return `<span class="pill ${p}">${p}</span>`; }
function statusPill(s) { return `<span class="pill ${s.replace(/ /g, '')}">${s}</span>`; }

function render() {
  const now = Date.now();
  const stats = S.dashboardStats(state, now);
  $('#nav-ticket-badge').hidden = stats.openCount === 0;
  $('#nav-ticket-badge').textContent = String(stats.openCount);
  $('#nav-queue-badge').hidden = stats.callsWaiting === 0;
  $('#nav-queue-badge').textContent = String(stats.callsWaiting);
  $('#nav-incident-badge').hidden = stats.incidentsOpen === 0;
  $('#nav-incident-badge').textContent = String(stats.incidentsOpen);
  $('#nav-change-badge').hidden = stats.changesAwaiting === 0;
  $('#nav-change-badge').textContent = String(stats.changesAwaiting);
  $$('.nav-btn').forEach((b) => b.classList.toggle('on', b.dataset.view === view && !detailId));
  const v = $('#view');
  if (detailId && detailKind === 'incident') v.innerHTML = renderIncidentDetail(detailId, now);
  else if (detailId && detailKind === 'change') v.innerHTML = renderChangeDetail(detailId, now);
  else if (detailId) v.innerHTML = renderDetail(detailId, now);
  else if (view === 'home') v.innerHTML = renderHome(stats, now);
  else if (view === 'tickets') v.innerHTML = renderTickets(now);
  else if (view === 'queue') v.innerHTML = renderQueue(now);
  else if (view === 'agents') v.innerHTML = renderAgents(now);
  else if (view === 'incidents') v.innerHTML = renderIncidents(now);
  else if (view === 'changes') v.innerHTML = renderChanges(now);
  // Smooth screen transition: re-trigger the fade/slide on every render.
  v.classList.remove('view-in');
  void v.offsetWidth;
  v.classList.add('view-in');
}

// 3-step flow strip: shows the three steps of an incident or change flow and
// highlights where this item is (1-based step index).
function stepper(steps, current) {
  return `<div class="stepper" role="list" aria-label="Progress">${steps.map((s, i) => `
    <div class="step ${i + 1 === current ? 'on' : ''} ${i + 1 < current ? 'done' : ''}" role="listitem">
      <span class="step-n">${i + 1 < current ? '✓' : i + 1}</span><span class="step-t">${s}</span>
    </div>`).join('<span class="step-arrow" aria-hidden="true">›</span>')}</div>`;
}
function incidentStep(inc) {
  return inc.status === 'Closed' ? 3 : inc.status === 'Resolved' ? 2 : inc.status === 'In progress' ? 2 : 1;
}
function changeStep(c) {
  if (['Implementing', 'Implemented', 'Reviewed', 'Closed'].includes(c.status)) return 3;
  if (['In review', 'Approved', 'Rejected', 'Scheduled'].includes(c.status)) return 2;
  return 1;
}

function incSlaChip(inc, kind, now) {
  const s = S.incidentSlaFor(inc, now)[kind];
  if (s.state === 'met') return `<span class="sla ok" data-tick="inc-sla" data-incident="${inc.id}" data-kind="${kind}">${kind === 'response' ? 'Resp' : 'Res'} answered</span>`;
  const label = kind === 'response' ? 'Resp' : 'Res';
  const txt = s.dueInMin >= 0 ? `${label} due in ${S.formatDue(s.dueInMin)}` : `${label} breached ${S.formatDue(s.dueInMin)} ago`;
  return `<span class="sla ${s.state}" data-tick="inc-sla" data-incident="${inc.id}" data-kind="${kind}">${txt}</span>`;
}

function renderHome(stats, now) {
  const attention = S.openTickets(state)
    .map((t) => ({ t, o: S.slaOverall(t, now) }))
    .filter((x) => x.o !== 'ok')
    .sort((a, b) => (a.o === 'breached' ? 0 : 1) - (b.o === 'breached' ? 0 : 1));
  return `
  <div class="row" style="margin-top:8px"><h2>Today at a glance</h2>
    <button class="btn small primary" type="button" data-action="open-new">+ New ticket</button></div>
  <div class="stat-grid">
    <div class="stat"><b data-testid="open-count">${stats.openCount}</b><span>Open tickets</span></div>
    <div class="stat ${stats.breached ? 'bad' : ''}"><b data-testid="breached-count">${stats.breached}</b><span>SLA breached</span></div>
    <div class="stat ${stats.atrisk ? 'warn' : ''}"><b data-testid="atrisk-count">${stats.atrisk}</b><span>SLA at risk</span></div>
    <div class="stat"><b data-testid="calls-waiting">${stats.callsWaiting}</b><span>Calls waiting</span></div>
    <div class="stat"><b data-testid="agents-online">${stats.agentsOnline} / ${stats.agentsTotal}</b><span>Agents online</span></div>
    <div class="stat good"><b data-testid="resolved-today">${stats.resolvedToday}</b><span>Resolved today</span></div>
    <div class="stat ${stats.incidentsP1 ? 'bad' : ''}"><b data-testid="incidents-open">${stats.incidentsOpen}</b><span>Open incidents · ${stats.incidentsP1P2} P1/P2</span></div>
    <div class="stat ${stats.changesAwaiting ? 'warn' : ''}"><b data-testid="changes-awaiting">${stats.changesAwaiting}</b><span>Changes awaiting approval</span></div>
    <div class="stat"><b data-testid="changes-this-week">${stats.changesThisWeek}</b><span>Changes scheduled this week</span></div>
  </div>
  <div class="card">
    <h3 style="margin-top:0">Open by status</h3>
    ${['New', 'In progress', 'Waiting on customer'].map((s) => {
      const n = stats.byStatus[s] || 0;
      const pct = stats.openCount ? Math.round((n / stats.openCount) * 100) : 0;
      const cls = s === 'New' ? '' : s === 'In progress' ? 'amber' : 'green';
      return `<div class="bar-row"><span class="lbl">${s}</span><span class="bar"><i class="${cls}" style="width:${pct}%"></i></span><b>${n}</b><span class="muted small bar-pct">${pct}%</span></div>`;
    }).join('')}
  </div>
  <div class="card">
    <h3 style="margin-top:0">Needs attention</h3>
    ${attention.length ? attention.map(({ t, o }) => `
      <button class="item" type="button" data-action="open-ticket" data-id="${t.id}" style="margin:8px 0">
        <span class="t1">${esc(t.id)} · ${esc(t.description)}</span>
        <span class="t3">${prioPill(t.priority)}<span class="pill ${o}">${o === 'breached' ? 'SLA breached' : 'SLA at risk'}</span>${slaChip(t, 'response', now)} ${slaChip(t, 'resolution', now)}</span>
      </button>`).join('') : '<p class="muted">Nothing at risk — every open ticket is inside its SLA.</p>'}
  </div>
  <div class="card">
    <div class="row"><h3 style="margin:0">Call queue</h3>
      <button class="btn small ghost" type="button" data-action="goto" data-view="queue">Open queue →</button></div>
    ${S.waitingCalls(state).length ? S.waitingCalls(state).slice(0, 3).map((c) => `
      <div class="row" style="padding:8px 0;border-top:1px solid var(--line)">
        <div><b>${esc(c.caller)}</b><div class="muted small">${esc(c.reason)}</div></div>
        <span class="wait" data-tick="wait" data-queued="${c.queuedAt}">${S.formatWait(now - c.queuedAt)}</span>
      </div>`).join('') : '<p class="muted">Queue is clear.</p>'}
  </div>
  <div class="card">
    <div class="row"><h3 style="margin:0">Incidents &amp; changes</h3>
      <button class="btn small ghost" type="button" data-action="goto" data-view="incidents">Incidents →</button></div>
    ${S.openIncidents(state).length ? S.openIncidents(state).slice(0, 3).map((i) => `
      <button class="item" type="button" data-action="open-incident" data-id="${i.id}" style="margin:8px 0">
        <span class="t1">${esc(i.id)} · ${esc(i.title)}</span>
        <span class="t3"><span class="pill ${i.priority}">${i.priority}</span>${statusPill(i.status)}${incSlaChip(i, 'response', now)} ${incSlaChip(i, 'resolution', now)}</span>
      </button>`).join('') : '<p class="muted">No open incidents.</p>'}
    ${(state.changes || []).filter((c) => c.status === 'In review').map((c) => `
      <button class="item" type="button" data-action="open-change" data-id="${c.id}" style="margin:8px 0">
        <span class="t1">${esc(c.id)} · ${esc(c.title)}</span>
        <span class="t3"><span class="pill ${c.type}">${c.type}</span><span class="pill ${c.risk}">${c.risk} risk</span><span class="pill Inreview">Awaiting CAB approval</span></span>
      </button>`).join('')}
  </div>`;
}

function renderTickets(now) {
  const q = filter.q.trim().toLowerCase();
  let list = [...state.tickets];
  if (filter.status !== 'All') list = list.filter((t) => t.status === filter.status);
  if (filter.priority !== 'All') list = list.filter((t) => t.priority === filter.priority);
  if (q) list = list.filter((t) => (t.customer + ' ' + t.description + ' ' + t.id).toLowerCase().includes(q));
  const rank = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
  list.sort((a, b) => rank[a.priority] - rank[b.priority] || b.createdAt - a.createdAt);
  return `
  <div class="row" style="margin-top:8px"><h2>Tickets <span class="muted" data-testid="tickets-count">(${list.length})</span></h2>
    <button class="btn small primary" type="button" data-action="open-new">+ New ticket</button></div>
  <div class="search"><input data-input="ticket-q" type="search" placeholder="Search customer, ticket, issue…" value="${esc(filter.q)}" aria-label="Search tickets"></div>
  <div class="filters" role="group" aria-label="Filter by status">
    ${['All', ...S.STATUSES].map((s) => `<button class="chip ${filter.status === s ? 'on' : ''}" type="button" data-action="filter-status" data-value="${s}">${s}</button>`).join('')}
  </div>
  <div class="filters" role="group" aria-label="Filter by priority">
    ${['All', ...S.PRIORITIES].map((p) => `<button class="chip ${filter.priority === p ? 'on' : ''}" type="button" data-action="filter-priority" data-value="${p}">${p}</button>`).join('')}
  </div>
  <div data-testid="tickets-list">
  ${list.length ? list.map((t) => `
    <button class="item" type="button" data-action="open-ticket" data-id="${t.id}">
      <span class="t1">${esc(t.id)} · ${esc(t.description)}</span>
      <span class="t2">${esc(t.customer)} · ${t.channel} · ${S.timeAgo(t.createdAt, now)}${t.agent ? ' · ' + esc(t.agent) : ' · Unassigned'}</span>
      <span class="t3">${prioPill(t.priority)}${statusPill(t.status)}${slaChip(t, 'response', now)} ${slaChip(t, 'resolution', now)}</span>
    </button>`).join('') : '<p class="empty">No tickets match these filters.</p>'}
  </div>`;
}

// ---------- incidents ----------
function renderIncidents(now) {
  const q = incFilter.q.trim().toLowerCase();
  let list = [...(state.incidents || [])];
  if (incFilter.status !== 'All') list = list.filter((i) => i.status === incFilter.status);
  if (incFilter.priority !== 'All') list = list.filter((i) => i.priority === incFilter.priority);
  if (q) list = list.filter((i) => (i.title + ' ' + i.id + ' ' + i.service).toLowerCase().includes(q));
  const rank = { P1: 0, P2: 1, P3: 2, P4: 3 };
  list.sort((a, b) => rank[a.priority] - rank[b.priority] || b.createdAt - a.createdAt);
  return `
  <div class="row" style="margin-top:8px"><h2>Incidents <span class="muted" data-testid="incidents-count">(${list.length})</span></h2>
    <button class="btn small primary" type="button" data-action="open-new-incident">+ New incident</button></div>
  ${stepper(['Log & triage', 'Resolve', 'Review & close'], 0)}
  <p class="muted small">Step 1 — log it and triage it. P1 means the service is down; P2 means it’s degraded.</p>
  <div class="search"><input data-input="incident-q" type="search" placeholder="Search incident, service…" value="${esc(incFilter.q)}" aria-label="Search incidents"></div>
  <div class="filters" role="group" aria-label="Filter incidents by status">
    ${['All', ...S.INCIDENT_STATUSES].map((s) => `<button class="chip ${incFilter.status === s ? 'on' : ''}" type="button" data-action="filter-inc-status" data-value="${s}">${s}</button>`).join('')}
  </div>
  <div class="filters" role="group" aria-label="Filter incidents by priority">
    ${['All', ...S.INCIDENT_PRIORITIES].map((p) => `<button class="chip ${incFilter.priority === p ? 'on' : ''}" type="button" data-action="filter-inc-priority" data-value="${p}">${p}</button>`).join('')}
  </div>
  <div data-testid="incidents-list">
  ${list.length ? list.map((i) => `
    <button class="item" type="button" data-action="open-incident" data-id="${i.id}">
      <span class="t1">${esc(i.id)} · ${esc(i.title)}</span>
      <span class="t2">${esc(i.service)} · ${esc(i.severity)} · ${S.timeAgo(i.createdAt, now)}${i.agent ? ' · ' + esc(i.agent) : ' · Unassigned'}</span>
      <span class="t3"><span class="pill ${i.priority}">${i.priority}</span>${statusPill(i.status)}${incSlaChip(i, 'response', now)} ${incSlaChip(i, 'resolution', now)}</span>
    </button>`).join('') : '<p class="empty">No incidents match these filters.</p>'}
  </div>`;
}

function renderIncidentDetail(id, now) {
  const inc = (state.incidents || []).find((x) => x.id === id);
  if (!inc) return '<p class="empty">Incident not found.</p>';
  const sla = S.incidentSlaFor(inc, now);
  const linked = inc.linkedTicketIds.map((tid) => state.tickets.find((t) => t.id === tid)).filter(Boolean);
  const linkable = S.openTickets(state).filter((t) => !inc.linkedTicketIds.includes(t.id));
  return `
  <button class="btn small ghost" type="button" data-action="goto" data-view="incidents" style="margin-top:8px">← All incidents</button>
  ${stepper(['Log & triage', 'Resolve', 'Review & close'], incidentStep(inc))}
  <div class="card">
    <div class="row"><h2>${inc.id}</h2><span class="pill ${inc.priority}">${inc.priority}</span></div>
    <p style="font-weight:700">${esc(inc.title)}</p>
    <div class="status-pills">${statusPill(inc.status)}<span class="pill">${esc(inc.severity)}</span><span class="pill">${esc(inc.service)}</span></div>
    <dl class="kv">
      <dt>Service</dt><dd>${esc(inc.service)}</dd>
      <dt>Reporter</dt><dd>${esc(inc.reporter || '—')}</dd>
      <dt>Opened</dt><dd>${new Date(inc.createdAt).toLocaleString()} (${S.timeAgo(inc.createdAt, now)})</dd>
      <dt>Agent</dt><dd>${inc.agent ? esc(inc.agent) : 'Unassigned'}</dd>
      <dt>Response SLA</dt><dd>${sla.response.state === 'met' ? 'Answered on time' : sla.response.state === 'breached' ? 'Breached ' + S.formatDue(sla.response.dueInMin) + ' ago' : 'Due in ' + S.formatDue(sla.response.dueInMin)}</dd>
      <dt>Resolution SLA</dt><dd>${sla.resolution.state === 'met' ? 'Resolved on time' : sla.resolution.state === 'breached' ? 'Breached ' + S.formatDue(sla.resolution.dueInMin) + ' ago' : 'Due in ' + S.formatDue(sla.resolution.dueInMin)}</dd>
    </dl>
    <div class="status-pills">${incSlaChip(inc, 'response', now)} ${incSlaChip(inc, 'resolution', now)}</div>
    <p class="muted small">${esc(inc.description)}</p>
  </div>
  <div class="card">
    <h3 style="margin-top:0">Move it</h3>
    <div class="status-btns">
      ${S.INCIDENT_STATUSES.map((s) => `<button class="chip ${inc.status === s ? 'on' : ''}" type="button" data-action="set-incident-status" data-id="${inc.id}" data-value="${s}">${s}</button>`).join('')}
    </div>
    <label>Assign to
      <select data-input="assign-incident" data-id="${inc.id}">
        <option value="">Unassigned</option>
        ${state.agents.map((a) => `<option value="${esc(a.name)}" ${inc.agent === a.name ? 'selected' : ''}>${esc(a.name)} (${a.status})</option>`).join('')}
      </select>
    </label>
  </div>
  <div class="card">
    <h3 style="margin-top:0">Linked tickets (${linked.length})</h3>
    ${linked.length ? linked.map((t) => `
      <div class="row" style="padding:6px 0;border-top:1px solid var(--line)">
        <button class="linklike" type="button" data-action="open-ticket" data-id="${t.id}" style="text-align:left">${esc(t.id)} · ${esc(t.description)}</button>
        <button class="btn small ghost" type="button" data-action="unlink-incident-ticket" data-incident="${inc.id}" data-ticket="${t.id}">Unlink</button>
      </div>`).join('') : '<p class="muted small">No tickets linked yet.</p>'}
    ${linkable.length ? `
    <div class="row" style="margin-top:8px">
      <select id="link-ticket-select" aria-label="Choose a ticket to link" style="flex:1">
        ${linkable.map((t) => `<option value="${t.id}">${t.id} · ${esc(t.description)}</option>`).join('')}
      </select>
      <button class="btn" type="button" data-action="link-incident-ticket" data-id="${inc.id}">Link</button>
    </div>` : ''}
  </div>
  <div class="card">
    <h3 style="margin-top:0">Internal notes</h3>
    ${inc.notes.length ? inc.notes.map((n) => `<div class="note"><b>${esc(n.author)}</b> · <span class="muted small">${S.timeAgo(n.at, now)}</span><br>${esc(n.text)}</div>`).join('') : '<p class="muted small">No internal notes yet.</p>'}
    <textarea id="inc-note-box" rows="2" placeholder="Add an internal note (customer never sees this)…" aria-label="Internal note"></textarea>
    <div class="sheet-actions"><button class="btn" type="button" data-action="add-incident-note" data-id="${inc.id}">Add note</button></div>
  </div>
  <div class="card">
    <h3 style="margin-top:0">Activity</h3>
    <ul class="tl">
      ${[...inc.timeline].reverse().map((e) => `<li>${esc(e.text)}<div class="when">${new Date(e.at).toLocaleString()}</div></li>`).join('')}
    </ul>
  </div>`;
}

// ---------- changes ----------
function renderChanges(now) {
  const q = chgFilter.q.trim().toLowerCase();
  let list = [...(state.changes || [])];
  if (chgFilter.status !== 'All') list = list.filter((c) => c.status === chgFilter.status);
  if (chgFilter.type !== 'All') list = list.filter((c) => c.type === chgFilter.type);
  if (q) list = list.filter((c) => (c.title + ' ' + c.id + ' ' + c.affectedServices.join(' ')).toLowerCase().includes(q));
  list.sort((a, b) => b.createdAt - a.createdAt);
  const week = S.changeStats(state, now).scheduledThisWeekList;
  const byDay = {};
  for (const c of week) {
    const d = new Date(c.scheduledAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    (byDay[d] = byDay[d] || []).push(c);
  }
  return `
  <div class="row" style="margin-top:8px"><h2>Changes <span class="muted" data-testid="changes-count">(${list.length})</span></h2>
    <button class="btn small primary" type="button" data-action="open-new-change">+ New change</button></div>
  ${stepper(['Request', 'Approve & schedule', 'Implement & review'], 0)}
  <p class="muted small">Step 1 — request it. Normal changes need CAB approval; standard ones are pre-approved; emergency ones go straight to the duty manager.</p>
  <div class="card">
    <h3 style="margin-top:0">Schedule — this week <span class="muted" data-testid="changes-week-count">(${week.length})</span></h3>
    ${week.length ? Object.entries(byDay).map(([day, cs]) => `
      <div style="padding:6px 0;border-top:1px solid var(--line)">
        <b>${esc(day)}</b>
        ${cs.map((c) => `<button class="linklike" type="button" data-action="open-change" data-id="${c.id}" style="display:block;text-align:left;padding:2px 0">${esc(c.id)} · ${esc(c.title)}</button>`).join('')}
      </div>`).join('') : '<p class="muted">Nothing scheduled this week.</p>'}
  </div>
  <div class="search"><input data-input="change-q" type="search" placeholder="Search change, service…" value="${esc(chgFilter.q)}" aria-label="Search changes"></div>
  <div class="filters" role="group" aria-label="Filter changes by status">
    ${['All', ...S.CHANGE_STATUSES].map((s) => `<button class="chip ${chgFilter.status === s ? 'on' : ''}" type="button" data-action="filter-chg-status" data-value="${s}">${s}</button>`).join('')}
  </div>
  <div class="filters" role="group" aria-label="Filter changes by type">
    ${['All', ...S.CHANGE_TYPES].map((t) => `<button class="chip ${chgFilter.type === t ? 'on' : ''}" type="button" data-action="filter-chg-type" data-value="${t}">${t}</button>`).join('')}
  </div>
  <div data-testid="changes-list">
  ${list.length ? list.map((c) => `
    <button class="item" type="button" data-action="open-change" data-id="${c.id}">
      <span class="t1">${esc(c.id)} · ${esc(c.title)}</span>
      <span class="t2">${esc(c.affectedServices.join(', ') || 'No service')} · ${c.scheduledAt ? 'Scheduled ' + new Date(c.scheduledAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Not scheduled'}${c.agent ? ' · ' + esc(c.agent) : ''}</span>
      <span class="t3"><span class="pill ${c.type}">${c.type}</span><span class="pill ${c.risk}">${c.risk} risk</span>${statusPill(c.status)}</span>
    </button>`).join('') : '<p class="empty">No changes match these filters.</p>'}
  </div>`;
}

function renderChangeDetail(id, now) {
  const c = (state.changes || []).find((x) => x.id === id);
  if (!c) return '<p class="empty">Change not found.</p>';
  const linkedInc = c.linkedIncidentIds.map((iid) => (state.incidents || []).find((i) => i.id === iid)).filter(Boolean);
  const linkedTix = c.linkedTicketIds.map((tid) => state.tickets.find((t) => t.id === tid)).filter(Boolean);
  const linkableInc = (state.incidents || []).filter((i) => !c.linkedIncidentIds.includes(i.id));
  const linkableTix = S.openTickets(state).filter((t) => !c.linkedTicketIds.includes(t.id));
  return `
  <button class="btn small ghost" type="button" data-action="goto" data-view="changes" style="margin-top:8px">← All changes</button>
  ${stepper(['Request', 'Approve & schedule', 'Implement & review'], changeStep(c))}
  <div class="card">
    <div class="row"><h2>${c.id}</h2><span class="pill ${c.type}">${c.type}</span></div>
    <p style="font-weight:700">${esc(c.title)}</p>
    <div class="status-pills">${statusPill(c.status)}<span class="pill ${c.risk}">${c.risk} risk</span></div>
    <dl class="kv">
      <dt>Type</dt><dd>${esc(c.type)}${c.type === 'Standard' ? ' — pre-approved, no CAB needed' : c.type === 'Emergency' ? ' — duty-manager approval' : ' — needs CAB approval'}</dd>
      <dt>Requester</dt><dd>${esc(c.requester || '—')}</dd>
      <dt>Requested</dt><dd>${new Date(c.createdAt).toLocaleString()} (${S.timeAgo(c.createdAt, now)})</dd>
      <dt>Agent</dt><dd>${c.agent ? esc(c.agent) : 'Unassigned'}</dd>
      <dt>Services</dt><dd>${esc(c.affectedServices.join(', ') || '—')}</dd>
      <dt>Scheduled</dt><dd>${c.scheduledAt ? new Date(c.scheduledAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : 'Not scheduled'}</dd>
      ${c.implementedAt ? `<dt>Implemented</dt><dd>${new Date(c.implementedAt).toLocaleString()}</dd>` : ''}
    </dl>
    <p class="muted small">${esc(c.description)}</p>
  </div>
  <div class="card">
    <h3 style="margin-top:0">Rollback plan</h3>
    <p style="margin:0">${esc(c.rollbackPlan || 'No rollback plan written yet.')}</p>
  </div>
  <div class="card">
    <h3 style="margin-top:0">Move it</h3>
    ${c.status === 'In review' ? `
    <div class="sheet-actions" style="margin-top:0">
      <button class="btn primary" type="button" data-action="cab-approve" data-id="${c.id}">Approve (CAB)</button>
      <button class="btn danger" type="button" data-action="cab-reject" data-id="${c.id}">Reject (CAB)</button>
    </div>` : ''}
    <div class="status-btns">
      ${S.CHANGE_STATUSES.map((s) => `<button class="chip ${c.status === s ? 'on' : ''}" type="button" data-action="set-change-status" data-id="${c.id}" data-value="${s}">${s}</button>`).join('')}
    </div>
    ${c.status === 'Approved' ? `
    <label>Schedule it
      <input type="date" id="schedule-date" value="${c.scheduledAt ? new Date(c.scheduledAt).toISOString().slice(0, 10) : ''}">
    </label>
    <div class="sheet-actions"><button class="btn primary" type="button" data-action="schedule-change" data-id="${c.id}">Schedule change</button></div>` : ''}
    <label>Assign to
      <select data-input="assign-change" data-id="${c.id}">
        <option value="">Unassigned</option>
        ${state.agents.map((a) => `<option value="${esc(a.name)}" ${c.agent === a.name ? 'selected' : ''}>${esc(a.name)} (${a.status})</option>`).join('')}
      </select>
    </label>
  </div>
  <div class="card">
    <h3 style="margin-top:0">Linked incidents (${linkedInc.length}) &amp; tickets (${linkedTix.length})</h3>
    ${linkedInc.length ? linkedInc.map((i) => `
      <div class="row" style="padding:6px 0;border-top:1px solid var(--line)">
        <button class="linklike" type="button" data-action="open-incident" data-id="${i.id}" style="text-align:left">${esc(i.id)} · ${esc(i.title)}</button>
        <button class="btn small ghost" type="button" data-action="unlink-change-incident" data-change="${c.id}" data-incident="${i.id}">Unlink</button>
      </div>`).join('') : '<p class="muted small">No incidents linked yet.</p>'}
    ${linkedTix.length ? linkedTix.map((t) => `
      <div class="row" style="padding:6px 0;border-top:1px solid var(--line)">
        <button class="linklike" type="button" data-action="open-ticket" data-id="${t.id}" style="text-align:left">${esc(t.id)} · ${esc(t.description)}</button>
        <button class="btn small ghost" type="button" data-action="unlink-change-ticket" data-change="${c.id}" data-ticket="${t.id}">Unlink</button>
      </div>`).join('') : '<p class="muted small">No tickets linked yet.</p>'}
    ${linkableInc.length ? `
    <div class="row" style="margin-top:8px">
      <select id="chg-link-incident-select" aria-label="Choose an incident to link" style="flex:1">
        ${linkableInc.map((i) => `<option value="${i.id}">${i.id} · ${esc(i.title)}</option>`).join('')}
      </select>
      <button class="btn" type="button" data-action="link-change-incident" data-id="${c.id}">Link incident</button>
    </div>` : ''}
    ${linkableTix.length ? `
    <div class="row" style="margin-top:8px">
      <select id="chg-link-ticket-select" aria-label="Choose a ticket to link" style="flex:1">
        ${linkableTix.map((t) => `<option value="${t.id}">${t.id} · ${esc(t.description)}</option>`).join('')}
      </select>
      <button class="btn" type="button" data-action="link-change-ticket" data-id="${c.id}">Link ticket</button>
    </div>` : ''}
  </div>
  <div class="card">
    <h3 style="margin-top:0">Activity</h3>
    <ul class="tl">
      ${[...c.timeline].reverse().map((e) => `<li>${esc(e.text)}<div class="when">${new Date(e.at).toLocaleString()}</div></li>`).join('')}
    </ul>
  </div>`;
}

function renderDetail(id, now) {
  const t = state.tickets.find((x) => x.id === id);
  if (!t) return '<p class="empty">Ticket not found.</p>';
  const sla = S.slaFor(t, now);
  return `
  <button class="btn small ghost" type="button" data-action="goto" data-view="tickets" style="margin-top:8px">← All tickets</button>
  <div class="card">
    <div class="row"><h2>${t.id}</h2>${prioPill(t.priority)}</div>
    <p style="font-weight:700">${esc(t.description)}</p>
    <div class="status-pills">${statusPill(t.status)}<span class="pill">${t.channel}</span><span class="pill">${esc(t.category)}</span></div>
    <dl class="kv">
      <dt>Customer</dt><dd>${esc(t.customer)} · ${esc(t.contact)}</dd>
      <dt>Opened</dt><dd>${new Date(t.createdAt).toLocaleString()} (${S.timeAgo(t.createdAt, now)})</dd>
      <dt>Agent</dt><dd>${t.agent ? esc(t.agent) : 'Unassigned'}</dd>
      <dt>Response SLA</dt><dd>${sla.response.state === 'met' ? 'Answered on time' : sla.response.state === 'breached' ? 'Breached ' + S.formatDue(sla.response.dueInMin) + ' ago' : 'Due in ' + S.formatDue(sla.response.dueInMin)}</dd>
      <dt>Resolution SLA</dt><dd>${sla.resolution.state === 'met' ? 'Resolved on time' : sla.resolution.state === 'breached' ? 'Breached ' + S.formatDue(sla.resolution.dueInMin) + ' ago' : 'Due in ' + S.formatDue(sla.resolution.dueInMin)}</dd>
    </dl>
    <div class="status-pills">${slaChip(t, 'response', now)} ${slaChip(t, 'resolution', now)}</div>
  </div>
  <div class="card">
    <h3 style="margin-top:0">Move it</h3>
    <div class="status-btns">
      ${S.STATUSES.map((s) => `<button class="chip ${t.status === s ? 'on' : ''}" type="button" data-action="set-status" data-id="${t.id}" data-value="${s}">${s}</button>`).join('')}
    </div>
    <label>Assign to
      <select data-input="assign" data-id="${t.id}">
        <option value="">Unassigned</option>
        ${state.agents.map((a) => `<option value="${esc(a.name)}" ${t.agent === a.name ? 'selected' : ''}>${esc(a.name)} (${a.status})</option>`).join('')}
      </select>
    </label>
    <div class="sheet-actions"><button class="btn" type="button" data-action="escalate-ticket" data-id="${t.id}">Escalate to incident</button></div>
  </div>
  <div class="card">
    <h3 style="margin-top:0">Reply</h3>
    <div class="canned-row">
      ${state.canned.map((c) => `<button class="canned" type="button" data-action="insert-canned" data-id="${c.id}">${esc(c.title)}</button>`).join('')}
    </div>
    <textarea id="reply-box" rows="3" placeholder="Write a reply to ${esc(t.customer)}…" aria-label="Reply"></textarea>
    <div class="sheet-actions"><button class="btn primary" type="button" data-action="send-reply" data-id="${t.id}">Send reply</button></div>
    ${t.replies.map((r) => `<div class="reply"><b>${esc(r.author)}</b> · <span class="muted small">${S.timeAgo(r.at, now)}</span><br>${esc(r.text)}</div>`).join('')}
  </div>
  <div class="card">
    <h3 style="margin-top:0">Internal notes</h3>
    ${t.notes.length ? t.notes.map((n) => `<div class="note"><b>${esc(n.author)}</b> · <span class="muted small">${S.timeAgo(n.at, now)}</span><br>${esc(n.text)}</div>`).join('') : '<p class="muted small">No internal notes yet.</p>'}
    <textarea id="note-box" rows="2" placeholder="Add an internal note (customer never sees this)…" aria-label="Internal note"></textarea>
    <div class="sheet-actions"><button class="btn" type="button" data-action="add-note" data-id="${t.id}">Add note</button></div>
  </div>
  <div class="card">
    <h3 style="margin-top:0">Activity</h3>
    <ul class="tl">
      ${[...t.timeline].reverse().map((e) => `<li>${esc(e.text)}<div class="when">${new Date(e.at).toLocaleString()}</div></li>`).join('')}
    </ul>
  </div>`;
}

function renderQueue(now) {
  const waiting = S.waitingCalls(state);
  const onCall = state.queue.filter((c) => c.onCall);
  return `
  <div class="row" style="margin-top:8px"><h2>Call queue <span class="muted" data-testid="queue-count">(${waiting.length} waiting)</span></h2>
    <button class="btn small ghost" type="button" data-action="toggle-sim">${simOn ? 'Pause simulation' : 'Resume simulation'}</button></div>
  <p class="muted small">Simulated queue — a new demo call arrives about every 2 minutes, or tap below. No real phone lines.</p>
  <button class="btn primary" type="button" data-action="simulate-call" style="width:100%">Simulate an incoming call</button>
  ${onCall.length ? `<h3>On call now</h3>` + onCall.map((c) => `
    <div class="card call-card" data-testid="oncall-now">
      <div class="call-ico" aria-hidden="true">☎</div>
      <div style="flex:1;min-width:0">
        <b>${esc(c.caller)}</b>
        <div class="muted small nowrap">${esc(c.phone)}</div>
        <div class="muted small">${esc(c.reason)}</div>
      </div>
      <span class="pill Oncall">On call</span>
    </div>`).join('') : ''}
  <div data-testid="queue-list">
  ${waiting.length ? waiting.map((c) => `
    <div class="card call-card">
      <div class="call-ico ring" aria-hidden="true">☎</div>
      <div style="flex:1;min-width:0">
        <b>${esc(c.caller)}</b>
        <div class="muted small nowrap">${esc(c.phone)}</div>
        <div class="muted small">${esc(c.reason)}</div>
        <div class="small">Waiting <span class="wait" data-tick="wait" data-queued="${c.queuedAt}">${S.formatWait(now - c.queuedAt)}</span></div>
      </div>
      <button class="btn primary" type="button" data-action="answer-call" data-id="${c.id}">Answer</button>
    </div>`).join('') : '<p class="empty">Queue is clear — nice work.</p>'}
  </div>
  <h3>Call history</h3>
  ${state.history.map((h) => `
    <div class="card" style="padding:12px 14px">
      <div class="row"><b>${esc(h.caller)}</b><span class="pill">${esc(h.disposition)}</span></div>
      <div class="muted small">${S.formatDur(h.durationSec)} · ${S.timeAgo(h.at, now)}${h.ticketId ? ' · ' + esc(h.ticketId) : ''}</div>
      ${h.notes ? `<div class="small" style="margin-top:4px">${esc(h.notes)}</div>` : ''}
    </div>`).join('')}`;
}

function renderAgents(now) {
  return `
  <h2 style="margin-top:8px">Agents <span class="muted">(${state.agents.length})</span></h2>
  <p class="muted small">Tap a status to change it — the dashboard updates right away.</p>
  ${state.agents.map((a) => {
    const open = S.agentOpenCount(state, a.name);
    return `
    <div class="card agent">
      <div class="avatar" aria-hidden="true">${esc(a.name.split(' ').map((w) => w[0]).join(''))}</div>
      <div style="flex:1;min-width:0">
        <b>${esc(a.name)}</b>
        <div class="muted small">${esc(a.role)}</div>
        <div class="small"><span class="dot ${a.status.replace(/ /g, '')}"></span> ${a.status} · ${open} open ticket${open === 1 ? '' : 's'}</div>
      </div>
      <select data-input="agent-status" data-id="${a.id}" aria-label="Status for ${esc(a.name)}" style="width:128px">
        ${S.AGENT_STATUSES.map((s) => `<option ${a.status === s ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
    </div>`;
  }).join('')}`;
}

// ---------- live tick (1s): wait timers, call timer, SLA chips ----------
function tick() {
  const now = Date.now();
  $$('[data-tick="wait"]').forEach((el) => { el.textContent = S.formatWait(now - Number(el.dataset.queued)); });
  if (activeCall) {
    const el = $('#call-timer');
    if (el) el.textContent = fmtClock(Math.floor((Date.now() - activeCall.startedAt) / 1000));
  }
  $$('[data-tick="sla"]').forEach((el) => {
    const t = state.tickets.find((x) => x.id === el.dataset.ticket);
    if (!t) return;
    const s = S.slaFor(t, now)[el.dataset.kind];
    const label = el.dataset.kind === 'response' ? 'Resp' : 'Res';
    if (s.state === 'met') { el.textContent = label + ' answered'; el.className = 'sla ok'; return; }
    el.textContent = s.dueInMin >= 0 ? `${label} due in ${S.formatDue(s.dueInMin)}` : `${label} breached ${S.formatDue(s.dueInMin)} ago`;
    el.className = 'sla ' + s.state;
  });
  $$('[data-tick="inc-sla"]').forEach((el) => {
    const inc = (state.incidents || []).find((x) => x.id === el.dataset.incident);
    if (!inc) return;
    const s = S.incidentSlaFor(inc, now)[el.dataset.kind];
    const label = el.dataset.kind === 'response' ? 'Resp' : 'Res';
    if (s.state === 'met') { el.textContent = label + ' answered'; el.className = 'sla ok'; return; }
    el.textContent = s.dueInMin >= 0 ? `${label} due in ${S.formatDue(s.dueInMin)}` : `${label} breached ${S.formatDue(s.dueInMin)} ago`;
    el.className = 'sla ' + s.state;
  });
}
function fmtClock(sec) { return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }

// ---------- call sheet ----------
function openCallSheet(call) {
  activeCall = { call, startedAt: Date.now(), linkedTicketId: null };
  $('#call-name').textContent = call.caller;
  // Phone on its own line — the old "phone · queued …" line split the
  // duration value across lines in the narrow sheet header.
  $('#call-meta').textContent = call.phone;
  $('#call-reason').innerHTML = 'Reason: ' + esc(call.reason) + ' · <span class="nowrap">queued ' + S.formatWait(Date.now() - call.queuedAt) + '</span>';
  $('#call-timer').textContent = '0:00';
  $('#call-end-wrap').hidden = true;
  $('#call-link-wrap').hidden = true;
  $('#call-linked').hidden = true;
  $('#call-notes').value = '';
  $('#sheet-call').hidden = false;
}
function closeCallSheet() { $('#sheet-call').hidden = true; activeCall = null; }

// ---------- events ----------
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const a = el.dataset.action;
  if (a === 'goto') goto(el.dataset.view);
  else if (a === 'open-ticket') { detailId = el.dataset.id; detailKind = 'ticket'; render(); window.scrollTo(0, 0); }
  else if (a === 'open-incident') { detailId = el.dataset.id; detailKind = 'incident'; render(); window.scrollTo(0, 0); }
  else if (a === 'open-change') { detailId = el.dataset.id; detailKind = 'change'; render(); window.scrollTo(0, 0); }
  else if (a === 'open-new') { $('#sheet-new').hidden = false; }
  else if (a === 'open-new-incident') { $('#sheet-incident').hidden = false; }
  else if (a === 'open-new-change') { $('#sheet-change').hidden = false; }
  else if (a === 'close-incident-sheet') { $('#sheet-incident').hidden = true; }
  else if (a === 'close-change-sheet') { $('#sheet-change').hidden = true; }
  else if (a === 'filter-inc-status') { incFilter.status = el.dataset.value; render(); }
  else if (a === 'filter-inc-priority') { incFilter.priority = el.dataset.value; render(); }
  else if (a === 'filter-chg-status') { chgFilter.status = el.dataset.value; render(); }
  else if (a === 'filter-chg-type') { chgFilter.type = el.dataset.value; render(); }
  else if (a === 'set-incident-status') {
    S.setIncidentStatus(state, el.dataset.id, el.dataset.value);
    save(); render(); toast(`Incident ${el.dataset.id} → ${el.dataset.value}`);
  } else if (a === 'set-change-status') {
    S.setChangeStatus(state, el.dataset.id, el.dataset.value);
    save(); render(); toast(`Change ${el.dataset.id} → ${el.dataset.value}`);
  } else if (a === 'cab-approve') {
    S.setChangeStatus(state, el.dataset.id, 'Approved');
    save(); render(); toast(`Change ${el.dataset.id} approved by CAB`);
  } else if (a === 'cab-reject') {
    S.setChangeStatus(state, el.dataset.id, 'Rejected');
    save(); render(); toast(`Change ${el.dataset.id} rejected by CAB`);
  } else if (a === 'schedule-change') {
    const c = state.changes.find((x) => x.id === el.dataset.id);
    const d = $('#schedule-date')?.value;
    if (c) {
      if (d) c.scheduledAt = new Date(d + 'T12:00:00').getTime();
      S.setChangeStatus(state, c.id, 'Scheduled');
      save(); render(); toast(`Change ${c.id} scheduled`);
    }
  } else if (a === 'link-incident-ticket') {
    const sel = $('#link-ticket-select');
    if (sel?.value) {
      S.linkIncidentTicket(state, el.dataset.id, sel.value);
      save(); render(); toast(`Linked ${sel.value} to ${el.dataset.id}`);
    }
  } else if (a === 'unlink-incident-ticket') {
    S.unlinkIncidentTicket(state, el.dataset.incident, el.dataset.ticket);
    save(); render(); toast(`Unlinked ${el.dataset.ticket}`);
  } else if (a === 'add-incident-note') {
    const box = $('#inc-note-box');
    if (!box || !box.value.trim()) { toast('Write a note first'); return; }
    S.addIncidentNote(state, el.dataset.id, box.value, 'You');
    save(); render(); toast('Note added');
  } else if (a === 'link-change-incident') {
    const sel = $('#chg-link-incident-select');
    if (sel?.value) {
      S.linkChangeIncident(state, el.dataset.id, sel.value);
      save(); render(); toast(`Linked ${sel.value} to ${el.dataset.id}`);
    }
  } else if (a === 'unlink-change-incident') {
    S.unlinkChangeIncident(state, el.dataset.change, el.dataset.incident);
    save(); render(); toast(`Unlinked ${el.dataset.incident}`);
  } else if (a === 'link-change-ticket') {
    const sel = $('#chg-link-ticket-select');
    if (sel?.value) {
      S.linkChangeTicket(state, el.dataset.id, sel.value);
      save(); render(); toast(`Linked ${sel.value} to ${el.dataset.id}`);
    }
  } else if (a === 'unlink-change-ticket') {
    S.unlinkChangeTicket(state, el.dataset.change, el.dataset.ticket);
    save(); render(); toast(`Unlinked ${el.dataset.ticket}`);
  } else if (a === 'escalate-ticket') {
    const t = state.tickets.find((x) => x.id === el.dataset.id);
    if (!t) return;
    const f = $('#form-incident');
    const prioMap = { Urgent: 'P1', High: 'P2', Medium: 'P3', Low: 'P4' };
    const svcMap = { Billing: 'Billing', 'Login & access': 'Dashboard', 'Product bug': 'Mobile app', Shipping: 'Dashboard', 'Feature request': 'Dashboard' };
    f.title.value = t.description;
    f.description.value = t.description + ' — escalated from ticket ' + t.id + ' (' + t.customer + ').';
    $$('#seg-inc-priority button').forEach((b) => b.classList.toggle('on', b.dataset.value === (prioMap[t.priority] || 'P2')));
    f.severity.value = t.priority === 'Urgent' ? 'Critical' : t.priority === 'High' ? 'Major' : 'Minor';
    f.service.value = svcMap[t.category] || 'Dashboard';
    f.dataset.fromTicket = t.id;
    $('#sheet-incident').hidden = false;
  } else if (a === 'close-sheet') { $('#sheet-new').hidden = true; }
  else if (a === 'filter-status') { filter.status = el.dataset.value; render(); }
  else if (a === 'filter-priority') { filter.priority = el.dataset.value; render(); }
  else if (a === 'set-status') {
    S.setTicketStatus(state, el.dataset.id, el.dataset.value);
    save(); render(); toast(`Ticket ${el.dataset.id} → ${el.dataset.value}`);
  } else if (a === 'insert-canned') {
    const c = state.canned.find((x) => x.id === el.dataset.id);
    const t = state.tickets.find((x) => x.id === detailId);
    const box = $('#reply-box');
    if (c && box && t) {
      box.value = c.text.replace('{name}', t.customer.split(' ')[0]);
      box.focus();
    }
  } else if (a === 'send-reply') {
    const box = $('#reply-box');
    if (!box || !box.value.trim()) { toast('Write a reply first'); return; }
    S.addReply(state, el.dataset.id, box.value, 'You');
    save(); render(); toast('Reply sent');
  } else if (a === 'add-note') {
    const box = $('#note-box');
    if (!box || !box.value.trim()) { toast('Write a note first'); return; }
    S.addNote(state, el.dataset.id, box.value, 'You');
    save(); render(); toast('Note added');
  } else if (a === 'simulate-call') {
    const c = S.simulateCall(state);
    save(); render(); toast(`Incoming simulated call: ${c.caller}`);
  } else if (a === 'toggle-sim') {
    simOn = !simOn;
    render(); toast(simOn ? 'Call simulation on' : 'Call simulation paused');
  } else if (a === 'answer-call') {
    const call = state.queue.find((c) => c.id === el.dataset.id);
    if (call) {
      // Move the caller out of the waiting queue first, so the waiting count
      // drops immediately on answer — not only when the call is saved.
      S.answerCall(state, call.id);
      save();
      render();
      openCallSheet(call);
    }
  } else if (a === 'call-create-ticket') {
    const f = $('#form-new');
    f.customer.value = activeCall.call.caller;
    f.contact.value = activeCall.call.phone;
    f.description.value = activeCall.call.reason + ' — discussed on the call.';
    $$('#seg-channel button').forEach((b) => b.classList.toggle('on', b.dataset.value === 'Call'));
    $('#sheet-new').hidden = false;
    f.dataset.fromCall = '1';
  } else if (a === 'call-link-ticket') {
    const sel = $('#call-link-select');
    const open = S.openTickets(state);
    sel.innerHTML = open.map((t) => `<option value="${t.id}">${t.id} · ${esc(t.description)}</option>`).join('');
    $('#call-link-wrap').hidden = false;
  } else if (a === 'call-confirm-link') {
    activeCall.linkedTicketId = $('#call-link-select').value;
    const p = $('#call-linked');
    p.textContent = 'Linked to ' + activeCall.linkedTicketId;
    p.hidden = false;
    toast('Call linked to ' + activeCall.linkedTicketId);
  } else if (a === 'call-end') {
    $('#call-end-wrap').hidden = false;
  } else if (a === 'call-save') {
    const dur = Math.floor((Date.now() - activeCall.startedAt) / 1000);
    const disp = $('#call-disposition').value;
    const notes = $('#call-notes').value;
    const call = activeCall.call;
    // Remove from queue, log to history
    const idx = state.queue.findIndex((c) => c.id === call.id);
    if (idx >= 0) state.queue.splice(idx, 1);
    S.logCall(state, call, disp, notes, dur, activeCall.linkedTicketId);
    if (activeCall.linkedTicketId && disp === 'Resolved') {
      S.setTicketStatus(state, activeCall.linkedTicketId, 'Resolved');
    }
    save();
    closeCallSheet();
    render();
    toast(`Call saved — ${disp} · ${S.formatDur(dur)}`);
  } else if (a === 'reset-demo') {
    if (el.dataset.armed) {
      delete el.dataset.armed;
      el.textContent = 'Reset demo';
      el.classList.remove('armed');
      state = S.seedState();
      save();
      try { localStorage.removeItem(S.TOUR_KEY); } catch (err) {}
      // A reset must refresh whatever is on screen right now. Previously the
      // branch re-seeded state but never re-rendered, so an open detail kept
      // its pre-reset HTML (stale status, stale badges) behind the tour sheet
      // until something else rendered. Keep the open detail (incident, change
      // or ticket) and re-render it from the re-seeded state in place; with
      // no detail open, return to home as before.
      if (!detailId) view = 'home';
      render();
      toast('Demo reset');
      showTour(0);
    } else {
      // No auto-disarm: the old 4s timeout expired silently while a real user
      // was still reading, so their second tap only re-armed and the reset
      // needed a third tap. The arm now stays until the second tap fires it.
      el.dataset.armed = '1';
      el.textContent = 'Tap again to confirm reset';
      el.classList.add('armed');
    }
  }
});

document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.matches('[data-input="ticket-q"]')) { filter.q = el.value; renderTicketsOnly(); }
  if (el.matches('[data-input="incident-q"]')) { incFilter.q = el.value; renderIncidentsOnly(); }
  if (el.matches('[data-input="change-q"]')) { chgFilter.q = el.value; renderChangesOnly(); }
  if (el.matches('[data-input="assign"]')) {
    S.assignTicket(state, el.dataset.id, el.value);
    save(); render(); toast(el.value ? `Assigned to ${el.value}` : 'Unassigned');
  }
  if (el.matches('[data-input="assign-incident"]')) {
    const inc = (state.incidents || []).find((x) => x.id === el.dataset.id);
    if (inc) { inc.agent = el.value || null; inc.timeline.push({ at: Date.now(), text: el.value ? 'Assigned to ' + el.value : 'Unassigned' }); }
    save(); render(); toast(el.value ? `Assigned to ${el.value}` : 'Unassigned');
  }
  if (el.matches('[data-input="assign-change"]')) {
    const c = (state.changes || []).find((x) => x.id === el.dataset.id);
    if (c) { c.agent = el.value || null; c.timeline.push({ at: Date.now(), text: el.value ? 'Assigned to ' + el.value : 'Unassigned' }); }
    save(); render(); toast(el.value ? `Assigned to ${el.value}` : 'Unassigned');
  }
  if (el.matches('[data-input="agent-status"]')) {
    S.setAgentStatus(state, el.dataset.id, el.value);
    save(); render(); toast('Agent status updated');
  }
});

// Re-render only the tickets list while typing (keeps focus in the search box)
function renderTicketsOnly() {
  const now = Date.now();
  const v = $('#view');
  if (view !== 'tickets' || detailId) return;
  const q = filter.q.trim().toLowerCase();
  let list = [...state.tickets];
  if (filter.status !== 'All') list = list.filter((t) => t.status === filter.status);
  if (filter.priority !== 'All') list = list.filter((t) => t.priority === filter.priority);
  if (q) list = list.filter((t) => (t.customer + ' ' + t.description + ' ' + t.id).toLowerCase().includes(q));
  const rank = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
  list.sort((a, b) => rank[a.priority] - rank[b.priority] || b.createdAt - a.createdAt);
  const wrap = $('[data-testid="tickets-list"]', v);
  const count = $('[data-testid="tickets-count"]', v);
  if (count) count.textContent = `(${list.length})`;
  if (wrap) {
    wrap.innerHTML = list.length ? list.map((t) => `
    <button class="item" type="button" data-action="open-ticket" data-id="${t.id}">
      <span class="t1">${esc(t.id)} · ${esc(t.description)}</span>
      <span class="t2">${esc(t.customer)} · ${t.channel} · ${S.timeAgo(t.createdAt, now)}${t.agent ? ' · ' + esc(t.agent) : ' · Unassigned'}</span>
      <span class="t3">${prioPill(t.priority)}${statusPill(t.status)}${slaChip(t, 'response', now)} ${slaChip(t, 'resolution', now)}</span>
    </button>`).join('') : '<p class="empty">No tickets match these filters.</p>';
  }
}

// Re-render only the incidents list while typing (keeps focus in the search box)
function renderIncidentsOnly() {
  const now = Date.now();
  const v = $('#view');
  if (view !== 'incidents' || detailId) return;
  const q = incFilter.q.trim().toLowerCase();
  let list = [...(state.incidents || [])];
  if (incFilter.status !== 'All') list = list.filter((i) => i.status === incFilter.status);
  if (incFilter.priority !== 'All') list = list.filter((i) => i.priority === incFilter.priority);
  if (q) list = list.filter((i) => (i.title + ' ' + i.id + ' ' + i.service).toLowerCase().includes(q));
  const rank = { P1: 0, P2: 1, P3: 2, P4: 3 };
  list.sort((a, b) => rank[a.priority] - rank[b.priority] || b.createdAt - a.createdAt);
  const wrap = $('[data-testid="incidents-list"]', v);
  const count = $('[data-testid="incidents-count"]', v);
  if (count) count.textContent = `(${list.length})`;
  if (wrap) {
    wrap.innerHTML = list.length ? list.map((i) => `
    <button class="item" type="button" data-action="open-incident" data-id="${i.id}">
      <span class="t1">${esc(i.id)} · ${esc(i.title)}</span>
      <span class="t2">${esc(i.service)} · ${esc(i.severity)} · ${S.timeAgo(i.createdAt, now)}${i.agent ? ' · ' + esc(i.agent) : ' · Unassigned'}</span>
      <span class="t3"><span class="pill ${i.priority}">${i.priority}</span>${statusPill(i.status)}${incSlaChip(i, 'response', now)} ${incSlaChip(i, 'resolution', now)}</span>
    </button>`).join('') : '<p class="empty">No incidents match these filters.</p>';
  }
}

// Re-render only the changes list while typing (keeps focus in the search box)
function renderChangesOnly() {
  const now = Date.now();
  const v = $('#view');
  if (view !== 'changes' || detailId) return;
  const q = chgFilter.q.trim().toLowerCase();
  let list = [...(state.changes || [])];
  if (chgFilter.status !== 'All') list = list.filter((c) => c.status === chgFilter.status);
  if (chgFilter.type !== 'All') list = list.filter((c) => c.type === chgFilter.type);
  if (q) list = list.filter((c) => (c.title + ' ' + c.id + ' ' + c.affectedServices.join(' ')).toLowerCase().includes(q));
  list.sort((a, b) => b.createdAt - a.createdAt);
  const wrap = $('[data-testid="changes-list"]', v);
  const count = $('[data-testid="changes-count"]', v);
  if (count) count.textContent = `(${list.length})`;
  if (wrap) {
    wrap.innerHTML = list.length ? list.map((c) => `
    <button class="item" type="button" data-action="open-change" data-id="${c.id}">
      <span class="t1">${esc(c.id)} · ${esc(c.title)}</span>
      <span class="t2">${esc(c.affectedServices.join(', ') || 'No service')} · ${c.scheduledAt ? 'Scheduled ' + new Date(c.scheduledAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Not scheduled'}${c.agent ? ' · ' + esc(c.agent) : ''}</span>
      <span class="t3"><span class="pill ${c.type}">${c.type}</span><span class="pill ${c.risk}">${c.risk} risk</span>${statusPill(c.status)}</span>
    </button>`).join('') : '<p class="empty">No changes match these filters.</p>';
  }
}

// Segmented controls in the new-ticket form
$$('#seg-channel button, #seg-priority button').forEach((b) => {
  b.addEventListener('click', () => {
    $$('button', b.parentElement).forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
  });
});

// Segmented controls in the new-incident / new-change forms
$$('#seg-inc-priority button, #seg-change-type button, #seg-change-risk button').forEach((b) => {
  b.addEventListener('click', () => {
    $$('button', b.parentElement).forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
  });
});

$('#form-incident').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const priority = $('#seg-inc-priority .on')?.dataset.value || 'P2';
  const fromTicket = f.dataset.fromTicket;
  let inc;
  if (fromTicket) {
    inc = S.escalateTicketToIncident(state, fromTicket, {
      title: f.title.value.trim(), priority, severity: f.severity.value,
      service: f.service.value, description: f.description.value.trim(),
    });
    delete f.dataset.fromTicket;
  } else {
    inc = S.createIncident(state, {
      title: f.title.value.trim(), priority, severity: f.severity.value,
      service: f.service.value, description: f.description.value.trim(),
    });
  }
  save();
  f.reset();
  $$('#seg-inc-priority button').forEach((b) => b.classList.toggle('on', b.dataset.value === 'P2'));
  $('#sheet-incident').hidden = true;
  detailId = inc.id; detailKind = 'incident'; view = 'incidents';
  render();
  toast(`Incident ${inc.id} logged`);
});

$('#form-change').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const type = $('#seg-change-type .on')?.dataset.value || 'Normal';
  const risk = $('#seg-change-risk .on')?.dataset.value || 'Medium';
  const sched = f.scheduled.value ? new Date(f.scheduled.value + 'T12:00:00').getTime() : null;
  const c = S.createChange(state, {
    title: f.title.value.trim(), type, risk,
    affectedServices: [f.service.value],
    description: f.description.value.trim(),
    rollbackPlan: f.rollback.value.trim(),
    scheduledAt: sched,
  });
  save();
  f.reset();
  $$('#seg-change-type button').forEach((b) => b.classList.toggle('on', b.dataset.value === 'Normal'));
  $$('#seg-change-risk button').forEach((b) => b.classList.toggle('on', b.dataset.value === 'Medium'));
  $('#sheet-change').hidden = true;
  detailId = c.id; detailKind = 'change'; view = 'changes';
  render();
  toast(`Change ${c.id} requested`);
});

$('#form-new').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const channel = $('#seg-channel .on')?.dataset.value || 'Email';
  const priority = $('#seg-priority .on')?.dataset.value || 'Medium';
  const t = S.createTicket(state, {
    customer: f.customer.value.trim(), contact: f.contact.value.trim(),
    channel, category: f.category.value, priority,
    description: f.description.value.trim(),
  });
  if (f.dataset.fromCall === '1' && activeCall) {
    activeCall.linkedTicketId = t.id;
    const p = $('#call-linked');
    p.textContent = 'Linked to new ticket ' + t.id;
    p.hidden = false;
    delete f.dataset.fromCall;
  }
  save();
  f.reset();
  $$('#seg-channel button').forEach((b) => b.classList.toggle('on', b.dataset.value === 'Email'));
  $$('#seg-priority button').forEach((b) => b.classList.toggle('on', b.dataset.value === 'Medium'));
  $('#sheet-new').hidden = true;
  detailId = t.id; view = 'tickets';
  render();
  toast(`Ticket ${t.id} created`);
});

// Tour controls
$('#tour-next').addEventListener('click', () => {
  if (tourStep === TOUR.length - 1) closeTour();
  else showTour(tourStep + 1);
});
$('#tour-back').addEventListener('click', () => { if (tourStep > 0) showTour(tourStep - 1); });
$('#tour-open').addEventListener('click', closeTour);
attachSwipe($('#tour-card'), () => { if (tourStep < TOUR.length - 1) showTour(tourStep + 1); else closeTour(); }, () => { if (tourStep > 0) showTour(tourStep - 1); });

// View swipe
attachSwipe($('#view'), () => swipeView('left'), () => swipeView('right'));

// Timers
setInterval(tick, 1000);
setInterval(() => {
  if (!simOn || document.hidden) return;
  const c = S.simulateCall(state);
  save();
  if (view === 'queue' || view === 'home') render();
  toast(`Incoming simulated call: ${c.caller}`);
}, 120000);

// Boot
let tourSeen = false;
try { tourSeen = !!localStorage.getItem(S.TOUR_KEY); } catch (e) {}
if (!tourSeen) showTour(0);
else render();
