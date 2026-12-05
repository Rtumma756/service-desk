// ServiceDesk store unit tests — plain node, no dependencies.
// Run: node tests/store.test.mjs  (exit 0 = green)
import * as S from '../store.js';

let failures = 0;
function check(name, ok, extra = '') {
  console.log((ok ? '  PASS ' : '  FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!ok) failures++;
}

const NOW = new Date('2026-12-04T14:00:00').getTime();
const state = S.seedState(NOW);

// 1. Seed counts are exact
check('seed has 9 tickets', state.tickets.length === 9, String(state.tickets.length));
check('seed has 5 agents', state.agents.length === 5);
check('seed has 3 calls waiting', state.queue.length === 3);
check('seed has 2 history entries', state.history.length === 2);
check('seed has 6 canned responses', state.canned.length === 6);

// 2. Dashboard seed numbers are exact
const st = S.dashboardStats(state, NOW);
check('open tickets 6', st.openCount === 6, String(st.openCount));
check('by status New 3', st.byStatus['New'] === 3, String(st.byStatus['New']));
check('by status In progress 2', st.byStatus['In progress'] === 2, String(st.byStatus['In progress']));
check('by status Waiting 1', st.byStatus['Waiting on customer'] === 1, String(st.byStatus['Waiting on customer']));
check('SLA breached 1', st.breached === 1, String(st.breached));
check('SLA at risk 1', st.atrisk === 1, String(st.atrisk));
check('calls waiting 3', st.callsWaiting === 3);
check('agents online 3', st.agentsOnline === 3, String(st.agentsOnline));
check('resolved today 2', st.resolvedToday === 2, String(st.resolvedToday));

// 3. SLA logic
const t1001 = state.tickets.find((t) => t.id === 'T-1001');
check('T-1001 response breached (Urgent 30m, created 40m ago)', S.slaFor(t1001, NOW).response.state === 'breached');
check('T-1001 resolution ok (240m target, 200m left)', S.slaFor(t1001, NOW).resolution.state === 'ok');
check('T-1001 overall breached', S.slaOverall(t1001, NOW) === 'breached');
const t1005 = state.tickets.find((t) => t.id === 'T-1005');
check('T-1005 resolution at risk (90m of 480m left)', S.slaFor(t1005, NOW).resolution.state === 'atrisk');
check('T-1005 overall at risk', S.slaOverall(t1005, NOW) === 'atrisk');
const t1006 = state.tickets.find((t) => t.id === 'T-1006');
check('T-1006 overall ok', S.slaOverall(t1006, NOW) === 'ok');
const t1007 = state.tickets.find((t) => t.id === 'T-1007');
check('T-1007 overall met (resolved)', S.slaOverall(t1007, NOW) === 'met');

// 4. Create a ticket -> counts move
const before = S.dashboardStats(state, NOW).openCount;
const t = S.createTicket(state, {
  customer: 'Test Person', contact: 'test@example.com', channel: 'Email',
  category: 'Billing', priority: 'Low', description: 'Test issue',
}, NOW);
check('new ticket id T-1010', t.id === 'T-1010', t.id);
check('new ticket starts New', t.status === 'New');
check('open count +1 after create', S.dashboardStats(state, NOW).openCount === before + 1);
check('new ticket timeline has creation event', t.timeline.length === 1);

// 5. Status flow moves the ticket and the dashboard
S.setTicketStatus(state, 'T-1010', 'In progress', NOW);
check('status In progress', state.tickets.find((x) => x.id === 'T-1010').status === 'In progress');
check('by status In progress 3', S.dashboardStats(state, NOW).byStatus['In progress'] === 3);
S.setTicketStatus(state, 'T-1010', 'Resolved', NOW);
check('resolved sets resolvedAt', !!state.tickets.find((x) => x.id === 'T-1010').resolvedAt);
check('resolved today 3 after resolving', S.dashboardStats(state, NOW).resolvedToday === 3);
S.setTicketStatus(state, 'T-1010', 'Closed', NOW);
check('closed keeps resolvedAt', !!state.tickets.find((x) => x.id === 'T-1010').resolvedAt);
check('open count back to 6 after close', S.dashboardStats(state, NOW).openCount === 6);

// 6. Reply marks first response and adds to timeline
const t1004 = state.tickets.find((x) => x.id === 'T-1004');
check('T-1004 has no first response yet', t1004.firstResponseAt === null);
S.addReply(state, 'T-1004', 'Hello, looking into it.', 'You', NOW);
check('reply sets firstResponseAt', t1004.firstResponseAt === NOW);
check('reply stored', t1004.replies.length === 1);
check('reply makes response met', S.slaFor(t1004, NOW).response.state === 'met');

// 7. Notes are internal only (stored on notes, not replies)
S.addNote(state, 'T-1004', 'Customer is VIP — prioritise.', 'You', NOW);
check('note stored', t1004.notes.length === 1);
check('note does not count as a reply', t1004.replies.length === 1);

// 8. Assign updates agent open counts
check('Maya open count 2 at seed', S.agentOpenCount(state, 'Maya Chen') === 2);
S.assignTicket(state, 'T-1004', 'Jordan Lee', NOW);
check('Jordan open count 2 after assign', S.agentOpenCount(state, 'Jordan Lee') === 2);
S.assignTicket(state, 'T-1004', null, NOW);
check('unassign drops Jordan back to 1', S.agentOpenCount(state, 'Jordan Lee') === 1);

// 9. Agent status changes dashboard online count
S.setAgentStatus(state, 'a4', 'Available');
check('agents online 4 after Sam Available', S.dashboardStats(state, NOW).agentsOnline === 4);
S.setAgentStatus(state, 'a4', 'Break');
check('agents online back to 3', S.dashboardStats(state, NOW).agentsOnline === 3);

// 10. Simulated call + answer/end flow
const c = S.simulateCall(state, NOW);
check('simulated call queued (4 waiting)', state.queue.length === 4, String(state.queue.length));
check('simulated call has a caller', !!c.caller && !!c.phone);
const h = S.endCall(state, c.id, 'Resolved', 'Fixed on the call.', 180, 'T-1004', NOW);
check('endCall removes from queue (3 waiting)', state.queue.length === 3);
check('history grows to 3', state.history.length === 3);
check('history entry links ticket', h.ticketId === 'T-1004');
check('history entry has disposition + duration', h.disposition === 'Resolved' && h.durationSec === 180);

// 11. Formatting helpers
check('formatWait 134s -> 2m 14s', S.formatWait(134000) === '2m 14s', S.formatWait(134000));
check('formatWait 41s -> 41s', S.formatWait(41000) === '41s');
check('formatDur 372 -> 6m 12s', S.formatDur(372) === '6m 12s', S.formatDur(372));
check('formatDue 90 -> 1h 30m', S.formatDue(90) === '1h 30m', S.formatDue(90));
check('formatDue 45 -> 45m', S.formatDue(45) === '45m');

// 12. Fresh seed is independent (no shared mutation)
const s2 = S.seedState(NOW);
check('fresh seed unaffected by mutations', s2.tickets.length === 9 && s2.queue.length === 3);

// 13. Answering moves the caller out of the waiting queue at once (bug fix:
// the answered caller used to stay listed as waiting until the call was saved)
const s3 = S.seedState(NOW);
check('seed queue 3 waiting', S.waitingCalls(s3).length === 3);
const answered = S.answerCall(s3, 'C-1');
check('answerCall returns the call', !!answered && answered.caller === 'Ravi Patel');
check('waiting drops to 2 right after answer', S.waitingCalls(s3).length === 2);
check('dashboard waiting drops to 2 right after answer', S.dashboardStats(s3, NOW).callsWaiting === 2);
check('answered caller not in the waiting list', !S.waitingCalls(s3).some((c) => c.id === 'C-1'));
check('queue still holds 3 entries (on-call kept so endCall finds it)', s3.queue.length === 3);
check('answerCall on unknown id returns undefined', S.answerCall(s3, 'C-99') === undefined);
const h2 = S.endCall(s3, 'C-1', 'Resolved', 'Fixed on the call.', 120, null, NOW);
check('endCall still removes the answered call', s3.queue.length === 2);
check('endCall logs the right caller', h2.caller === 'Ravi Patel');
check('history grows to 3', s3.history.length === 3);

// 14. Tour step-3 sample figures are computed live, never hard-coded
// (benchmark: every figure derives from the underlying data)
const s4 = S.seedState(NOW);
const tt = S.tourTodayStats(s4, NOW);
check('tour sample line matches seed desk', tt.line === '6 open · 1 at risk · 1 breached · 3 calls waiting', tt.line);
check('tour sample resolved today 2', tt.resolvedToday === 2, String(tt.resolvedToday));
check('tour sample breached 1', tt.breached === 1, String(tt.breached));
S.setTicketStatus(s4, 'T-1001', 'Resolved', NOW);
const tt2 = S.tourTodayStats(s4, NOW);
check('tour sample follows live state (open 5, resolved 3)', tt2.line === '5 open · 1 at risk · 0 breached · 3 calls waiting' && tt2.resolvedToday === 3, tt2.line);

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
