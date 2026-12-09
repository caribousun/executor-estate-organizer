/* Executor's Estate Organizer — pure logic module.
   Shared by app.js (browser) and the Node test suites. No DOM, no
   storage globals of its own: storage is injected. Money is integer
   cents everywhere. */
'use strict';

const PRODUCT_ID = 'executor-estate-organizer';
const STORAGE_KEY = 'executor-estate-organizer:v1';
const BACKUP_KIND = 'tuckory-backup';
const BACKUP_VERSION = 1;

const PHASES = [
  { id: 'phase1', n: 1, name: 'First 48 Hours', short: '48 Hours' },
  { id: 'phase2', n: 2, name: 'First Month', short: 'First Month' },
  { id: 'phase3', n: 3, name: 'Settling', short: 'Settling' },
  { id: 'phase4', n: 4, name: 'Closing', short: 'Closing' }
];

const EXPENSE_CATEGORIES = [
  'Funeral & burial', 'Court & legal', 'Property care',
  'Professional services', 'Mail & admin', 'Taxes', 'Other'
];

const TASK_CATALOG = [
  /* Phase 1 · First 48 Hours */
  ['phase1', 'Locate the will and any codicils'],
  ['phase1', 'Secure the home: locks, valuables, mail hold'],
  ['phase1', 'Notify immediate family'],
  ['phase1', 'Contact the funeral home and confirm arrangements'],
  ['phase1', 'Call the estate attorney'],
  ['phase1', 'Notify the employer and any pension administrator'],
  ['phase1', 'Arrange care for pets and dependents'],
  ['phase1', 'Find insurance policies (life, home, auto)'],
  ['phase1', 'Gather the facts needed for death certificates'],
  ['phase1', 'Start the call log — every call, every confirmation number'],
  /* Phase 2 · First Month */
  ['phase2', 'Order certified death certificates'],
  ['phase2', 'File the will with the probate court'],
  ['phase2', 'Open an estate bank account (get the EIN first)'],
  ['phase2', 'Notify Social Security'],
  ['phase2', 'Notify banks, insurers, and lenders in writing'],
  ['phase2', 'Redirect mail with USPS and watch it daily'],
  ['phase2', 'Record key dates and claim deadlines'],
  ['phase2', 'Pause or cancel subscriptions and memberships'],
  /* Phase 3 · Settling */
  ['phase3', 'Complete the asset and account inventory'],
  ['phase3', 'Record property deeds and vehicle titles'],
  ['phase3', 'Run the digital-asset hunt (email, cloud, loyalty, crypto)'],
  ['phase3', 'Keep the expense ledger current, receipts filed'],
  ['phase3', 'Log every creditor claim — and verify before paying'],
  ['phase3', 'File required income and estate tax returns'],
  ['phase3', 'Maintain and insure the property until it transfers'],
  /* Phase 4 · Closing */
  ['phase4', 'Pay verified claims in full and record them'],
  ['phase4', 'Record every distribution with date and method'],
  ['phase4', 'Build the final accounting and confirm $0 remaining'],
  ['phase4', 'Collect signed beneficiary receipts'],
  ['phase4', 'File the closing statement with the court'],
  ['phase4', 'Store the complete file somewhere safe']
];

let uidCounter = 0;
function uid(prefix) {
  uidCounter += 1;
  return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + uidCounter.toString(36) +
    '-' + Math.floor(Math.random() * 1e6).toString(36);
}

function defaultTasks() {
  return TASK_CATALOG.map(function (row, i) {
    return { id: 'task-' + (i + 1), phase: row[0], label: row[1], done: false, note: '' };
  });
}

function emptyRecord() {
  return {
    estate: {
      decedent: '', dateOfDeath: '', county: '', state: '', caseNumber: '', executor: '',
      recordKeeper: '', mode: 'settling'
    },
    contacts: [],
    documents: [],
    tasks: defaultTasks(),
    calls: [],
    certificates: { ordered: 0, sent: [] },
    assets: [],
    expenses: [],
    claims: [],
    distributions: [],
    wishes: { funeralBurial: '', servicePreferences: '', personalInstructions: '', pointers: '' },
    activity: [],
    sampleMode: false,
    lastBackupAt: null,
    backupReminderDismissedFor: null
  };
}

/* The fictional Bennett estate from the printed organizer, with the
   same hand-checked numbers, so buyers can watch the math work. */
function sampleRecord() {
  const r = emptyRecord();
  r.sampleMode = true;
  r.estate = {
    decedent: 'Harold Bennett (fictional example)',
    dateOfDeath: '2026-10-14',
    county: 'Example County', state: 'UT', caseNumber: 'PR-2026-0000 (example)',
    executor: 'Margaret Bennett (fictional)',
    recordKeeper: 'Margaret Bennett (fictional)',
    mode: 'settling'
  };
  r.contacts = [
    { id: 'c1', role: 'Executor', name: 'Margaret Bennett', org: '', phone: '555-0101', email: '', notes: 'Spouse of the deceased. Fictional.' },
    { id: 'c2', role: 'Estate attorney', name: 'Daniel Reyes', org: 'Reyes Law (fictional)', phone: '555-0142', email: '', notes: 'Probate counsel.' },
    { id: 'c3', role: 'CPA', name: 'Priya Nair', org: 'Nair Accounting (fictional)', phone: '555-0177', email: '', notes: 'Final tax return.' },
    { id: 'c4', role: 'Funeral home', name: '—', org: 'Valley Funeral Home (fictional)', phone: '555-0119', email: '', notes: 'Arrangements and certificates.' },
    { id: 'c5', role: 'Bank', name: '—', org: 'First Example Bank (fictional)', phone: '555-0130', email: '', notes: 'Estate account ending 4417.' }
  ];
  r.documents = [
    { id: 'd1', name: 'Last will and testament', location: 'Home safe, top shelf', notes: 'Original; copy with attorney.' },
    { id: 'd2', name: 'House deed', location: 'Home safe, folder 2', notes: '' },
    { id: 'd3', name: 'Life insurance policy', location: 'Desk drawer, insurance folder', notes: 'Policy no. EX-100234 (fictional).' },
    { id: 'd4', name: 'Vehicle title', location: 'Home safe, folder 3', notes: '2019 pickup.' },
    { id: 'd5', name: 'Death certificates (certified)', location: 'Estate binder, front pocket', notes: 'See certificate tracker.' }
  ];
  const doneIds = ['task-1', 'task-2', 'task-3', 'task-4', 'task-5', 'task-6', 'task-8', 'task-9', 'task-10',
    'task-11', 'task-12', 'task-13', 'task-14', 'task-15', 'task-16', 'task-17', 'task-18',
    'task-19', 'task-20', 'task-21', 'task-22', 'task-23', 'task-24', 'task-25',
    'task-26', 'task-27', 'task-28', 'task-29'];
  r.tasks.forEach(function (t) { t.done = doneIds.indexOf(t.id) >= 0; });
  r.calls = [
    { id: 'call1', date: '2026-10-15', institution: 'Valley Funeral Home (fictional)', person: 'S. Ortiz', phone: '555-0119', reason: 'Arrangements and certificate order', outcome: '10 certified copies ordered', confirmation: 'FH-2210', followUp: '' },
    { id: 'call2', date: '2026-10-21', institution: 'First Example Bank (fictional)', person: 'J. Park', phone: '555-0130', reason: 'Open estate account', outcome: 'Account opened; debit card declined', confirmation: 'EST-4417', followUp: '' },
    { id: 'call3', date: '2026-10-28', institution: 'Example Life Insurance (fictional)', person: 'Claims dept.', phone: '555-0161', reason: 'Life claim filed', outcome: 'Claim approved, payment pending', confirmation: 'CLM-88412', followUp: '2026-11-15' }
  ];
  r.certificates = {
    ordered: 10,
    sent: [
      { id: 's1', recipient: 'Probate court', count: 2, date: '2026-10-22' },
      { id: 's2', recipient: 'First Example Bank', count: 1, date: '2026-10-21' },
      { id: 's3', recipient: 'Example Life Insurance', count: 1, date: '2026-10-28' },
      { id: 's4', recipient: 'Social Security', count: 1, date: '2026-10-30' },
      { id: 's5', recipient: 'Pension administrator', count: 1, date: '2026-11-02' },
      { id: 's6', recipient: 'Credit union', count: 1, date: '2026-11-04' }
    ]
  };
  r.assets = [
    { id: 'a1', name: 'Checking account', type: 'Bank account', valueCents: 1240822, status: 'Collected', notes: 'First Example Bank.' },
    { id: 'a2', name: 'Savings & investments', type: 'Bank account', valueCents: 3580534, status: 'Collected', notes: '' },
    { id: 'a3', name: 'Residence, 12 Example Lane', type: 'Real property', valueCents: 21250000, status: 'Sold', notes: 'Sold to family buyer.' },
    { id: 'a4', name: '2019 pickup truck', type: 'Vehicle', valueCents: 840000, status: 'Sold', notes: '' },
    { id: 'a5', name: 'Tax refund & final deposits', type: 'Other', valueCents: 193620, status: 'Collected', notes: '' }
  ];
  r.expenses = [
    { id: 'e1', date: '2026-10-16', payee: 'Valley Funeral Home', category: 'Funeral & burial', amountCents: 745000, notes: 'Funeral services.' },
    { id: 'e2', date: '2026-10-17', payee: 'Example Cemetery', category: 'Funeral & burial', amountCents: 50000, notes: 'Plot.' },
    { id: 'e3', date: '2026-10-17', payee: 'Example Cemetery', category: 'Funeral & burial', amountCents: 17500, notes: 'Burial vault.' },
    { id: 'e4', date: '2026-10-21', payee: 'County vital records', category: 'Court & legal', amountCents: 22000, notes: '10 certified copies × $22.' },
    { id: 'e5', date: '2026-10-22', payee: 'Probate court', category: 'Court & legal', amountCents: 38800, notes: 'Filing fee.' },
    { id: 'e6', date: '2026-10-29', payee: 'Reyes Law', category: 'Court & legal', amountCents: 38000, notes: 'Consultation.' },
    { id: 'e7', date: '2026-11-05', payee: 'GreenScape (fictional)', category: 'Property care', amountCents: 61244, notes: 'Lawn and cleanup.' },
    { id: 'e8', date: '2026-11-12', payee: 'Utility company', category: 'Property care', amountCents: 46600, notes: 'Utilities while settling.' },
    { id: 'e9', date: '2026-11-18', payee: 'Nair Accounting', category: 'Professional services', amountCents: 42500, notes: 'Tax consultation.' },
    { id: 'e10', date: '2026-11-20', payee: 'Post office', category: 'Mail & admin', amountCents: 6430, notes: 'Postage and certified mail.' }
  ];
  r.claims = [
    { id: 'cl1', creditor: 'Example Card Services', claimedCents: 231755, paidCents: 231755, status: 'Paid', dueDate: '2027-01-15', notes: 'Verified against statements.' },
    { id: 'cl2', creditor: 'Example Medical Center', claimedCents: 128419, paidCents: 128419, status: 'Paid', dueDate: '2027-01-15', notes: 'Final bill after insurance.' },
    { id: 'cl3', creditor: 'Example Cable Co.', claimedCents: 9640, paidCents: 0, status: 'Not owed', dueDate: '', notes: 'Service ended before the billed period — verified, not owed.' }
  ];
  r.distributions = [
    { id: 'dist1', beneficiary: 'Margaret Bennett', date: '2026-12-20', amountCents: 12838364, method: 'Estate check', notes: 'Residuary share 1 of 2.' },
    { id: 'dist2', beneficiary: 'Thomas Bennett', date: '2026-12-20', amountCents: 12838364, method: 'Estate check', notes: 'Residuary share 2 of 2.' }
  ];
  r.wishes = {
    funeralBurial: 'Simple graveside service, then burial at Example Cemetery in the family plot. (Fictional example.)',
    servicePreferences: 'No formal viewing. Flowers from the garden if in season; otherwise none.',
    personalInstructions: 'Letters to Margaret and Thomas are written and sealed in the home safe, top shelf, to be opened after the service.',
    pointers: 'Will, deed, and policy locations are listed under People & Papers. Safe combination is held by the estate attorney.'
  };
  r.activity = [
    { id: 'act-s1', at: '2026-10-15T09:12:00.000Z', section: 'Calls', action: 'Added', description: 'Valley Funeral Home (fictional) · 2026-10-15', by: 'Margaret Bennett (fictional)' },
    { id: 'act-s2', at: '2026-10-16T14:03:00.000Z', section: 'Expenses', action: 'Added', description: 'Valley Funeral Home — $7,450.00', by: 'Margaret Bennett (fictional)' },
    { id: 'act-s3', at: '2026-10-21T10:44:00.000Z', section: 'Certificates', action: 'Updated', description: 'Certified copies ordered set to 10', by: 'Margaret Bennett (fictional)' },
    { id: 'act-s4', at: '2026-11-20T16:20:00.000Z', section: 'Expenses', action: 'Added', description: 'Post office — $64.30', by: 'Margaret Bennett (fictional)' },
    { id: 'act-s5', at: '2026-12-20T11:05:00.000Z', section: 'Distributions', action: 'Added', description: 'Margaret Bennett — $128,383.64', by: 'Margaret Bennett (fictional)' },
    { id: 'act-s6', at: '2026-12-20T11:06:00.000Z', section: 'Distributions', action: 'Added', description: 'Thomas Bennett — $128,383.64', by: 'Margaret Bennett (fictional)' }
  ];
  return r;
}

/* ---------- normalization (used by storage load AND backup import) ---------- */
function str(v) { return typeof v === 'string' ? v : ''; }
function cents(v) { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : 0; }
function arr(v) { return Array.isArray(v) ? v : []; }

function normalize(raw) {
  const r = emptyRecord();
  if (!raw || typeof raw !== 'object') return r;
  const e = raw.estate || {};
  r.estate = {
    decedent: str(e.decedent), dateOfDeath: str(e.dateOfDeath), county: str(e.county),
    state: str(e.state), caseNumber: str(e.caseNumber), executor: str(e.executor),
    recordKeeper: str(e.recordKeeper),
    mode: e.mode === 'planning' ? 'planning' : 'settling'
  };
  r.contacts = arr(raw.contacts).map(function (c, i) {
    c = c || {};
    return { id: str(c.id) || 'c' + i, role: str(c.role), name: str(c.name), org: str(c.org), phone: str(c.phone), email: str(c.email), notes: str(c.notes) };
  });
  r.documents = arr(raw.documents).map(function (d, i) {
    d = d || {};
    return { id: str(d.id) || 'd' + i, name: str(d.name), location: str(d.location), notes: str(d.notes) };
  });
  const savedTasks = arr(raw.tasks);
  r.tasks = defaultTasks().map(function (t) {
    const s = savedTasks.find(function (x) { return x && x.id === t.id; });
    if (s) { t.done = !!s.done; t.note = str(s.note); }
    return t;
  });
  r.calls = arr(raw.calls).map(function (c, i) {
    c = c || {};
    return { id: str(c.id) || 'call' + i, date: str(c.date), institution: str(c.institution), person: str(c.person), phone: str(c.phone), reason: str(c.reason), outcome: str(c.outcome), confirmation: str(c.confirmation), followUp: str(c.followUp) };
  });
  const cert = raw.certificates || {};
  r.certificates = {
    ordered: Math.max(0, cents(cert.ordered)),
    sent: arr(cert.sent).map(function (s, i) {
      s = s || {};
      return { id: str(s.id) || 's' + i, recipient: str(s.recipient), count: Math.max(0, cents(s.count)), date: str(s.date) };
    })
  };
  r.assets = arr(raw.assets).map(function (a, i) {
    a = a || {};
    return { id: str(a.id) || 'a' + i, name: str(a.name), type: str(a.type), valueCents: cents(a.valueCents), status: str(a.status), notes: str(a.notes) };
  });
  r.expenses = arr(raw.expenses).map(function (x, i) {
    x = x || {};
    return { id: str(x.id) || 'e' + i, date: str(x.date), payee: str(x.payee), category: EXPENSE_CATEGORIES.indexOf(x.category) >= 0 ? x.category : 'Other', amountCents: cents(x.amountCents), notes: str(x.notes) };
  });
  r.claims = arr(raw.claims).map(function (c, i) {
    c = c || {};
    return { id: str(c.id) || 'cl' + i, creditor: str(c.creditor), claimedCents: cents(c.claimedCents), paidCents: cents(c.paidCents), status: str(c.status), dueDate: str(c.dueDate), notes: str(c.notes) };
  });
  r.distributions = arr(raw.distributions).map(function (d, i) {
    d = d || {};
    return { id: str(d.id) || 'dist' + i, beneficiary: str(d.beneficiary), date: str(d.date), amountCents: cents(d.amountCents), method: str(d.method), notes: str(d.notes) };
  });
  const w = raw.wishes || {};
  r.wishes = {
    funeralBurial: str(w.funeralBurial), servicePreferences: str(w.servicePreferences),
    personalInstructions: str(w.personalInstructions), pointers: str(w.pointers)
  };
  r.activity = arr(raw.activity).map(function (a, i) {
    a = a || {};
    return { id: str(a.id) || 'act' + i, at: str(a.at), section: str(a.section), action: str(a.action), description: str(a.description), by: str(a.by) };
  });
  r.sampleMode = !!raw.sampleMode;
  r.lastBackupAt = typeof raw.lastBackupAt === 'string' ? raw.lastBackupAt : null;
  r.backupReminderDismissedFor = typeof raw.backupReminderDismissedFor === 'string' ? raw.backupReminderDismissedFor : null;
  return r;
}

/* ---------- money helpers ---------- */
function parseMoney(text) {
  if (typeof text === 'number') return Math.round(text * 100);
  const clean = String(text == null ? '' : text).replace(/[^0-9.\-]/g, '');
  if (!clean) return 0;
  const n = Number(clean);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}
function formatMoney(c) {
  const neg = c < 0; const a = Math.abs(c);
  const dollars = Math.floor(a / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const rem = String(a % 100).padStart(2, '0');
  return (neg ? '-$' : '$') + dollars + '.' + rem;
}

/* ---------- computed figures ---------- */
function sumCents(list, key) {
  return list.reduce(function (s, x) { return s + (x[key] || 0); }, 0);
}
function assetTotal(r) { return sumCents(r.assets, 'valueCents'); }
function expenseTotal(r) { return sumCents(r.expenses, 'amountCents'); }
function expenseByCategory(r) {
  const out = {};
  EXPENSE_CATEGORIES.forEach(function (c) { out[c] = 0; });
  r.expenses.forEach(function (x) { out[x.category] = (out[x.category] || 0) + x.amountCents; });
  return out;
}
function claimsTotals(r) {
  return { claimed: sumCents(r.claims, 'claimedCents'), paid: sumCents(r.claims, 'paidCents') };
}
function certsSent(r) { return r.certificates.sent.reduce(function (s, x) { return s + x.count; }, 0); }
function certsOnHand(r) { return r.certificates.ordered - certsSent(r); }
function distributionTotal(r) { return sumCents(r.distributions, 'amountCents'); }

function accounting(r) {
  const assets = assetTotal(r);
  const expenses = expenseTotal(r);
  const claimsPaid = claimsTotals(r).paid;
  const totalOut = expenses + claimsPaid;
  const available = assets - totalOut;
  const distributed = distributionTotal(r);
  return {
    assets: assets, expenses: expenses, claimsPaid: claimsPaid,
    totalOut: totalOut, available: available,
    distributed: distributed, remaining: available - distributed
  };
}

/* ---------- per-beneficiary distribution summary ---------- */
function distributionsByBeneficiary(r) {
  const map = {};
  r.distributions.forEach(function (d) {
    const key = d.beneficiary || '(no name)';
    if (!map[key]) map[key] = { beneficiary: key, totalCents: 0, count: 0 };
    map[key].totalCents += d.amountCents;
    map[key].count += 1;
  });
  return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
    return (b.totalCents - a.totalCents) || (a.beneficiary < b.beneficiary ? -1 : a.beneficiary > b.beneficiary ? 1 : 0);
  });
}

/* ---------- activity log ----------
   Append-only: entries are added here and never mutated or removed
   by any function in this module. Only replacing the whole record
   (Start my own estate / Erase all data) clears the log — and v5
   gates that erase behind an export-or-acknowledge step plus a
   typed confirmation (see the erase gate below). Every entry is
   stamped with the current record keeper's name (`by`). */
function logActivity(record, section, action, description, nowIso) {
  if (!Array.isArray(record.activity)) record.activity = [];
  record.activity.push({
    id: uid('act'),
    at: nowIso || new Date().toISOString(),
    section: str(section), action: str(action), description: str(description),
    by: record && record.estate ? str(record.estate.recordKeeper) : ''
  });
  return record;
}

/* ---------- HTML escaping (for generated documents) ---------- */
function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ---------- mode (settling vs planning) ---------- */
function modeInfo(record) {
  const planning = !!(record && record.estate && record.estate.mode === 'planning');
  return {
    mode: planning ? 'planning' : 'settling',
    planning: planning,
    decedentLabel: planning ? 'Prepared for' : 'Decedent\u2019s name',
    showDateOfDeath: !planning,
    landingView: planning ? 'wishes' : 'overview'
  };
}

/* ---------- erase gate (v5) ----------
   Erasing is a three-step flow, and the gate is the pure state
   machine behind it:
     step 1  warning — lists exactly what will be destroyed,
             INCLUDING the activity log (eraseSummary).
     step 2  the Continue control stays locked until the user has
             either exported a backup during this flow OR checked
             the explicit destruction acknowledgement
             (eraseUnlocked).
     step 3  final confirm requires typing ERASE (eraseReady). */
function eraseGate() {
  return { exported: false, acknowledged: false, typed: '' };
}
function eraseUnlocked(gate) {
  return !!(gate && (gate.exported || gate.acknowledged));
}
function eraseReady(gate) {
  return eraseUnlocked(gate) && !!gate && gate.typed === 'ERASE';
}
function eraseSummary(record) {
  const r = record || emptyRecord();
  return [
    { key: 'assets', label: 'Assets', count: r.assets.length },
    { key: 'expenses', label: 'Expenses', count: r.expenses.length },
    { key: 'claims', label: 'Creditor claims', count: r.claims.length },
    { key: 'distributions', label: 'Distributions', count: r.distributions.length },
    { key: 'contacts', label: 'Contacts', count: r.contacts.length },
    { key: 'documents', label: 'Document locations', count: r.documents.length },
    { key: 'calls', label: 'Call log entries', count: r.calls.length },
    { key: 'certificates', label: 'Certificate mailings', count: r.certificates.sent.length },
    { key: 'wishes', label: 'Wishes & instructions', count: Object.keys(r.wishes).filter(function (k) { return r.wishes[k]; }).length },
    { key: 'activity', label: 'Activity log entries', count: r.activity.length }
  ];
}

/* ---------- backup reminder (v5) ----------
   Show the reminder when there is real work at risk: either the
   record has never been backed up and already holds >=10 activity
   entries, or the last export is more than 14 days old. */
const BACKUP_REMINDER_ENTRY_THRESHOLD = 10;
const BACKUP_REMINDER_MAX_DAYS = 14;
function backupReminder(record, nowIso) {
  const r = record || emptyRecord();
  const now = Date.parse(nowIso || new Date().toISOString());
  if (!r.lastBackupAt) {
    const needed = r.activity.length >= BACKUP_REMINDER_ENTRY_THRESHOLD;
    return { show: needed, lastText: 'never', daysSince: null, entries: r.activity.length };
  }
  const days = Math.floor((now - Date.parse(r.lastBackupAt)) / 86400000);
  return {
    show: days > BACKUP_REMINDER_MAX_DAYS,
    lastText: r.lastBackupAt.slice(0, 10),
    daysSince: days,
    entries: r.activity.length
  };
}

/* ---------- read-only share packet (v5) ----------
   ONE self-contained HTML file: inline CSS, no scripts, no form
   controls — nothing in it can mutate anything. It is the artifact
   handed to a co-executor, beneficiary, or attorney. In planning
   mode it becomes the handover packet for the future executor. */
function buildSharePacket(record, nowIso) {
  const r = normalize(record);
  const planning = r.estate.mode === 'planning';
  const keeper = r.estate.recordKeeper || r.estate.executor || 'the record keeper';
  const exportedDate = (nowIso || new Date().toISOString()).slice(0, 10);
  const a = accounting(r);
  const e = escapeHtml;
  const money = function (c) { return e(formatMoney(c)); };
  const rows = function (list, fn) {
    return list.length ? list.map(fn).join('') : '<p class="none">None recorded.</p>';
  };
  const table = function (pairs) {
    return '<table>' + pairs.map(function (p) {
      return '<tr><td>' + e(p[0]) + '</td><td class="num">' + e(p[1]) + '</td></tr>';
    }).join('') + '</table>';
  };
  const title = planning
    ? 'Handover Packet \u2014 prepared by ' + keeper + ' for my executor'
    : 'Executor\u2019s Estate Organizer \u2014 Read-Only Copy';
  const h = [];
  h.push('<!DOCTYPE html>');
  h.push('<html lang="en"><head><meta charset="utf-8">');
  h.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  h.push('<title>' + e(title) + '</title>');
  h.push('<style>' +
    'body{font-family:Georgia,"Times New Roman",serif;color:#16222f;max-width:760px;margin:24px auto;padding:0 16px;line-height:1.5}' +
    'h1{font-size:23px;margin:0 0 4px}h2{font-size:16px;margin:26px 0 6px;border-bottom:2px solid #c9a227;padding-bottom:3px}' +
    '.meta{color:#5b6b7f;font-size:13px;margin:2px 0}' +
    '.note{background:#eef2f7;border:1px solid #c8d2de;border-radius:8px;padding:10px 12px;font-size:13.5px}' +
    'table{width:100%;border-collapse:collapse;font-size:14px}td{padding:5px 4px;border-bottom:1px solid #dde4ec;vertical-align:top}' +
    'td.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}' +
    '.line{font-size:14px;margin:4px 0}.line span{color:#5b6b7f}.none{color:#5b6b7f;font-style:italic;font-size:14px}' +
    '.foot{margin-top:30px;color:#5b6b7f;font-size:12.5px;border-top:1px solid #dde4ec;padding-top:8px}' +
    '</style></head><body>');
  h.push('<h1>' + e(title) + '</h1>');
  h.push('<p class="meta">Read-only copy exported ' + e(exportedDate) + ' by ' + e(keeper) + '.</p>');
  h.push('<p class="note">This file is a read-only copy of the estate record. It cannot be edited back into the app and contains no controls. The working record stays in the Executor\u2019s Estate Organizer on the record keeper\u2019s device.</p>');
  if (r.sampleMode) h.push('<p class="meta"><strong>SAMPLE DATA \u2014 the fictional Bennett estate.</strong></p>');

  /* estate summary */
  h.push('<h2>Estate summary</h2>');
  const summary = [
    [planning ? 'Prepared for' : 'Decedent', r.estate.decedent || '\u2014']
  ];
  if (!planning) summary.push(['Date of death', r.estate.dateOfDeath || '\u2014']);
  summary.push(['Executor', r.estate.executor || '\u2014']);
  summary.push(['Record keeper', keeper]);
  summary.push(['County', r.estate.county || '\u2014']);
  summary.push(['State', r.estate.state || '\u2014']);
  summary.push(['Probate case number', r.estate.caseNumber || '\u2014']);
  h.push(table(summary));

  /* final accounting */
  h.push('<h2>Final accounting</h2>');
  h.push(table([
    ['Assets collected', formatMoney(a.assets)],
    ['Less: estate expenses', formatMoney(a.expenses)],
    ['Less: claims paid', formatMoney(a.claimsPaid)],
    ['Total paid out', formatMoney(a.totalOut)],
    ['Available for distribution', formatMoney(a.available)],
    ['Distributed to beneficiaries', formatMoney(a.distributed)],
    ['Remaining', formatMoney(a.remaining)]
  ]));
  const bb = distributionsByBeneficiary(r);
  h.push('<h2>Distributions by beneficiary</h2>');
  h.push(bb.length ? table(bb.map(function (b) {
    return [b.beneficiary + (b.count > 1 ? ' (' + b.count + ' distributions)' : ''), formatMoney(b.totalCents)];
  }).concat([['Total distributed', formatMoney(a.distributed)]])) : '<p class="none">None recorded.</p>');

  /* wishes */
  const wishRows = [
    ['Funeral & burial wishes', r.wishes.funeralBurial],
    ['Service preferences', r.wishes.servicePreferences],
    ['Personal instructions & letters', r.wishes.personalInstructions],
    ['Where things are', r.wishes.pointers]
  ].filter(function (x) { return x[1]; });
  h.push('<h2>Wishes &amp; instructions</h2>');
  h.push(wishRows.length ? wishRows.map(function (x) {
    return '<p class="line"><strong>' + e(x[0]) + ':</strong> ' + e(x[1]) + '</p>';
  }).join('') : '<p class="none">None recorded.</p>');

  /* key lists */
  h.push('<h2>Key contacts</h2>');
  h.push(rows(r.contacts, function (c) {
    return '<p class="line">' + e(c.role || 'Contact') + (c.name ? ' \u2014 ' + e(c.name) : '') +
      ' <span>' + e([c.org, c.phone, c.email, c.notes].filter(Boolean).join(' \u00b7 ')) + '</span></p>';
  }));
  h.push('<h2>Document locations</h2>');
  h.push(rows(r.documents, function (d) {
    return '<p class="line">' + e(d.name) + ' <span>' + e([d.location, d.notes].filter(Boolean).join(' \u00b7 ')) + '</span></p>';
  }));
  h.push('<h2>Call log</h2>');
  h.push(rows(r.calls, function (c) {
    return '<p class="line">' + e(c.institution) + ' <span>' + e([c.date, c.person, c.reason, c.outcome, c.confirmation ? 'Conf. ' + c.confirmation : '', c.followUp ? 'Follow-up ' + c.followUp : ''].filter(Boolean).join(' \u00b7 ')) + '</span></p>';
  }));
  h.push('<h2>Death certificates</h2>');
  h.push('<p class="line">Ordered: ' + r.certificates.ordered + ' \u00b7 Sent: ' + certsSent(r) + ' \u00b7 On hand: ' + certsOnHand(r) + '</p>');
  h.push(rows(r.certificates.sent, function (s) {
    return '<p class="line">' + e(s.recipient) + ' <span>' + s.count + ' cop' + (s.count === 1 ? 'y' : 'ies') + (s.date ? ' \u00b7 ' + e(s.date) : '') + '</span></p>';
  }));
  h.push('<h2>Assets</h2>');
  h.push(rows(r.assets, function (x) {
    return '<p class="line">' + e(x.name) + ' \u2014 ' + money(x.valueCents) + ' <span>' + e([x.type, x.status, x.notes].filter(Boolean).join(' \u00b7 ')) + '</span></p>';
  }));
  h.push('<h2>Expenses</h2>');
  h.push(rows(r.expenses, function (x) {
    return '<p class="line">' + e(x.payee) + ' \u2014 ' + money(x.amountCents) + ' <span>' + e([x.date, x.category, x.notes].filter(Boolean).join(' \u00b7 ')) + '</span></p>';
  }));
  h.push('<h2>Creditor claims</h2>');
  h.push(rows(r.claims, function (x) {
    return '<p class="line">' + e(x.creditor) + ' \u2014 claimed ' + money(x.claimedCents) + ', paid ' + money(x.paidCents) +
      ' <span>' + e([x.status, x.dueDate ? 'Deadline ' + x.dueDate : '', x.notes].filter(Boolean).join(' \u00b7 ')) + '</span></p>';
  }));
  h.push('<h2>Distributions</h2>');
  h.push(rows(r.distributions, function (x) {
    return '<p class="line">' + e(x.beneficiary) + ' \u2014 ' + money(x.amountCents) + ' <span>' + e([x.date, x.method, x.notes].filter(Boolean).join(' \u00b7 ')) + '</span></p>';
  }));

  /* activity log */
  h.push('<h2>Activity log</h2>');
  h.push(rows(r.activity, function (x) {
    const when = x.at ? x.at.slice(0, 10) + ' ' + x.at.slice(11, 19) + ' UTC' : '';
    return '<p class="line">' + e(when) + ' \u2014 ' + e(x.section) + ' \u00b7 ' + e(x.action) +
      (x.description ? ' \u2014 ' + e(x.description) : '') + (x.by ? ' <span>by ' + e(x.by) + '</span>' : '') + '</p>';
  }));

  h.push('<p class="foot">Executor\u2019s Estate Organizer \u00b7 Tuckory \u00b7 An organizing and record-keeping tool \u2014 not legal, tax, or financial advice.</p>');
  h.push('</body></html>');
  return h.join('\n');
}

/* ---------- CSV import (assets & expenses) ----------
   A small tolerant parser: quoted fields, commas inside quotes,
   CRLF. Header names are matched case-insensitively; without a
   recognizable header row the columns are taken in order
   (name, amount). Bad rows are reported, never silently dropped.
   Each parsed row carries a `line` property: the ORIGINAL 1-based
   file line where that row starts. Blank lines are filtered out
   of the result but still consume their file line numbers, so
   skip reports point at the true line in the user's file. */
function parseCsv(text) {
  const s = String(text == null ? '' : text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rows = [];
  let row = [], field = '', inQ = false;
  let line = 1, rowLine = 1; /* current file line / file line where `row` starts */
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQ) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; } else { inQ = false; }
      } else { if (ch === '\n') line++; field += ch; }
    } else if (ch === '"') { inQ = true; }
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n') { row.push(field); row.line = rowLine; rows.push(row); row = []; field = ''; line++; rowLine = line; }
    else { field += ch; }
  }
  if (field.length || row.length) { row.push(field); row.line = rowLine; rows.push(row); }
  return rows.filter(function (r) { return !(r.length === 1 && String(r[0]).trim() === ''); });
}

const CSV_NAME_HEADERS = ['name', 'description', 'item', 'payee', 'asset'];
const CSV_AMOUNT_HEADERS = ['amount', 'value'];

function importMoneyCsv(text) {
  const rows = parseCsv(text);
  if (!rows.length) return { ok: false, error: 'That file has no rows.', items: [], skipped: [], totalRows: 0 };
  let nameIdx = 0, amtIdx = 1, start = 0;
  const head = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
  const ni = head.findIndex(function (h) { return CSV_NAME_HEADERS.indexOf(h) >= 0; });
  const ai = head.findIndex(function (h) { return CSV_AMOUNT_HEADERS.indexOf(h) >= 0; });
  if (ni >= 0 && ai >= 0 && ni !== ai) { nameIdx = ni; amtIdx = ai; start = 1; }
  const items = [], skipped = [];
  for (let i = start; i < rows.length; i++) {
    const r = rows[i];
    const rowNo = typeof r.line === 'number' ? r.line : i + 1; /* original file line (D2) */
    const name = String(r[nameIdx] == null ? '' : r[nameIdx]).trim();
    const amtText = String(r[amtIdx] == null ? '' : r[amtIdx]).trim();
    if (!name && !amtText) continue; /* blank line: not a data row */
    if (!name) { skipped.push({ row: rowNo, reason: 'missing name' }); continue; }
    if (!amtText || !/[0-9]/.test(amtText)) { skipped.push({ row: rowNo, reason: 'missing or unreadable amount' }); continue; }
    const amountCents = parseMoney(amtText);
    if (amountCents < 0) { skipped.push({ row: rowNo, reason: 'negative amount' }); continue; }
    items.push({ name: name, amountCents: amountCents });
  }
  return { ok: true, items: items, skipped: skipped, totalRows: rows.length - start };
}

function phaseProgress(r, phaseId) {
  const list = r.tasks.filter(function (t) { return t.phase === phaseId; });
  if (!list.length) return { done: 0, total: 0, pct: 0 };
  const done = list.filter(function (t) { return t.done; }).length;
  return { done: done, total: list.length, pct: Math.round((done / list.length) * 100) };
}
function overallProgress(r) {
  if (!r.tasks.length) return 0;
  const done = r.tasks.filter(function (t) { return t.done; }).length;
  return Math.round((done / r.tasks.length) * 100);
}

/* ---------- storage (injected) ---------- */
function createStore(storage, key) {
  const k = key || STORAGE_KEY;
  return {
    load: function () {
      try {
        const text = storage.getItem(k);
        if (!text) return null;
        return normalize(JSON.parse(text));
      } catch (e) { return null; }
    },
    save: function (record) {
      storage.setItem(k, JSON.stringify(record));
    },
    clear: function () { storage.removeItem(k); }
  };
}

/* ---------- hardened backup ---------- */
function buildBackup(record, nowIso) {
  return {
    kind: BACKUP_KIND,
    product: PRODUCT_ID,
    version: BACKUP_VERSION,
    exportedAt: nowIso || new Date().toISOString(),
    record: normalize(record)
  };
}
function parseBackup(text) {
  let data;
  try { data = JSON.parse(text); }
  catch (e) { return { ok: false, error: 'That file is not valid JSON.' }; }
  if (!data || typeof data !== 'object') return { ok: false, error: 'That file is not a backup.' };
  if (data.kind !== BACKUP_KIND) return { ok: false, error: 'That file is not a Tuckory backup.' };
  if (data.product !== PRODUCT_ID) {
    return { ok: false, error: 'That backup belongs to a different app (' + String(data.product || 'unknown') + ') and was refused.' };
  }
  if (data.version !== BACKUP_VERSION) return { ok: false, error: 'Unsupported backup version.' };
  if (!data.record || typeof data.record !== 'object') return { ok: false, error: 'Backup has no estate record.' };
  return { ok: true, record: normalize(data.record) };
}

const Estate = {
  PRODUCT_ID, STORAGE_KEY, PHASES, EXPENSE_CATEGORIES, TASK_CATALOG,
  uid, emptyRecord, sampleRecord, normalize,
  parseMoney, formatMoney, escapeHtml,
  assetTotal, expenseTotal, expenseByCategory, claimsTotals,
  certsSent, certsOnHand, distributionTotal, accounting,
  distributionsByBeneficiary, logActivity, parseCsv, importMoneyCsv,
  phaseProgress, overallProgress,
  modeInfo, eraseGate, eraseUnlocked, eraseReady, eraseSummary,
  backupReminder, buildSharePacket,
  BACKUP_REMINDER_ENTRY_THRESHOLD, BACKUP_REMINDER_MAX_DAYS,
  createStore, buildBackup, parseBackup
};

if (typeof module !== 'undefined' && module.exports) module.exports = Estate;
if (typeof window !== 'undefined') window.Estate = Estate;
