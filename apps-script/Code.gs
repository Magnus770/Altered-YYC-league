/**
 * Altered 2v2 New Year sign-ups: Google Sheet backend.
 *
 * Setup (about 5 minutes):
 * 1. Make a new Google Sheet. Open Extensions > Apps Script.
 * 2. Replace everything in Code.gs with this file and save.
 * 3. Pick "setup" in the function menu and click Run. Approve the permissions.
 *    This builds the "Sign-ups", "Summary" and "Settings" tabs.
 * 4. Deploy > New deployment > type "Web app".
 *    Execute as: Me.  Who has access: Anyone.  Click Deploy.
 * 5. Copy the Web app URL (ends in /exec) and put it in index.html (const API).
 *
 * If you change this code later, use Deploy > Manage deployments > Edit >
 * Version: New version, so the same URL keeps working.
 */

const SHEET = 'Sign-ups';
const SETTINGS = 'Settings';
const SUMMARY = 'Summary';
const NOTIFY = true;        // email the Sheet owner on each sign-up
const MAX_TICKETS = 8;
const TICKETS = {basic: ['Entry', 15], gift: ['Entry + random gift', 25]};
const DECKS = {play: 'Builds at the event', build: 'Build my deck for me', early: 'Boosters early'};
const HEAD = ['Submitted', 'Order', 'Booked by', 'Phone', 'Attendee', 'Ticket', 'Price', 'Deck',
  'Jan 1', 'Jan 2', 'Payment', 'Notes', 'Paid', 'In Jan 1', 'In Jan 2', 'Boosters given early', 'Gift given', 'Email'];

function setup() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET, 0);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEAD);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEAD.length).setFontWeight('bold');
    sh.getRange('G2:G1000').setNumberFormat('$0');
  }
  // Older sheets: rename Contact to Phone and add the Email column.
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
  moveRowsUp_(sh);
  const st = ss.getSheetByName(SETTINGS) || ss.insertSheet(SETTINGS);
  if (st.getLastRow() === 0) {
    st.getRange('A1:B4').setValues([
      ['Spots per day (0 = no limit)', 0],
      ['Venue', ''],
      ['Sign-ups open (TRUE/FALSE)', true],
      ['', ''],
    ]);
    st.getRange('A1:A3').setFontWeight('bold');
    st.autoResizeColumn(1);
  }
  const su = ss.getSheetByName(SUMMARY) || ss.insertSheet(SUMMARY, 1);
  su.clear();
  const S = "'" + SHEET + "'!";
  su.getRange('A1:B13').setValues([
    ['Tickets sold', '=COUNTA(' + S + 'E2:E)'],
    ['Coming Jan 1', '=COUNTIF(' + S + 'I2:I,"Yes")'],
    ['Coming Jan 2', '=COUNTIF(' + S + 'J2:J,"Yes")'],
    ['Coming both days', '=COUNTIFS(' + S + 'I2:I,"Yes",' + S + 'J2:J,"Yes")'],
    ['Boosters needed (7 per ticket)', '=B1*7'],
    ['Decks to build', '=COUNTIF(' + S + 'H2:H,"' + DECKS.build + '")'],
    ['Early booster pickups', '=COUNTIF(' + S + 'H2:H,"' + DECKS.early + '")'],
    ['Random gifts needed', '=COUNTIF(' + S + 'F2:F,"' + TICKETS.gift[0] + '")'],
    ['Door prizes needed', '=B1'],
    ['Money expected', '=SUM(' + S + 'G2:G)'],
    ['Money collected', '=SUMIF(' + S + 'M2:M,TRUE,' + S + 'G2:G)'],
    ['Still owed', '=B10-B11'],
    ['Paying by e-Transfer', '=COUNTIF(' + S + 'K2:K,"e-Transfer")'],
  ]);
  su.getRange('A1:A13').setFontWeight('bold');
  su.getRange('B10:B12').setNumberFormat('$0');
  su.autoResizeColumn(1);
}

function settings_() {
  const st = SpreadsheetApp.getActive().getSheetByName(SETTINGS);
  const v = st ? st.getRange('B1:B3').getValues() : [[0], [''], [true]];
  return {cap: Math.max(0, Number(v[0][0]) || 0), venue: String(v[1][0] || ''), open: v[2][0] !== false && String(v[2][0]).toUpperCase() !== 'FALSE'};
}

function rows_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, HEAD.length).getValues().filter(r => r[4] !== '');
}

// Last row that has an attendee name. Empty tick boxes don't count.
function lastDataRow_(sh) {
  const n = sh.getLastRow();
  if (n < 2) return 1;
  const v = sh.getRange(2, 5, n - 1, 1).getValues();
  for (let k = v.length - 1; k >= 0; k--) if (v[k][0] !== '') return k + 2;
  return 1;
}

// Older versions left empty tick boxes in rows 2-1000, so sign-ups landed below
// row 1000. Move every sign-up up under the header and clear the empty rows.
function moveRowsUp_(sh) {
  const n = sh.getLastRow();
  if (n < 2) return;
  const all = sh.getRange(2, 1, n - 1, HEAD.length);
  const rows = all.getValues().filter(r => r[4] !== '');
  if (rows.length) {
    sh.getRange(2, 1, rows.length, HEAD.length).setValues(rows);
    sh.getRange(2, 13, rows.length, 5).insertCheckboxes();
    sh.getRange(2, 7, rows.length, 1).setNumberFormat('$0');
  }
  if (n - 1 > rows.length) {
    const rest = sh.getRange(rows.length + 2, 1, n - 1 - rows.length, HEAD.length);
    rest.clearDataValidations();
    rest.clearContent();
  }
}

// Public name shown on the page: first name plus last initial.
function shortName_(n) {
  const p = String(n).trim().split(/\s+/);
  return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0] + '.' : p[0];
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  const s = settings_(), rows = rows_();
  return json_({
    open: s.open, cap: s.cap, venue: s.venue,
    d1: rows.filter(r => r[8] === 'Yes').map(r => shortName_(r[4])),
    d2: rows.filter(r => r[9] === 'Yes').map(r => shortName_(r[4])),
  });
}

// Stop text that a spreadsheet would read as a formula.
function clean_(v, max) {
  let s = String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (err) { return json_({ok: false, error: 'Bad request.'}); }
  if (d.website) return json_({ok: true, order: 'OK', total: 0}); // bot trap

  const name = clean_(d.name, 60), phone = clean_(d.phone || d.contact, 30), email = clean_(d.email, 100), notes = clean_(d.notes, 400);
  const d1 = !!d.d1, d2 = !!d.d2;
  const pay = d.pay === 'etransfer' ? 'e-Transfer' : 'Cash at the door';
  const people = Array.isArray(d.people) ? d.people.slice(0, MAX_TICKETS) : [];
  if (!name) return json_({ok: false, error: 'Please add your name.'});
  if (phone.replace(/\D/g, '').length < 10) return json_({ok: false, error: 'Please add a phone number, including the area code.'});
  if (!d1 && !d2) return json_({ok: false, error: 'Please pick at least one day.'});
  if (!people.length || people.some(p => !clean_(p.name, 60))) return json_({ok: false, error: 'Please add a name for every ticket.'});

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const s = settings_();
    if (!s.open) return json_({ok: false, error: 'Sign-ups are closed. Please message the organizer.'});
    if (s.cap) {
      const rows = rows_();
      const n1 = rows.filter(r => r[8] === 'Yes').length, n2 = rows.filter(r => r[9] === 'Yes').length;
      if (d1 && n1 + people.length > s.cap) return json_({ok: false, error: 'Jan 1 has only ' + Math.max(0, s.cap - n1) + ' spots left.'});
      if (d2 && n2 + people.length > s.cap) return json_({ok: false, error: 'Jan 2 has only ' + Math.max(0, s.cap - n2) + ' spots left.'});
    }
    const order = 'YYC-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const now = new Date();
    let total = 0;
    const out = people.map(p => {
      const t = TICKETS[p.ticket] || TICKETS.basic;
      total += t[1];
      return [now, order, name, phone, clean_(p.name, 60), t[0], t[1], DECKS[p.deck] || DECKS.play,
        d1 ? 'Yes' : '', d2 ? 'Yes' : '', pay, notes, false, false, false, false, false, email];
    });
    const sh = SpreadsheetApp.getActive().getSheetByName(SHEET);
    const start = lastDataRow_(sh) + 1;
    sh.getRange(start, 1, out.length, HEAD.length).setValues(out);
    sh.getRange(start, 13, out.length, 5).insertCheckboxes();
    sh.getRange(start, 7, out.length, 1).setNumberFormat('$0');

    if (NOTIFY) {
      try {
        MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
          'New Altered sign-up: ' + name + ' (' + out.length + ' ticket' + (out.length > 1 ? 's' : '') + ')',
          'Order ' + order + '\nBooked by: ' + name + '\nPhone: ' + phone + (email ? '\nEmail: ' + email : '') + '\nDays: ' + [d1 && 'Jan 1', d2 && 'Jan 2'].filter(Boolean).join(', ') +
          '\nPayment: ' + pay + ', $' + total + '\n\n' + out.map(r => r[4] + ': ' + r[5] + ', ' + r[7]).join('\n') + (notes ? '\n\nNotes: ' + notes : ''));
      } catch (err) { /* email is optional */ }
    }
    return json_({ok: true, order: order, total: total});
  } finally {
    lock.releaseLock();
  }
}
