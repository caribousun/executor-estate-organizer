/* Executor's Estate Organizer — browser wiring.
   All logic lives in estate.js (Estate). This file owns the DOM,
   localStorage persistence, rendering, and printing. */
'use strict';

const store = Estate.createStore(window.localStorage);
let record = store.load() || Estate.sampleRecord();
if (!store.load()) store.save(record);

const $ = function (sel) { return document.querySelector(sel); };
const $$ = function (sel) { return Array.from(document.querySelectorAll(sel)); };
const esc = function (s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};
const fmt = Estate.formatMoney;

function save() { store.save(record); }

function rowHtml(main, sub, id, coll) {
  return '<div class="record"><div class="record-main"><div class="record-title">' + esc(main) + '</div>' +
    (sub ? '<div class="record-sub">' + esc(sub) + '</div>' : '') + '</div>' +
    '<button type="button" class="btn btn-tiny btn-ghost" data-del="' + coll + ':' + esc(id) + '" aria-label="Delete">✕</button></div>';
}
const SECTION_LABELS = {
  contacts: 'Contacts', documents: 'Documents', calls: 'Calls', certSent: 'Certificates',
  assets: 'Assets', expenses: 'Expenses', claims: 'Claims', distributions: 'Distributions'
};
function describeItem(coll, item) {
  if (!item) return '';
  switch (coll) {
    case 'contacts': return (item.role || 'Contact') + (item.name ? ' — ' + item.name : '');
    case 'documents': return item.name || 'Document';
    case 'calls': return (item.institution || 'Call') + (item.date ? ' · ' + item.date : '');
    case 'certSent': return (item.recipient || 'Recipient') + ' — ' + item.count + ' cop' + (item.count === 1 ? 'y' : 'ies');
    case 'assets': return (item.name || 'Asset') + ' — ' + fmt(item.valueCents);
    case 'expenses': return (item.payee || 'Expense') + ' — ' + fmt(item.amountCents);
    case 'claims': return item.creditor || 'Claim';
    case 'distributions': return (item.beneficiary || 'Beneficiary') + ' — ' + fmt(item.amountCents);
    default: return '';
  }
}
function log(section, action, description) { Estate.logActivity(record, section, action, description); }

function bindDeletes(container) {
  container.querySelectorAll('[data-del]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const parts = btn.getAttribute('data-del').split(':');
      const coll = parts[0], id = parts.slice(1).join(':');
      let item = null;
      if (coll === 'certSent') {
        item = record.certificates.sent.find(function (x) { return x.id === id; }) || null;
        record.certificates.sent = record.certificates.sent.filter(function (x) { return x.id !== id; });
      } else {
        item = record[coll].find(function (x) { return x.id === id; }) || null;
        record[coll] = record[coll].filter(function (x) { return x.id !== id; });
      }
      log(SECTION_LABELS[coll] || coll, 'Deleted', describeItem(coll, item));
      save(); render();
    });
  });
}
function emptyNote(text) { return '<p class="empty-note">' + esc(text) + '</p>'; }

/* ---------- renderers ---------- */
function renderOverview() {
  const f = $('#estateForm');
  ['decedent', 'dateOfDeath', 'executor', 'county', 'state', 'caseNumber', 'recordKeeper'].forEach(function (k) {
    f.elements[k].value = record.estate[k] || '';
  });
  f.elements.mode.value = record.estate.mode || 'settling';
  const info = Estate.modeInfo(record);
  $('#decedentLabel').textContent = info.decedentLabel;
  $('#dodField').hidden = !info.showDateOfDeath;
  const pct = Estate.overallProgress(record);
  $('#progressNum').textContent = pct + '%';
  const ring = $('#progressRing');
  ring.style.background = 'conic-gradient(var(--gold) ' + pct + '%, #22344f ' + pct + '%)';
  ring.setAttribute('aria-label', 'Overall progress ' + pct + ' percent');
  $('#phaseDots').innerHTML = Estate.PHASES.map(function (p) {
    const pr = Estate.phaseProgress(record, p.id);
    return '<div class="phase-dot-row"><div class="phase-dot-top"><span class="phase-dot-label">Phase ' + p.n + ' · ' + esc(p.name) + '</span>' +
      '<span class="phase-dot-num">' + pr.done + '/' + pr.total + '</span></div>' +
      '<span class="phase-dot-bar"><span style="width:' + pr.pct + '%"></span></span></div>';
  }).join('');
  const a = Estate.accounting(record);
  $('#statAssets').textContent = fmt(a.assets);
  $('#statOut').textContent = fmt(a.totalOut);
  $('#statRemaining').textContent = fmt(a.remaining);
  $('#sampleBanner').hidden = !record.sampleMode;
}

function renderJourney() {
  $('#phaseList').innerHTML = Estate.PHASES.map(function (p) {
    const pr = Estate.phaseProgress(record, p.id);
    const tasks = record.tasks.filter(function (t) { return t.phase === p.id; });
    return '<div class="card phase-card"><div class="phase-head">' +
      '<span class="phase-badge">Phase ' + p.n + '</span><h2>' + esc(p.name) + '</h2>' +
      '<span class="phase-count">' + pr.done + ' of ' + pr.total + ' done</span></div>' +
      '<div class="phase-bar"><span style="width:' + pr.pct + '%"></span></div>' +
      tasks.map(function (t) {
        return '<label class="task' + (t.done ? ' done' : '') + '"><input type="checkbox" data-task="' + t.id + '"' + (t.done ? ' checked' : '') + '>' +
          '<span>' + esc(t.label) + '</span></label>';
      }).join('') + '</div>';
  }).join('');
  $$('#phaseList [data-task]').forEach(function (box) {
    box.addEventListener('change', function () {
      const t = record.tasks.find(function (x) { return x.id === box.getAttribute('data-task'); });
      if (t) { t.done = box.checked; save(); render(); }
    });
  });
}

function renderPeople() {
  const cl = $('#contactList');
  cl.innerHTML = record.contacts.length ? record.contacts.map(function (c) {
    return rowHtml(c.role + (c.name ? ' — ' + c.name : ''), [c.org, c.phone, c.email, c.notes].filter(Boolean).join(' · '), c.id, 'contacts');
  }).join('') : emptyNote('No contacts yet. Add the attorney, the bank, the funeral home — the people every call needs.');
  bindDeletes(cl);
  const dl = $('#documentList');
  dl.innerHTML = record.documents.length ? record.documents.map(function (d) {
    return rowHtml(d.name, [d.location, d.notes].filter(Boolean).join(' · '), d.id, 'documents');
  }).join('') : emptyNote('No document locations yet.');
  bindDeletes(dl);
}

function renderCalls() {
  const cl = $('#callList');
  cl.innerHTML = record.calls.length ? record.calls.map(function (c) {
    const sub = [c.date, c.person, c.reason, c.outcome, c.confirmation ? 'Conf. ' + c.confirmation : '', c.followUp ? 'Follow-up ' + c.followUp : ''].filter(Boolean).join(' · ');
    return rowHtml(c.institution, sub, c.id, 'calls');
  }).join('') : emptyNote('No calls logged yet.');
  bindDeletes(cl);
  $('#certOrdered').textContent = record.certificates.ordered;
  $('#certSent').textContent = Estate.certsSent(record);
  $('#certOnHand').textContent = Estate.certsOnHand(record);
  $('#certOrderedForm').elements.ordered.value = record.certificates.ordered;
  const sl = $('#certSentList');
  sl.innerHTML = record.certificates.sent.length ? record.certificates.sent.map(function (s) {
    return rowHtml(s.recipient, s.count + ' cop' + (s.count === 1 ? 'y' : 'ies') + (s.date ? ' · ' + s.date : ''), s.id, 'certSent');
  }).join('') : emptyNote('No copies sent yet.');
  bindDeletes(sl);
}

function renderMoney() {
  const al = $('#assetList');
  al.innerHTML = record.assets.length ? record.assets.map(function (a) {
    return rowHtml(a.name + ' — ' + fmt(a.valueCents), [a.type, a.status, a.notes].filter(Boolean).join(' · '), a.id, 'assets');
  }).join('') : emptyNote('No assets recorded yet.');
  bindDeletes(al);
  $('#assetTotal').textContent = fmt(Estate.assetTotal(record));

  const el = $('#expenseList');
  el.innerHTML = record.expenses.length ? record.expenses.map(function (x) {
    return rowHtml(x.payee + ' — ' + fmt(x.amountCents), [x.date, x.category, x.notes].filter(Boolean).join(' · '), x.id, 'expenses');
  }).join('') : emptyNote('No expenses recorded yet.');
  bindDeletes(el);
  const cats = Estate.expenseByCategory(record);
  $('#expenseCats').innerHTML = Object.keys(cats).filter(function (c) { return cats[c] > 0; })
    .map(function (c) { return '<span class="cat-chip">' + esc(c) + ' <strong>' + fmt(cats[c]) + '</strong></span>'; }).join('');
  $('#expenseTotal').textContent = fmt(Estate.expenseTotal(record));

  const kl = $('#claimList');
  kl.innerHTML = record.claims.length ? record.claims.map(function (c) {
    return rowHtml(c.creditor + ' — claimed ' + fmt(c.claimedCents) + ' · paid ' + fmt(c.paidCents),
      [c.status, c.dueDate ? 'Deadline ' + c.dueDate : '', c.notes].filter(Boolean).join(' · '), c.id, 'claims');
  }).join('') : emptyNote('No claims logged yet.');
  bindDeletes(kl);
  const ct = Estate.claimsTotals(record);
  $('#claimClaimed').textContent = fmt(ct.claimed);
  $('#claimPaid').textContent = fmt(ct.paid);

  const dl = $('#distributionList');
  dl.innerHTML = record.distributions.length ? record.distributions.map(function (d) {
    return rowHtml(d.beneficiary + ' — ' + fmt(d.amountCents), [d.date, d.method, d.notes].filter(Boolean).join(' · '), d.id, 'distributions');
  }).join('') : emptyNote('No distributions recorded yet.');
  bindDeletes(dl);
  $('#distributionTotal').textContent = fmt(Estate.distributionTotal(record));
}

function renderAccounting() {
  const a = Estate.accounting(record);
  $('#acctAssets').textContent = fmt(a.assets);
  $('#acctExpenses').textContent = fmt(a.expenses);
  $('#acctClaims').textContent = fmt(a.claimsPaid);
  $('#acctOut').textContent = fmt(a.totalOut);
  $('#acctAvailable').textContent = fmt(a.available);
  $('#acctDistributed').textContent = fmt(a.distributed);
  $('#acctRemaining').textContent = fmt(a.remaining);
  const v = $('#acctVerdict');
  if (a.remaining === 0 && a.assets > 0) {
    v.textContent = 'The estate ties out: every dollar collected is accounted for and distributed. Remaining is $0.00.';
    v.className = 'acct-verdict good';
  } else if (a.remaining < 0) {
    v.textContent = 'Distributions exceed what is available — review the records before distributing further.';
    v.className = 'acct-verdict bad';
  } else {
    v.textContent = 'Still to distribute: ' + fmt(a.remaining) + '. The accounting closes when remaining reaches $0.00.';
    v.className = 'acct-verdict';
  }
  const bb = Estate.distributionsByBeneficiary(record);
  $('#beneficiaryBlock').innerHTML = bb.length ?
    '<h3 class="sub-h">By beneficiary</h3><table class="acct-table"><tbody>' +
    bb.map(function (b) {
      return '<tr><td>' + esc(b.beneficiary) + (b.count > 1 ? ' <span class="muted">(' + b.count + ' distributions)</span>' : '') +
        '</td><td class="num">' + fmt(b.totalCents) + '</td></tr>';
    }).join('') +
    '<tr class="subtotal"><td>Total distributed</td><td class="num">' + fmt(a.distributed) + '</td></tr></tbody></table>' :
    '<h3 class="sub-h">By beneficiary</h3><p class="empty-note">No distributions recorded yet.</p>';
}

function renderWishes() {
  const f = $('#wishesForm');
  ['funeralBurial', 'servicePreferences', 'personalInstructions', 'pointers'].forEach(function (k) {
    f.elements[k].value = record.wishes[k] || '';
  });
}

function renderActivity() {
  const list = $('#activityList');
  const items = record.activity.slice().reverse(); /* newest first */
  list.innerHTML = items.length ? items.map(function (a) {
    const when = a.at ? new Date(a.at).toLocaleString() : '';
    return '<div class="activity-row"><span class="activity-when">' + esc(when) + '</span>' +
      '<span class="activity-what"><span class="activity-section">' + esc(a.section) + '</span> ' +
      esc(a.action) + (a.description ? ' — ' + esc(a.description) : '') +
      (a.by ? ' <span class="activity-by">by ' + esc(a.by) + '</span>' : '') + '</span></div>';
  }).join('') : emptyNote('No activity yet. Entries appear here automatically as records are added, edited, or deleted.');
}

function renderData() {
  $('#lastBackup').textContent = 'Last backup: ' + (record.lastBackupAt ? new Date(record.lastBackupAt).toLocaleString() : 'never');
}

function renderBackupBanner() {
  const rem = Estate.backupReminder(record);
  const show = rem.show && record.backupReminderDismissedFor !== (record.lastBackupAt || 'never');
  $('#backupBanner').hidden = !show;
  if (show) $('#backupBannerText').textContent = 'Last backup: ' + rem.lastText + '. Export one now.';
}

function render() {
  renderOverview(); renderJourney(); renderPeople(); renderCalls(); renderMoney(); renderAccounting(); renderWishes(); renderActivity(); renderData(); renderBackupBanner();
}

/* ---------- forms ---------- */
function formData(form) {
  const out = {};
  new FormData(form).forEach(function (v, k) { out[k] = String(v).trim(); });
  return out;
}

$('#estateForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  const d = formData(ev.target);
  const oldKeeper = record.estate.recordKeeper || '';
  const oldMode = record.estate.mode || 'settling';
  ['decedent', 'dateOfDeath', 'executor', 'county', 'state', 'caseNumber'].forEach(function (k) { record.estate[k] = d[k] || ''; });
  record.estate.recordKeeper = d.recordKeeper || '';
  record.estate.mode = d.mode === 'planning' ? 'planning' : 'settling';
  if (record.estate.recordKeeper !== oldKeeper) {
    /* Stamped with the NEW keeper name: the person making the change
       is the one attesting to it. */
    log('Estate details', 'Updated', 'Record keeper changed from ' + (oldKeeper || '(none)') + ' to ' + (record.estate.recordKeeper || '(none)'));
  }
  if (record.estate.mode !== oldMode) {
    log('Estate details', 'Updated', 'Mode set to ' + (record.estate.mode === 'planning' ? 'planning my own affairs' : 'settling an estate'));
  }
  log('Estate details', 'Edited', 'Estate details saved');
  save(); render();
  if (record.estate.mode !== oldMode) {
    applyMode();
    activateView(Estate.modeInfo(record).landingView);
  }
});

$('#contactForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  const d = formData(ev.target);
  const item = { id: Estate.uid('c'), role: d.role, name: d.name, org: d.org, phone: d.phone, email: d.email, notes: d.notes };
  record.contacts.push(item);
  log('Contacts', 'Added', describeItem('contacts', item));
  ev.target.reset(); save(); render();
});
$('#documentForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  const d = formData(ev.target);
  const item = { id: Estate.uid('d'), name: d.name, location: d.location, notes: d.notes };
  record.documents.push(item);
  log('Documents', 'Added', describeItem('documents', item));
  ev.target.reset(); save(); render();
});
$('#callForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  const d = formData(ev.target);
  const item = { id: Estate.uid('call'), date: d.date, institution: d.institution, person: d.person, phone: d.phone, reason: d.reason, outcome: d.outcome, confirmation: d.confirmation, followUp: d.followUp };
  record.calls.push(item);
  log('Calls', 'Added', describeItem('calls', item));
  ev.target.reset(); save(); render();
});
$('#certOrderedForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  record.certificates.ordered = Math.max(0, parseInt(formData(ev.target).ordered, 10) || 0);
  log('Certificates', 'Updated', 'Certified copies ordered set to ' + record.certificates.ordered);
  save(); render();
});
$('#certSentForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  const d = formData(ev.target);
  const item = { id: Estate.uid('s'), recipient: d.recipient, count: Math.max(1, parseInt(d.count, 10) || 1), date: d.date };
  record.certificates.sent.push(item);
  log('Certificates', 'Added', describeItem('certSent', item));
  ev.target.reset(); save(); render();
});
$('#assetForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  const d = formData(ev.target);
  const item = { id: Estate.uid('a'), name: d.name, type: d.type, valueCents: Estate.parseMoney(d.value), status: d.status, notes: d.notes };
  record.assets.push(item);
  log('Assets', 'Added', describeItem('assets', item));
  ev.target.reset(); save(); render();
});
$('#expenseForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  const d = formData(ev.target);
  const item = { id: Estate.uid('e'), date: d.date, payee: d.payee, category: d.category, amountCents: Estate.parseMoney(d.amount), notes: d.notes };
  record.expenses.push(item);
  log('Expenses', 'Added', describeItem('expenses', item));
  ev.target.reset(); save(); render();
});
$('#claimForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  const d = formData(ev.target);
  const item = { id: Estate.uid('cl'), creditor: d.creditor, claimedCents: Estate.parseMoney(d.claimed), paidCents: Estate.parseMoney(d.paid), status: d.status, dueDate: d.dueDate, notes: d.notes };
  record.claims.push(item);
  log('Claims', 'Added', describeItem('claims', item));
  ev.target.reset(); save(); render();
});
$('#distributionForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  const d = formData(ev.target);
  const item = { id: Estate.uid('dist'), beneficiary: d.beneficiary, date: d.date, amountCents: Estate.parseMoney(d.amount), method: d.method, notes: d.notes };
  record.distributions.push(item);
  log('Distributions', 'Added', describeItem('distributions', item));
  ev.target.reset(); save(); render();
});
$('#wishesForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  const d = formData(ev.target);
  ['funeralBurial', 'servicePreferences', 'personalInstructions', 'pointers'].forEach(function (k) { record.wishes[k] = d[k] || ''; });
  log('Wishes & instructions', 'Edited', 'Wishes & instructions saved');
  save(); render();
  const m = $('#wishesMsg');
  m.textContent = 'Saved.';
  m.className = 'data-msg';
});

/* ---------- CSV import (Money page) ---------- */
function csvMsg(id, text, isErr) {
  const m = $(id);
  m.textContent = text;
  m.className = 'data-msg' + (isErr ? ' err' : '');
}
function bindCsvImport(inputSel, msgSel, kind) {
  $(inputSel).addEventListener('change', function (ev) {
    const file = ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    file.text().then(function (text) {
      const res = Estate.importMoneyCsv(text);
      if (!res.ok) { csvMsg(msgSel, res.error, true); return; }
      res.items.forEach(function (it) {
        if (kind === 'assets') {
          record.assets.push({ id: Estate.uid('a'), name: it.name, type: '', valueCents: it.amountCents, status: '', notes: 'Imported from CSV' });
        } else {
          record.expenses.push({ id: Estate.uid('e'), date: '', payee: it.name, category: 'Other', amountCents: it.amountCents, notes: 'Imported from CSV' });
        }
      });
      const label = kind === 'assets' ? 'Assets' : 'Expenses';
      log(label, 'Imported', 'CSV import: ' + res.items.length + ' added, ' + res.skipped.length + ' skipped');
      save(); render();
      let msg = 'Imported ' + res.items.length + ' ' + (kind === 'assets' ? 'assets' : 'expenses') + '.';
      if (res.skipped.length) {
        msg += ' Skipped ' + res.skipped.length + ' row' + (res.skipped.length === 1 ? '' : 's') + ': ' +
          res.skipped.map(function (s) { return 'row ' + s.row + ' (' + s.reason + ')'; }).join('; ') + '.';
      }
      csvMsg(msgSel, msg, res.items.length === 0);
    }).catch(function () { csvMsg(msgSel, 'Could not read that file.', true); });
  });
}
bindCsvImport('#assetCsvFile', '#assetCsvMsg', 'assets');
bindCsvImport('#expenseCsvFile', '#expenseCsvMsg', 'expenses');

/* ---------- tabs & mode ---------- */
function activateView(name) {
  $$('.tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-view') === name); });
  $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + name); });
}
/* Planning mode moves the Wishes tab first; settling mode restores
   the built-in order (wishes sits just before activity). */
function applyMode() {
  const tabsNav = $('#tabs');
  const wishesBtn = $$('#tabs .tab').find(function (b) { return b.getAttribute('data-view') === 'wishes'; });
  const activityBtn = $$('#tabs .tab').find(function (b) { return b.getAttribute('data-view') === 'activity'; });
  if (!wishesBtn || !activityBtn) return;
  if (Estate.modeInfo(record).planning) tabsNav.insertBefore(wishesBtn, tabsNav.firstChild);
  else tabsNav.insertBefore(wishesBtn, activityBtn);
}
$('#tabs').addEventListener('click', function (ev) {
  const btn = ev.target.closest('[data-view]');
  if (!btn) return;
  activateView(btn.getAttribute('data-view'));
  window.scrollTo({ top: 0 });
});

/* ---------- sample / reset ---------- */
$('#startOwnBtn').addEventListener('click', function () {
  if (!window.confirm('Replace the fictional sample estate with a blank organizer? Export a backup first if you want to keep it.')) return;
  record = Estate.emptyRecord();
  save(); render();
});
/* ---------- erase: the gated 3-step flow (v5) ---------- */
let eraseState = null;
function refreshEraseUi() {
  if (!eraseState) return;
  $('#eraseContinueBtn').disabled = !Estate.eraseUnlocked(eraseState);
  $('#eraseFinalBtn').disabled = !Estate.eraseReady(eraseState);
}
$('#resetBtn').addEventListener('click', function () {
  eraseState = Estate.eraseGate();
  $('#eraseList').innerHTML = Estate.eraseSummary(record).map(function (i) {
    return '<li>' + esc(i.label) + ': ' + i.count + '</li>';
  }).join('');
  $('#eraseAck').checked = false;
  $('#eraseType').value = '';
  $('#eraseStep1').hidden = false;
  $('#eraseStep2').hidden = true;
  $('#eraseFlow').hidden = false;
  refreshEraseUi();
});
$('#eraseExportBtn').addEventListener('click', function () {
  doExport();
  if (eraseState) { eraseState.exported = true; refreshEraseUi(); }
});
$('#eraseAck').addEventListener('change', function (ev) {
  if (eraseState) { eraseState.acknowledged = ev.target.checked; refreshEraseUi(); }
});
$('#eraseContinueBtn').addEventListener('click', function () {
  if (!Estate.eraseUnlocked(eraseState)) return;
  $('#eraseStep1').hidden = true;
  $('#eraseStep2').hidden = false;
});
$('#eraseType').addEventListener('input', function (ev) {
  if (eraseState) { eraseState.typed = ev.target.value; refreshEraseUi(); }
});
$('#eraseBackBtn').addEventListener('click', function () {
  $('#eraseStep2').hidden = true;
  $('#eraseStep1').hidden = false;
});
$('#eraseCancelBtn').addEventListener('click', function () {
  eraseState = null;
  $('#eraseFlow').hidden = true;
});
$('#eraseFinalBtn').addEventListener('click', function () {
  if (!Estate.eraseReady(eraseState)) return;
  record = Estate.emptyRecord();
  eraseState = null;
  $('#eraseFlow').hidden = true;
  save(); render(); applyMode(); activateView('overview');
  dataMsg('All data erased. Blank organizer ready.');
});

/* ---------- backup ---------- */
function dataMsg(text, isErr) {
  const m = $('#dataMsg');
  m.textContent = text;
  m.className = 'data-msg' + (isErr ? ' err' : '');
}
function doExport() {
  const now = new Date().toISOString();
  record.lastBackupAt = now; save(); render();
  const blob = new Blob([JSON.stringify(Estate.buildBackup(record, now), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'executor-estate-organizer-backup-' + now.slice(0, 10) + '.json';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  dataMsg('Backup exported.');
  return now;
}
$('#exportBtn').addEventListener('click', doExport);

/* ---------- share packet (v5) ---------- */
$('#sharePacketBtn').addEventListener('click', function () {
  const now = new Date().toISOString();
  const blob = new Blob([Estate.buildSharePacket(record, now)], { type: 'text/html' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (record.estate.mode === 'planning' ? 'handover-packet-' : 'estate-share-packet-') + now.slice(0, 10) + '.html';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  log('Data', 'Exported', 'Share packet exported');
  save(); render();
  dataMsg('Share packet exported.');
});

/* ---------- backup reminder banner (v5) ---------- */
$('#backupNowBtn').addEventListener('click', function () { doExport(); });
$('#backupDismissBtn').addEventListener('click', function () {
  record.backupReminderDismissedFor = record.lastBackupAt || 'never';
  save(); renderBackupBanner();
});
$('#importFile').addEventListener('change', function (ev) {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  file.text().then(function (text) {
    const res = Estate.parseBackup(text);
    if (!res.ok) { dataMsg(res.error, true); return; }
    if (!window.confirm('Replace all current records with the contents of this backup?')) return;
    record = res.record;
    log('Data', 'Imported', 'Backup imported — every record now comes from that file');
    save(); render();
    dataMsg('Backup imported. Every record now comes from that file.');
  }).catch(function () { dataMsg('Could not read that file.', true); });
});

/* ---------- printing: build a clean full-record sheet ---------- */
function buildPrintSheet() {
  const a = Estate.accounting(record);
  const cats = Estate.expenseByCategory(record);
  function lines(rows) { return rows.length ? rows.join('') : '<p class="p-empty">None recorded.</p>'; }
  const html = [];
  html.push('<h1 class="p-title">Executor&rsquo;s Estate Organizer — Full Record</h1>');
  html.push('<p class="p-meta">Estate of ' + esc(record.estate.decedent || '—') + ' · Executor: ' + esc(record.estate.executor || '—') +
    ' · Record keeper: ' + esc(record.estate.recordKeeper || '—') +
    ' · Case: ' + esc(record.estate.caseNumber || '—') + ' · Printed ' + new Date().toLocaleDateString() + '</p>');
  if (record.sampleMode) html.push('<p class="p-meta"><strong>SAMPLE DATA — the fictional Bennett estate.</strong></p>');
  html.push('<h2 class="p-h">Final accounting</h2><table class="p-table">' +
    '<tr><td>Assets collected</td><td class="num">' + fmt(a.assets) + '</td></tr>' +
    '<tr><td>Estate expenses</td><td class="num">' + fmt(a.expenses) + '</td></tr>' +
    '<tr><td>Claims paid</td><td class="num">' + fmt(a.claimsPaid) + '</td></tr>' +
    '<tr><td>Available for distribution</td><td class="num">' + fmt(a.available) + '</td></tr>' +
    '<tr><td>Distributed</td><td class="num">' + fmt(a.distributed) + '</td></tr>' +
    '<tr><td><strong>Remaining</strong></td><td class="num"><strong>' + fmt(a.remaining) + '</strong></td></tr></table>');
  html.push('<h2 class="p-h">Expenses by category</h2><table class="p-table">' +
    Object.keys(cats).map(function (c) { return '<tr><td>' + esc(c) + '</td><td class="num">' + fmt(cats[c]) + '</td></tr>'; }).join('') + '</table>');
  html.push('<h2 class="p-h">Assets</h2>' + lines(record.assets.map(function (x) {
    return '<p class="p-line">' + esc(x.name) + ' — ' + fmt(x.valueCents) + ' <span>(' + esc([x.type, x.status].filter(Boolean).join(', ')) + ')</span></p>';
  })));
  html.push('<h2 class="p-h">Claims</h2>' + lines(record.claims.map(function (x) {
    return '<p class="p-line">' + esc(x.creditor) + ' — claimed ' + fmt(x.claimedCents) + ', paid ' + fmt(x.paidCents) + ' <span>(' + esc(x.status) + ')</span></p>';
  })));
  html.push('<h2 class="p-h">Distributions</h2>' + lines(record.distributions.map(function (x) {
    return '<p class="p-line">' + esc(x.beneficiary) + ' — ' + fmt(x.amountCents) + ' <span>(' + esc([x.date, x.method].filter(Boolean).join(', ')) + ')</span></p>';
  })));
  const bb = Estate.distributionsByBeneficiary(record);
  if (bb.length) {
    html.push('<h2 class="p-h">Distributions by beneficiary</h2><table class="p-table">' +
      bb.map(function (b) { return '<tr><td>' + esc(b.beneficiary) + '</td><td class="num">' + fmt(b.totalCents) + '</td></tr>'; }).join('') +
      '<tr><td><strong>Total distributed</strong></td><td class="num"><strong>' + fmt(a.distributed) + '</strong></td></tr></table>');
  }
  const wishRows = [
    ['Funeral & burial wishes', record.wishes.funeralBurial],
    ['Service preferences', record.wishes.servicePreferences],
    ['Personal instructions & letters', record.wishes.personalInstructions],
    ['Where things are', record.wishes.pointers]
  ].filter(function (r) { return r[1]; });
  html.push('<div class="p-keep"><h2 class="p-h">Wishes &amp; instructions</h2>' + (wishRows.length ? wishRows.map(function (r) {
    return '<p class="p-line"><strong>' + esc(r[0]) + ':</strong> ' + esc(r[1]) + '</p>';
  }).join('') : '<p class="p-empty">None recorded.</p>') + '</div>');
  html.push('<h2 class="p-h">Activity log</h2>' + (record.activity.length ? record.activity.map(function (x) {
    const when = x.at ? new Date(x.at).toLocaleString() : '';
    return '<p class="p-line">' + esc(when) + ' — ' + esc(x.section) + ' · ' + esc(x.action) +
      (x.description ? ' — ' + esc(x.description) : '') + (x.by ? ' (by ' + esc(x.by) + ')' : '') + '</p>';
  }).join('') : '<p class="p-empty">No activity recorded.</p>'));
  /* Closing block: the checklist and the disclaimer are wrapped in
     .p-closing, whose print rule (break-inside: avoid) keeps them
     together — they move to the next page as one complete block
     rather than stranding a last row + disclaimer on a near-empty
     page (Albert print review, 2026-12-10). */
  html.push('<div class="p-closing"><h2 class="p-h">Journey checklist</h2>' + Estate.PHASES.map(function (p) {
    const pr = Estate.phaseProgress(record, p.id);
    return '<p class="p-line">Phase ' + p.n + ' · ' + esc(p.name) + ' — ' + pr.done + ' of ' + pr.total + ' complete</p>';
  }).join('') +
  '<p class="p-meta">An organizing and record-keeping tool — not legal, tax, or financial advice.</p></div>');
  $('#printSheet').innerHTML = html.join('');
}
$('#printBtn').addEventListener('click', function () {
  buildPrintSheet();
  window.print();
});
/* Direct Ctrl+P / browser-menu printing bypasses the button, and
   #printSheet is display:none on screen until populated — populate
   it on beforeprint so the printed record is never an empty sheet.
   (No afterprint cleanup: the button flow likewise leaves the sheet
   populated and hidden on screen.) */
window.addEventListener('beforeprint', buildPrintSheet);

/* ---------- boot ---------- */
(function init() {
  const sel = $('#expenseCategory');
  Estate.EXPENSE_CATEGORIES.forEach(function (c) {
    const o = document.createElement('option');
    o.value = c; o.textContent = c; sel.appendChild(o);
  });
  render();
  applyMode();
  if (Estate.modeInfo(record).planning) activateView('wishes');
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(function () { /* offline support only */ });
  }
})();
