// ServiceDesk store — seed data + pure logic. Works in node and in the browser.
// All time math takes `now` explicitly so tests are deterministic.

export const SLA_TARGETS = {
  Urgent: { responseMin: 30, resolutionMin: 240 },
  High: { responseMin: 60, resolutionMin: 480 },
  Medium: { responseMin: 240, resolutionMin: 1440 },
  Low: { responseMin: 480, resolutionMin: 4320 },
};
export const STATUSES = ['New', 'In progress', 'Waiting on customer', 'Resolved', 'Closed'];
export const OPEN_STATUSES = ['New', 'In progress', 'Waiting on customer'];
export const PRIORITIES = ['Urgent', 'High', 'Medium', 'Low'];
export const CHANNELS = ['Call', 'Email', 'Chat'];
export const CATEGORIES = ['Billing', 'Login & access', 'Product bug', 'Shipping', 'Feature request'];
export const AGENT_STATUSES = ['Available', 'On call', 'Break', 'Offline'];
export const DISPOSITIONS = ['Resolved', 'Callback needed', 'Escalated', 'Wrong number'];
export const STORE_KEY = 'servicedesk-v1';
export const TOUR_KEY = 'servicedesk-tour-seen';

export const CANNED = [
  { id: 'c1', title: 'Warm greeting', text: 'Hi {name}, thanks for reaching out — I’m looking into this for you right now.' },
  { id: 'c2', title: 'Escalated', text: 'I’ve escalated this to our senior team. You’ll hear back within 2 hours.' },
  { id: 'c3', title: 'Password reset steps', text: 'You can reset your password from the sign-in page: tap “Forgot password”, check your inbox for the link, and choose a new password. The link expires in 30 minutes.' },
  { id: 'c4', title: 'Refund processed', text: 'Your refund has been processed and should appear on your statement within 3–5 business days.' },
  { id: 'c5', title: 'Checking in', text: 'Just checking in — do you still need help with this? If we don’t hear back in 2 days we’ll close the ticket, and you can reopen it any time.' },
  { id: 'c6', title: 'Closing', text: 'Glad we could help! Reply any time if this comes up again.' },
];

const MIN = 60000;

function ticket(o) {
  return {
    id: o.id, customer: o.customer, contact: o.contact, channel: o.channel,
    category: o.category, priority: o.priority, status: o.status, agent: o.agent || null,
    createdAt: o.createdAt, firstResponseAt: o.firstResponseAt || null,
    resolvedAt: o.resolvedAt || null, description: o.description,
    timeline: o.timeline || [], notes: o.notes || [], replies: o.replies || [],
  };
}

export function seedState(now = Date.now()) {
  const ago = (m) => now - m * MIN;
  const tickets = [
    ticket({
      id: 'T-1001', customer: 'Sarah Mitchell', contact: 'sarah.m@example.com', channel: 'Email',
      category: 'Billing', priority: 'Urgent', status: 'New', agent: null, createdAt: ago(40),
      description: 'Charged twice for the March subscription. I can see two identical payments on my card.',
      timeline: [{ at: ago(40), text: 'Ticket created via email' }],
    }),
    ticket({
      id: 'T-1002', customer: 'Tom Becker', contact: '+1 (416) 555-0114', channel: 'Call',
      category: 'Login & access', priority: 'High', status: 'In progress', agent: 'Maya Chen',
      createdAt: ago(50), firstResponseAt: ago(35),
      description: 'Can’t reset my password — the reset link never arrives in my inbox.',
      timeline: [
        { at: ago(50), text: 'Ticket created from a call' },
        { at: ago(35), text: 'Maya Chen replied — checking the mail logs' },
      ],
      replies: [{ at: ago(35), author: 'Maya Chen', text: 'Hi Tom, I’m checking our mail logs to see why the reset email isn’t reaching you.' }],
    }),
    ticket({
      id: 'T-1003', customer: 'Aisha Khan', contact: 'aisha.k@example.com', channel: 'Chat',
      category: 'Product bug', priority: 'Medium', status: 'Waiting on customer', agent: 'Jordan Lee',
      createdAt: ago(180), firstResponseAt: ago(120),
      description: 'The app crashes every time I try to upload a photo from my phone.',
      timeline: [
        { at: ago(180), text: 'Ticket created via chat' },
        { at: ago(120), text: 'Jordan Lee asked for the phone model and app version' },
      ],
      replies: [{ at: ago(120), author: 'Jordan Lee', text: 'Could you share your phone model and the app version? That will help us reproduce the crash.' }],
    }),
    ticket({
      id: 'T-1004', customer: 'Chris Novak', contact: 'chris.n@example.com', channel: 'Email',
      category: 'Feature request', priority: 'Low', status: 'New', agent: null, createdAt: ago(60),
      description: 'Please add a dark mode to the dashboard — I work late nights.',
      timeline: [{ at: ago(60), text: 'Ticket created via email' }],
    }),
    ticket({
      id: 'T-1005', customer: 'Laura Jensen', contact: '+1 (647) 555-0163', channel: 'Call',
      category: 'Shipping', priority: 'High', status: 'In progress', agent: 'Maya Chen',
      createdAt: ago(390), firstResponseAt: ago(360),
      description: 'My order was supposed to arrive Tuesday. Tracking hasn’t moved in 4 days.',
      timeline: [
        { at: ago(390), text: 'Ticket created from a call' },
        { at: ago(360), text: 'Maya Chen replied — checking with the courier' },
      ],
      replies: [{ at: ago(360), author: 'Maya Chen', text: 'I’m checking with the courier now and will update you as soon as I have a new delivery date.' }],
    }),
    ticket({
      id: 'T-1006', customer: 'Ben Ortiz', contact: 'ben.o@example.com', channel: 'Email',
      category: 'Product bug', priority: 'Urgent', status: 'New', agent: null, createdAt: ago(5),
      description: 'Checkout is down for EU customers — payments fail at the last step.',
      timeline: [{ at: ago(5), text: 'Ticket created via email' }],
    }),
    ticket({
      id: 'T-1007', customer: 'Nora Adams', contact: 'nora.a@example.com', channel: 'Call',
      category: 'Billing', priority: 'Medium', status: 'Resolved', agent: 'Priya Nair',
      createdAt: ago(300), firstResponseAt: ago(280), resolvedAt: ago(120),
      description: 'Refund for a duplicate charge — I was billed twice in February.',
      timeline: [
        { at: ago(300), text: 'Ticket created from a call' },
        { at: ago(280), text: 'Priya Nair replied — refund submitted' },
        { at: ago(120), text: 'Resolved — refund confirmed by customer' },
      ],
      replies: [{ at: ago(280), author: 'Priya Nair', text: 'Your refund has been processed and should appear on your statement within 3–5 business days.' }],
    }),
    ticket({
      id: 'T-1008', customer: 'Omar Farouk', contact: 'omar.f@example.com', channel: 'Chat',
      category: 'Login & access', priority: 'Low', status: 'Closed', agent: 'Sam Rivera',
      createdAt: ago(1500), firstResponseAt: ago(1440), resolvedAt: ago(1400),
      description: 'Help setting up two-factor authentication on my account.',
      timeline: [
        { at: ago(1500), text: 'Ticket created via chat' },
        { at: ago(1400), text: 'Resolved — 2FA set up with the customer' },
        { at: ago(1380), text: 'Closed' },
      ],
    }),
    ticket({
      id: 'T-1009', customer: 'Grace Liu', contact: 'grace.l@example.com', channel: 'Email',
      category: 'Shipping', priority: 'Medium', status: 'Resolved', agent: 'Jordan Lee',
      createdAt: ago(240), firstResponseAt: ago(200), resolvedAt: ago(60),
      description: 'Need a copy of my invoice for last month’s order.',
      timeline: [
        { at: ago(240), text: 'Ticket created via email' },
        { at: ago(200), text: 'Jordan Lee replied — invoice attached' },
        { at: ago(60), text: 'Resolved — customer confirmed receipt' },
      ],
      replies: [{ at: ago(200), author: 'Jordan Lee', text: 'Your invoice is attached. Let me know if you need anything else!' }],
    }),
  ];

  return {
    v: 1,
    seededAt: now,
    nextTicketNum: 1010,
    nextCallNum: 4,
    nextHistoryNum: 3,
    agents: [
      { id: 'a1', name: 'Maya Chen', role: 'Senior agent', status: 'Available' },
      { id: 'a2', name: 'Jordan Lee', role: 'Agent', status: 'Available' },
      { id: 'a3', name: 'Priya Nair', role: 'Agent', status: 'On call' },
      { id: 'a4', name: 'Sam Rivera', role: 'Agent', status: 'Break' },
      { id: 'a5', name: 'Alex Morgan', role: 'Agent', status: 'Offline' },
    ],
    tickets,
    queue: [
      { id: 'C-1', caller: 'Ravi Patel', phone: '+1 (416) 555-0132', reason: 'Billing question', queuedAt: ago(2) },
      { id: 'C-2', caller: 'Emma Wilson', phone: '+1 (647) 555-0187', reason: 'Can’t log in', queuedAt: ago(1) },
      { id: 'C-3', caller: 'Daniel Kim', phone: '+1 (905) 555-0119', reason: 'Order status', queuedAt: now - 40 * 1000 },
    ],
    history: [
      { id: 'H-1', caller: 'Nora Adams', phone: '+1 (416) 555-0145', durationSec: 372, disposition: 'Resolved', ticketId: 'T-1007', notes: 'Refund confirmed on the call.', at: ago(120) },
      { id: 'H-2', caller: 'Liam Carter', phone: '+1 (647) 555-0192', durationSec: 225, disposition: 'Callback needed', ticketId: null, notes: 'Asked for a callback after 4 p.m.', at: ago(200) },
    ],
    canned: CANNED.map((c) => ({ ...c })),
    simNames: ['Sofia Reyes', 'Marcus Webb', 'Hana Sato', 'Owen Clark', 'Lily Chen', 'Noah Patel'],
    simReasons: ['Billing question', 'Can’t log in', 'Order status', 'Refund request', 'App crashing', 'Change of address'],
    simPhones: ['+1 (416) 555-0171', '+1 (647) 555-0148', '+1 (905) 555-0126', '+1 (416) 555-0155', '+1 (647) 555-0119', '+1 (905) 555-0183'],
    simIndex: 0,
  };
}

// --- SLA ---
// Returns { response: {state, dueInMin}, resolution: {state, dueInMin} }
// state: 'met' | 'ok' | 'atrisk' | 'breached'. dueInMin < 0 means overdue by that many minutes.
export function slaFor(ticket, now = Date.now()) {
  const t = SLA_TARGETS[ticket.priority];
  const out = {};
  // response
  if (ticket.firstResponseAt) {
    out.response = { state: 'met', dueInMin: Math.round((ticket.firstResponseAt - (ticket.createdAt + t.responseMin * MIN)) / MIN) };
  } else {
    const due = ticket.createdAt + t.responseMin * MIN;
    const left = due - now;
    const leftMin = Math.round(left / MIN);
    out.response = { state: left < 0 ? 'breached' : left <= 0.25 * t.responseMin * MIN ? 'atrisk' : 'ok', dueInMin: leftMin };
  }
  // resolution
  if (ticket.resolvedAt) {
    out.resolution = { state: 'met', dueInMin: Math.round((ticket.resolvedAt - (ticket.createdAt + t.resolutionMin * MIN)) / MIN) };
  } else {
    const due = ticket.createdAt + t.resolutionMin * MIN;
    const left = due - now;
    out.resolution = { state: left < 0 ? 'breached' : left <= 0.25 * t.resolutionMin * MIN ? 'atrisk' : 'ok', dueInMin: Math.round(left / MIN) };
  }
  return out;
}

// Overall SLA state for a ticket: worst of response/resolution, ignoring 'met'.
export function slaOverall(ticket, now = Date.now()) {
  const s = slaFor(ticket, now);
  if (OPEN_STATUSES.includes(ticket.status)) {
    if (s.response.state === 'breached' || s.resolution.state === 'breached') return 'breached';
    if (s.response.state === 'atrisk' || s.resolution.state === 'atrisk') return 'atrisk';
    return 'ok';
  }
  return 'met';
}

export function openTickets(state) {
  return state.tickets.filter((t) => OPEN_STATUSES.includes(t.status));
}

export function dashboardStats(state, now = Date.now()) {
  const open = openTickets(state);
  const byStatus = {};
  for (const s of STATUSES) byStatus[s] = state.tickets.filter((t) => t.status === s).length;
  let atrisk = 0, breached = 0;
  for (const t of open) {
    const o = slaOverall(t, now);
    if (o === 'atrisk') atrisk++;
    if (o === 'breached') breached++;
  }
  const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
  const resolvedToday = state.tickets.filter((t) => t.status === 'Resolved' && t.resolvedAt && t.resolvedAt >= dayStart.getTime()).length;
  const agentsOnline = state.agents.filter((a) => a.status === 'Available' || a.status === 'On call').length;
  return {
    openCount: open.length, byStatus, atrisk, breached,
    callsWaiting: waitingCalls(state).length, agentsOnline,
    agentsTotal: state.agents.length, resolvedToday,
  };
}

export function agentOpenCount(state, agentName) {
  return state.tickets.filter((t) => t.agent === agentName && OPEN_STATUSES.includes(t.status)).length;
}

// Live figures for the tour's "Today so far" sample (step 3) — computed from
// the current state, never hard-coded, so the tour always matches the desk.
export function tourTodayStats(state, now = Date.now()) {
  const s = dashboardStats(state, now);
  return {
    line: `${s.openCount} open · ${s.atrisk} at risk · ${s.breached} breached · ${s.callsWaiting} calls waiting`,
    resolvedToday: s.resolvedToday,
    breached: s.breached,
  };
}

export function createTicket(state, f, now = Date.now()) {
  const id = 'T-' + state.nextTicketNum++;
  const t = ticket({
    id, customer: f.customer, contact: f.contact, channel: f.channel,
    category: f.category, priority: f.priority, status: 'New', agent: f.agent || null,
    createdAt: now, description: f.description,
    timeline: [{ at: now, text: 'Ticket created' + (f.channel ? ' via ' + f.channel.toLowerCase() : '') }],
  });
  state.tickets.unshift(t);
  return t;
}

export function setTicketStatus(state, id, status, now = Date.now()) {
  const t = state.tickets.find((x) => x.id === id);
  if (!t || t.status === status) return t;
  t.status = status;
  if (status === 'Resolved' && !t.resolvedAt) t.resolvedAt = now;
  // Reopening clears the resolution time; closing a resolved ticket keeps it.
  if (OPEN_STATUSES.includes(status)) t.resolvedAt = null;
  t.timeline.push({ at: now, text: 'Status changed to ' + status });
  return t;
}

export function assignTicket(state, id, agentName, now = Date.now()) {
  const t = state.tickets.find((x) => x.id === id);
  if (!t) return t;
  t.agent = agentName || null;
  t.timeline.push({ at: now, text: agentName ? 'Assigned to ' + agentName : 'Unassigned' });
  return t;
}

export function addNote(state, id, text, author = 'You', now = Date.now()) {
  const t = state.tickets.find((x) => x.id === id);
  if (!t || !text.trim()) return t;
  t.notes.push({ at: now, author, text: text.trim() });
  t.timeline.push({ at: now, text: 'Internal note added by ' + author });
  return t;
}

export function addReply(state, id, text, author = 'You', now = Date.now()) {
  const t = state.tickets.find((x) => x.id === id);
  if (!t || !text.trim()) return t;
  t.replies.push({ at: now, author, text: text.trim() });
  if (!t.firstResponseAt) t.firstResponseAt = now;
  t.timeline.push({ at: now, text: 'Reply sent by ' + author });
  return t;
}

export function setAgentStatus(state, agentId, status) {
  const a = state.agents.find((x) => x.id === agentId);
  if (a) a.status = status;
  return a;
}

export function simulateCall(state, now = Date.now()) {
  const i = state.simIndex % state.simNames.length;
  state.simIndex++;
  const call = {
    id: 'C-' + state.nextCallNum++,
    caller: state.simNames[i], phone: state.simPhones[i],
    reason: state.simReasons[i % state.simReasons.length], queuedAt: now,
  };
  state.queue.push(call);
  return call;
}

// Calls still waiting to be picked up (excludes the one on a live call).
export function waitingCalls(state) {
  return state.queue.filter((c) => !c.onCall);
}

// Answering moves the caller out of the waiting queue into an "on call"
// state: still visible as the active call, but no longer counted as waiting.
// The entry stays in state.queue (flagged) so endCall can still find it, and
// so a reload mid-call returns the caller to the waiting queue — the sheet
// itself is runtime-only, so a stale onCall flag is cleared on load (see app).
export function answerCall(state, callId) {
  const c = state.queue.find((x) => x.id === callId);
  if (c) c.onCall = true;
  return c;
}

export function logCall(state, call, disposition, notes, durationSec, ticketId = null, now = Date.now()) {
  const entry = {
    id: 'H-' + state.nextHistoryNum++,
    caller: call ? call.caller : 'Unknown', phone: call ? call.phone : '',
    durationSec, disposition, ticketId, notes: notes || '', at: now,
  };
  state.history.unshift(entry);
  return entry;
}

export function endCall(state, callId, disposition, notes, durationSec, ticketId = null, now = Date.now()) {
  const idx = state.queue.findIndex((c) => c.id === callId);
  const call = idx >= 0 ? state.queue[idx] : null;
  if (idx >= 0) state.queue.splice(idx, 1);
  return logCall(state, call, disposition, notes, durationSec, ticketId, now);
}

export function formatWait(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}

export function formatDur(sec) {
  const m = Math.floor(sec / 60);
  return `${m}m ${String(sec % 60).padStart(2, '0')}s`;
}

export function formatDue(min) {
  const a = Math.abs(min);
  if (a < 60) return `${a}m`;
  const h = Math.floor(a / 60);
  const m = a % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function timeAgo(ts, now = Date.now()) {
  const d = Math.max(0, now - ts);
  if (d < 60 * 1000) return 'just now';
  if (d < 60 * MIN) return Math.floor(d / MIN) + 'm ago';
  if (d < 24 * 60 * MIN) return Math.floor(d / (60 * MIN)) + 'h ago';
  return new Date(ts).toLocaleDateString();
}
