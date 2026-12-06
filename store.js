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

// --- Incident management ---
export const INCIDENT_PRIORITIES = ['P1', 'P2', 'P3', 'P4'];
export const INCIDENT_SEVERITIES = ['Critical', 'Major', 'Minor', 'Cosmetic'];
export const INCIDENT_STATUSES = ['New', 'Triaged', 'In progress', 'Resolved', 'Closed'];
export const INCIDENT_OPEN = ['New', 'Triaged', 'In progress'];
// SLA targets by incident priority (response / resolution, minutes).
export const INCIDENT_SLA = {
  P1: { responseMin: 15, resolutionMin: 240 },
  P2: { responseMin: 30, resolutionMin: 480 },
  P3: { responseMin: 120, resolutionMin: 1440 },
  P4: { responseMin: 240, resolutionMin: 4320 },
};

// --- Change management ---
export const CHANGE_TYPES = ['Standard', 'Normal', 'Emergency'];
export const CHANGE_STATUSES = ['Requested', 'In review', 'Approved', 'Rejected', 'Scheduled', 'Implementing', 'Implemented', 'Reviewed', 'Closed'];
export const CHANGE_RISKS = ['Low', 'Medium', 'High'];
export const SERVICES = ['Checkout API', 'Email service', 'Mobile app', 'Dashboard', 'Help centre', 'Billing'];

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

function incident(o) {
  return {
    id: o.id, title: o.title, priority: o.priority, severity: o.severity,
    status: o.status, service: o.service, reporter: o.reporter || null,
    agent: o.agent || null, createdAt: o.createdAt,
    firstResponseAt: o.firstResponseAt || null, resolvedAt: o.resolvedAt || null,
    description: o.description, linkedTicketIds: o.linkedTicketIds || [],
    timeline: o.timeline || [], notes: o.notes || [],
  };
}

function change(o) {
  return {
    id: o.id, title: o.title, type: o.type, status: o.status, risk: o.risk,
    requester: o.requester || null, agent: o.agent || null,
    affectedServices: o.affectedServices || [], createdAt: o.createdAt,
    scheduledAt: o.scheduledAt || null, implementedAt: o.implementedAt || null,
    rollbackPlan: o.rollbackPlan || '', description: o.description,
    linkedIncidentIds: o.linkedIncidentIds || [], linkedTicketIds: o.linkedTicketIds || [],
    timeline: o.timeline || [],
  };
}

// Seed incidents — realistic spread: a P1 outage in progress, P2s triaged/new,
// one resolved, one closed. Times are relative to `now` so SLA states are
// deterministic at seed (INC-2001/2002 response-breached, INC-2003 ok).
function seedIncidents(now = Date.now()) {
  const ago = (m) => now - m * MIN;
  return [
    incident({
      id: 'INC-2001', title: 'Checkout API down — payments failing', priority: 'P1', severity: 'Critical',
      status: 'In progress', service: 'Checkout API', reporter: 'Monitoring alert', agent: 'Maya Chen',
      createdAt: ago(55), description: 'Checkout API returns 500s on payment authorisation. EU customers cannot complete orders — same outage as ticket T-1006.',
      linkedTicketIds: ['T-1006'],
      timeline: [
        { at: ago(55), text: 'Incident raised by monitoring — checkout error rate over 40%' },
        { at: ago(40), text: 'Triaged — P1, Maya Chen paged in' },
        { at: ago(30), text: 'Status quo: payment provider confirmed healthy, fault is in our retry logic' },
      ],
    }),
    incident({
      id: 'INC-2002', title: 'Password reset emails delayed', priority: 'P2', severity: 'Major',
      status: 'Triaged', service: 'Email service', reporter: 'Tom Becker', agent: 'Jordan Lee',
      createdAt: ago(90), description: 'Reset links take over an hour to arrive. Customers cannot log in — see ticket T-1002.',
      linkedTicketIds: ['T-1002'],
      timeline: [
        { at: ago(90), text: 'Incident raised from ticket T-1002' },
        { at: ago(60), text: 'Triaged — mail queue backlog confirmed, provider ticket open' },
      ],
    }),
    incident({
      id: 'INC-2003', title: 'Mobile app crashes on photo upload', priority: 'P2', severity: 'Major',
      status: 'New', service: 'Mobile app', reporter: 'Aisha Khan', agent: null,
      createdAt: ago(20), description: 'The app closes every time a photo is uploaded from a phone — see ticket T-1003.',
      linkedTicketIds: ['T-1003'],
      timeline: [{ at: ago(20), text: 'Incident raised from ticket T-1003' }],
    }),
    incident({
      id: 'INC-2004', title: 'Dashboard charts load slowly', priority: 'P3', severity: 'Minor',
      status: 'Resolved', service: 'Dashboard', reporter: 'Laura Jensen', agent: 'Priya Nair',
      createdAt: ago(900), firstResponseAt: ago(840), resolvedAt: ago(60),
      description: 'Dashboard charts took 20+ seconds to load at peak times.',
      linkedTicketIds: [],
      timeline: [
        { at: ago(900), text: 'Incident raised' },
        { at: ago(840), text: 'Triaged — slow queries on the reporting database' },
        { at: ago(60), text: 'Resolved — query cache added, load time under 2s' },
      ],
    }),
    incident({
      id: 'INC-2005', title: 'Typo in the help centre footer', priority: 'P4', severity: 'Cosmetic',
      status: 'Closed', service: 'Help centre', reporter: 'Chris Novak', agent: 'Sam Rivera',
      createdAt: ago(2000), firstResponseAt: ago(1900), resolvedAt: ago(1800),
      description: '“Copright” in the help centre footer.',
      linkedTicketIds: [],
      timeline: [
        { at: ago(2000), text: 'Incident raised' },
        { at: ago(1800), text: 'Resolved — copy fixed' },
        { at: ago(1700), text: 'Closed' },
      ],
    }),
  ];
}

// Seed changes — one in every part of the lifecycle, so the schedule and the
// approval queue are populated on first load.
function seedChanges(now = Date.now()) {
  const ago = (m) => now - m * MIN;
  const DAY = 24 * 60 * MIN;
  return [
    change({
      id: 'CHG-3001', title: 'Upgrade database to Postgres 16', type: 'Normal', status: 'In review',
      risk: 'High', requester: 'Maya Chen', agent: 'Maya Chen', affectedServices: ['Dashboard'],
      createdAt: ago(300), scheduledAt: null,
      rollbackPlan: 'Restore from the pre-upgrade snapshot; rollback script db/rollback-16.sql. Estimated restore time 20 minutes.',
      description: 'Upgrade the reporting database to Postgres 16 for the slow dashboard queries behind INC-2004.',
      linkedIncidentIds: ['INC-2004'], linkedTicketIds: [],
      timeline: [
        { at: ago(300), text: 'Change requested by Maya Chen' },
        { at: ago(240), text: 'Submitted for CAB review' },
      ],
    }),
    change({
      id: 'CHG-3002', title: 'Rotate API keys (quarterly)', type: 'Standard', status: 'Scheduled',
      risk: 'Low', requester: 'Jordan Lee', agent: 'Jordan Lee', affectedServices: ['Checkout API'],
      createdAt: ago(500), scheduledAt: now + 2 * DAY,
      rollbackPlan: 'Old keys stay valid for 24 hours after rotation; re-issue from the vault if a service fails to pick up the new key.',
      description: 'Quarterly rotation of service API keys. Pre-approved standard change — no CAB needed.',
      linkedIncidentIds: [], linkedTicketIds: [],
      timeline: [
        { at: ago(500), text: 'Change requested by Jordan Lee' },
        { at: ago(480), text: 'Approved as a standard change' },
        { at: ago(470), text: 'Scheduled' },
      ],
    }),
    change({
      id: 'CHG-3003', title: 'Migrate email provider to new SMTP relay', type: 'Normal', status: 'Approved',
      risk: 'Medium', requester: 'Priya Nair', agent: 'Priya Nair', affectedServices: ['Email service'],
      createdAt: ago(700), scheduledAt: now + 4 * DAY,
      rollbackPlan: 'Point DNS back to the old relay; the old relay stays warm for 7 days.',
      description: 'Move outbound mail to the new SMTP relay to clear the backlog behind INC-2002.',
      linkedIncidentIds: ['INC-2002'], linkedTicketIds: [],
      timeline: [
        { at: ago(700), text: 'Change requested by Priya Nair' },
        { at: ago(600), text: 'CAB approved — risk accepted, rollback tested' },
      ],
    }),
    change({
      id: 'CHG-3004', title: 'Update help centre copy', type: 'Standard', status: 'Implemented',
      risk: 'Low', requester: 'Sam Rivera', agent: 'Sam Rivera', affectedServices: ['Help centre'],
      createdAt: ago(1600), scheduledAt: ago(1500), implementedAt: ago(1400),
      rollbackPlan: 'Re-publish the previous copy from the content history.',
      description: 'Fix the footer typo from INC-2005 and refresh the getting-started page.',
      linkedIncidentIds: ['INC-2005'], linkedTicketIds: [],
      timeline: [
        { at: ago(1600), text: 'Change requested by Sam Rivera' },
        { at: ago(1500), text: 'Scheduled' },
        { at: ago(1400), text: 'Implemented — copy live' },
      ],
    }),
    change({
      id: 'CHG-3005', title: 'Hotfix: checkout payment retry logic', type: 'Emergency', status: 'Implementing',
      risk: 'High', requester: 'Maya Chen', agent: 'Maya Chen', affectedServices: ['Checkout API'],
      createdAt: ago(45), scheduledAt: ago(30),
      rollbackPlan: 'Revert to the previous payment retry code (tag v2.14.3) and switch off the retry flag. Rollback takes under 5 minutes.',
      description: 'Emergency fix for the checkout outage in INC-2001 — retry logic hammers the provider and times out.',
      linkedIncidentIds: ['INC-2001'], linkedTicketIds: ['T-1006'],
      timeline: [
        { at: ago(45), text: 'Emergency change requested by Maya Chen' },
        { at: ago(40), text: 'Emergency approval — duty manager' },
        { at: ago(30), text: 'Implementing — fix deploying to staging first' },
      ],
    }),
    change({
      id: 'CHG-3006', title: 'Enable dark mode on dashboard', type: 'Normal', status: 'Requested',
      risk: 'Medium', requester: 'Chris Novak', agent: null, affectedServices: ['Dashboard'],
      createdAt: ago(120), scheduledAt: null,
      rollbackPlan: 'Feature flag off — dark mode is behind the ui.dark-mode flag, one click to revert.',
      description: 'Ship the dark mode customers keep asking for (see ticket T-1004) behind a feature flag.',
      linkedIncidentIds: [], linkedTicketIds: ['T-1004'],
      timeline: [{ at: ago(120), text: 'Change requested by Chris Novak' }],
    }),
  ];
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
    nextIncidentNum: 2006,
    nextChangeNum: 3007,
    incidents: seedIncidents(now),
    changes: seedChanges(now),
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

// --- Incident SLA (same shape as ticket SLA, keyed by P1–P4 targets) ---
export function incidentSlaFor(inc, now = Date.now()) {
  const t = INCIDENT_SLA[inc.priority];
  const out = {};
  if (inc.firstResponseAt) {
    out.response = { state: 'met', dueInMin: Math.round((inc.firstResponseAt - (inc.createdAt + t.responseMin * MIN)) / MIN) };
  } else {
    const due = inc.createdAt + t.responseMin * MIN;
    const left = due - now;
    out.response = { state: left < 0 ? 'breached' : left <= 0.25 * t.responseMin * MIN ? 'atrisk' : 'ok', dueInMin: Math.round(left / MIN) };
  }
  if (inc.resolvedAt) {
    out.resolution = { state: 'met', dueInMin: Math.round((inc.resolvedAt - (inc.createdAt + t.resolutionMin * MIN)) / MIN) };
  } else {
    const due = inc.createdAt + t.resolutionMin * MIN;
    const left = due - now;
    out.resolution = { state: left < 0 ? 'breached' : left <= 0.25 * t.resolutionMin * MIN ? 'atrisk' : 'ok', dueInMin: Math.round(left / MIN) };
  }
  return out;
}

export function incidentSlaOverall(inc, now = Date.now()) {
  const s = incidentSlaFor(inc, now);
  if (INCIDENT_OPEN.includes(inc.status)) {
    if (s.response.state === 'breached' || s.resolution.state === 'breached') return 'breached';
    if (s.response.state === 'atrisk' || s.resolution.state === 'atrisk') return 'atrisk';
    return 'ok';
  }
  return 'met';
}

export function openIncidents(state) {
  return (state.incidents || []).filter((i) => INCIDENT_OPEN.includes(i.status));
}

export function incidentStats(state, now = Date.now()) {
  const open = openIncidents(state);
  const byStatus = {};
  for (const s of INCIDENT_STATUSES) byStatus[s] = (state.incidents || []).filter((i) => i.status === s).length;
  let atrisk = 0, breached = 0;
  for (const i of open) {
    const o = incidentSlaOverall(i, now);
    if (o === 'atrisk') atrisk++;
    if (o === 'breached') breached++;
  }
  return {
    openCount: open.length, byStatus, atrisk, breached,
    p1p2Open: open.filter((i) => i.priority === 'P1' || i.priority === 'P2').length,
    p1Open: open.filter((i) => i.priority === 'P1').length,
  };
}

// Changes awaiting CAB approval + changes scheduled in the next 7 days.
export function changeStats(state, now = Date.now()) {
  const changes = state.changes || [];
  const byStatus = {};
  for (const s of CHANGE_STATUSES) byStatus[s] = changes.filter((c) => c.status === s).length;
  const weekEnd = now + 7 * 24 * 60 * MIN;
  const thisWeek = changes.filter((c) => c.status === 'Scheduled' && c.scheduledAt && c.scheduledAt >= now && c.scheduledAt <= weekEnd);
  return {
    total: changes.length, byStatus,
    awaitingApproval: byStatus['In review'] || 0,
    scheduledThisWeek: thisWeek.length,
    scheduledThisWeekList: thisWeek.slice().sort((a, b) => a.scheduledAt - b.scheduledAt),
  };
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
  const inc = incidentStats(state, now);
  const chg = changeStats(state, now);
  return {
    openCount: open.length, byStatus, atrisk, breached,
    callsWaiting: waitingCalls(state).length, agentsOnline,
    agentsTotal: state.agents.length, resolvedToday,
    incidentsOpen: inc.openCount, incidentsP1P2: inc.p1p2Open, incidentsP1: inc.p1Open,
    incidentsBreached: inc.breached, incidentsAtrisk: inc.atrisk, incidentsByStatus: inc.byStatus,
    changesAwaiting: chg.awaitingApproval, changesThisWeek: chg.scheduledThisWeek,
    changesByStatus: chg.byStatus,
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

// --- Incidents ---
export function createIncident(state, f, now = Date.now()) {
  const id = 'INC-' + state.nextIncidentNum++;
  const inc = incident({
    id, title: f.title, priority: f.priority, severity: f.severity,
    status: 'New', service: f.service, reporter: f.reporter || 'You',
    agent: f.agent || null, createdAt: now, description: f.description,
    linkedTicketIds: f.linkedTicketIds ? [...f.linkedTicketIds] : [],
    timeline: [{ at: now, text: 'Incident raised' + (f.fromTicketId ? ' from ticket ' + f.fromTicketId : '') }],
  });
  state.incidents.unshift(inc);
  return inc;
}

export function setIncidentStatus(state, id, status, now = Date.now()) {
  const inc = (state.incidents || []).find((x) => x.id === id);
  if (!inc || inc.status === status) return inc;
  inc.status = status;
  // Triage is the first response — it marks the response SLA met.
  if (status !== 'New' && !inc.firstResponseAt) inc.firstResponseAt = now;
  if (status === 'Resolved' && !inc.resolvedAt) inc.resolvedAt = now;
  if (INCIDENT_OPEN.includes(status)) inc.resolvedAt = null;
  inc.timeline.push({ at: now, text: 'Status changed to ' + status });
  return inc;
}

export function addIncidentNote(state, id, text, author = 'You', now = Date.now()) {
  const inc = (state.incidents || []).find((x) => x.id === id);
  if (!inc || !text.trim()) return inc;
  inc.notes.push({ at: now, author, text: text.trim() });
  inc.timeline.push({ at: now, text: 'Internal note added by ' + author });
  return inc;
}

export function linkIncidentTicket(state, incidentId, ticketId, now = Date.now()) {
  const inc = (state.incidents || []).find((x) => x.id === incidentId);
  const t = state.tickets.find((x) => x.id === ticketId);
  if (!inc || !t) return inc;
  if (!inc.linkedTicketIds.includes(ticketId)) {
    inc.linkedTicketIds.push(ticketId);
    inc.timeline.push({ at: now, text: 'Linked ticket ' + ticketId });
  }
  return inc;
}

export function unlinkIncidentTicket(state, incidentId, ticketId, now = Date.now()) {
  const inc = (state.incidents || []).find((x) => x.id === incidentId);
  if (!inc) return inc;
  inc.linkedTicketIds = inc.linkedTicketIds.filter((x) => x !== ticketId);
  inc.timeline.push({ at: now, text: 'Unlinked ticket ' + ticketId });
  return inc;
}

// A ticket escalates to an incident: the incident is created linked to the
// ticket, and the ticket's timeline records the escalation.
export function escalateTicketToIncident(state, ticketId, f, now = Date.now()) {
  const t = state.tickets.find((x) => x.id === ticketId);
  if (!t) return null;
  const inc = createIncident(state, {
    title: f.title || t.description, priority: f.priority || 'P2',
    severity: f.severity || 'Major', service: f.service || 'Checkout API',
    reporter: t.customer, description: f.description || t.description, fromTicketId: ticketId,
    linkedTicketIds: [ticketId],
  }, now);
  t.timeline.push({ at: now, text: 'Escalated to incident ' + inc.id });
  return inc;
}

// --- Changes ---
export function createChange(state, f, now = Date.now()) {
  const id = 'CHG-' + state.nextChangeNum++;
  const c = change({
    id, title: f.title, type: f.type, status: 'Requested', risk: f.risk,
    requester: f.requester || 'You', agent: f.agent || null,
    affectedServices: f.affectedServices ? [...f.affectedServices] : [],
    createdAt: now, scheduledAt: f.scheduledAt || null,
    rollbackPlan: f.rollbackPlan || '', description: f.description,
    linkedIncidentIds: f.linkedIncidentIds ? [...f.linkedIncidentIds] : [],
    linkedTicketIds: f.linkedTicketIds ? [...f.linkedTicketIds] : [],
    timeline: [{ at: now, text: 'Change requested by ' + (f.requester || 'You') }],
  });
  state.changes.unshift(c);
  return c;
}

export function setChangeStatus(state, id, status, now = Date.now()) {
  const c = (state.changes || []).find((x) => x.id === id);
  if (!c || c.status === status) return c;
  c.status = status;
  if (status === 'Implemented' && !c.implementedAt) c.implementedAt = now;
  const label = status === 'Approved' ? 'CAB approved' : status === 'Rejected' ? 'CAB rejected' : 'Status changed to ' + status;
  c.timeline.push({ at: now, text: label });
  return c;
}

export function linkChangeIncident(state, changeId, incidentId, now = Date.now()) {
  const c = (state.changes || []).find((x) => x.id === changeId);
  const inc = (state.incidents || []).find((x) => x.id === incidentId);
  if (!c || !inc) return c;
  if (!c.linkedIncidentIds.includes(incidentId)) {
    c.linkedIncidentIds.push(incidentId);
    c.timeline.push({ at: now, text: 'Linked incident ' + incidentId });
  }
  return c;
}

export function unlinkChangeIncident(state, changeId, incidentId, now = Date.now()) {
  const c = (state.changes || []).find((x) => x.id === changeId);
  if (!c) return c;
  c.linkedIncidentIds = c.linkedIncidentIds.filter((x) => x !== incidentId);
  c.timeline.push({ at: now, text: 'Unlinked incident ' + incidentId });
  return c;
}

export function linkChangeTicket(state, changeId, ticketId, now = Date.now()) {
  const c = (state.changes || []).find((x) => x.id === changeId);
  const t = state.tickets.find((x) => x.id === ticketId);
  if (!c || !t) return c;
  if (!c.linkedTicketIds.includes(ticketId)) {
    c.linkedTicketIds.push(ticketId);
    c.timeline.push({ at: now, text: 'Linked ticket ' + ticketId });
  }
  return c;
}

export function unlinkChangeTicket(state, changeId, ticketId, now = Date.now()) {
  const c = (state.changes || []).find((x) => x.id === changeId);
  if (!c) return c;
  c.linkedTicketIds = c.linkedTicketIds.filter((x) => x !== ticketId);
  c.timeline.push({ at: now, text: 'Unlinked ticket ' + ticketId });
  return c;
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
