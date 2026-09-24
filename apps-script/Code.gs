/**
 * Backend for the league scheduler. Stores player availability and the
 * published schedule in the Google Sheet this script is attached to.
 *
 * Setup (details in README.md):
 *   1. Extensions → Apps Script in your Google Sheet, paste this file in.
 *   2. Project Settings → Script properties → add ADMIN_KEY = <your organizer key>.
 *   3. Run `setup` once, then Deploy → New deployment → Web app
 *      (Execute as: Me, Who has access: Anyone). Copy the URL into config.js.
 */

var RESPONSES = 'Responses';
var SCHEDULE = 'Schedule';
var HEADERS = ['Name key', 'Name', 'PIN hash', 'Availability (JSON)', 'Note', 'Updated'];
var SLOT_ID = /^\d{4}-\d{2}-\d{2}_[a-z0-9-]{1,32}$/;

function setup() {
  responsesSheet_();
  scheduleSheet_();
  pinSalt_();
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || 'state';
  if (action !== 'state') return json_({ error: 'Unknown action' });
  return json_(getState_());
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ error: 'Bad request' });
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    switch (body.action) {
      case 'submit': return json_(submit_(body));
      case 'checkAdmin': return json_(requireAdmin_(body) || { ok: true });
      case 'publish': return json_(requireAdmin_(body) || publish_(body));
      case 'delete': return json_(requireAdmin_(body) || deleteResponse_(body));
      default: return json_({ error: 'Unknown action' });
    }
  } finally {
    lock.releaseLock();
  }
}

// ---------- actions ----------

function getState_() {
  var rows = responsesSheet_().getDataRange().getValues().slice(1);
  var responses = rows.filter(function (r) { return r[0]; }).map(function (r) {
    return {
      name: String(r[1]),
      availability: parseJson_(r[3], {}),
      note: String(r[4] || ''),
      updatedAt: r[5] instanceof Date ? r[5].toISOString() : String(r[5] || '')
    };
  });
  var raw = scheduleSheet_().getRange(1, 1).getValue();
  return { responses: responses, schedule: parseJson_(raw, null) };
}

function submit_(body) {
  var name = String(body.name || '').trim().replace(/\s+/g, ' ');
  var pin = String(body.pin || '');
  var note = String(body.note || '').trim();
  if (!name || name.length > 40) return { error: 'Please enter a name (up to 40 characters).' };
  if (!/^\d{4,8}$/.test(pin)) return { error: 'Your PIN must be 4 to 8 digits.' };
  if (note.length > 300) return { error: 'Your note is too long (300 characters max).' };

  var availability = {};
  var src = body.availability || {};
  var keys = Object.keys(src);
  if (keys.length > 1000) return { error: 'Too many time slots.' };
  for (var i = 0; i < keys.length; i++) {
    var v = src[keys[i]];
    if (!SLOT_ID.test(keys[i]) || (v !== 'y' && v !== 'm')) return { error: 'Invalid availability data.' };
    availability[keys[i]] = v;
  }

  var key = name.toLowerCase();
  var hash = hashPin_(key, pin);
  var sheet = responsesSheet_();
  var row = findRow_(sheet, key);
  var values = [key, safeCell_(name), hash, JSON.stringify(availability), safeCell_(note), new Date()];
  if (row) {
    var storedHash = sheet.getRange(row, 3).getValue();
    if (storedHash !== hash) {
      return { error: 'That name already has a response. Enter the PIN you used before to update it, or add your last initial to your name.' };
    }
    sheet.getRange(row, 1, 1, values.length).setValues([values]);
  } else {
    sheet.appendRow(values);
  }
  return { ok: true };
}

function publish_(body) {
  var s = body.schedule;
  var cell = scheduleSheet_().getRange(1, 1);
  if (!s) {
    cell.setValue('');
    return { ok: true };
  }
  if (!Array.isArray(s.events) || s.events.length > 30) return { error: 'Invalid schedule.' };
  var events = [];
  for (var i = 0; i < s.events.length; i++) {
    var ev = s.events[i];
    if (!SLOT_ID.test(ev.id) || !/^\d{2}:\d{2}$/.test(ev.start) || !/^\d{2}:\d{2}$/.test(ev.end)) {
      return { error: 'Invalid schedule.' };
    }
    events.push({ id: ev.id, date: ev.id.slice(0, 10), label: String(ev.label || '').slice(0, 40), start: ev.start, end: ev.end });
  }
  var clean = {
    events: events,
    venue: String(s.venue || '').slice(0, 120),
    message: String(s.message || '').slice(0, 500),
    publishedAt: new Date().toISOString()
  };
  // Leading apostrophe keeps Sheets from treating the text as a formula.
  cell.setValue("'" + JSON.stringify(clean));
  return { ok: true };
}

function deleteResponse_(body) {
  var sheet = responsesSheet_();
  var row = findRow_(sheet, String(body.name || '').trim().replace(/\s+/g, ' ').toLowerCase());
  if (!row) return { error: 'No response found for that name.' };
  sheet.deleteRow(row);
  return { ok: true };
}

// ---------- helpers ----------

function requireAdmin_(body) {
  var key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!key) return { error: 'The organizer key is not set up yet. Add ADMIN_KEY under Project Settings → Script properties.' };
  if (String(body.adminKey || '') !== key) return { error: 'Wrong organizer key.' };
  return null;
}

function responsesSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(RESPONSES);
  if (!sheet) {
    sheet = ss.insertSheet(RESPONSES);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function scheduleSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SCHEDULE) || ss.insertSheet(SCHEDULE);
}

function findRow_(sheet, key) {
  var keys = sheet.getDataRange().getValues();
  for (var i = 1; i < keys.length; i++) {
    if (String(keys[i][0]) === key) return i + 1;
  }
  return 0;
}

function pinSalt_() {
  var props = PropertiesService.getScriptProperties();
  var salt = props.getProperty('PIN_SALT');
  if (!salt) {
    salt = Utilities.getUuid();
    props.setProperty('PIN_SALT', salt);
  }
  return salt;
}

function hashPin_(key, pin) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pinSalt_() + ':' + key + ':' + pin);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function safeCell_(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function parseJson_(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(String(raw).replace(/^'/, ''));
  } catch (err) {
    return fallback;
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
