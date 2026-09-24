// Runs apps-script/Code.gs against an in-memory fake of the Google services it uses.
// Usage: node tests/apps-script.test.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const assert = require('assert');

function fakeSheet() {
  const rows = [];
  // Like Sheets, a leading apostrophe marks text and is not part of the stored value.
  const store = (v) => (typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v);
  const range = (r, c, nr = 1, nc = 1) => ({
    getValue: () => (rows[r - 1] || [])[c - 1] ?? '',
    setValue: (v) => { rows[r - 1] = rows[r - 1] || []; rows[r - 1][c - 1] = store(v); },
    setValues: (vals) => vals.forEach((row, i) => row.forEach((v, j) => {
      rows[r - 1 + i] = rows[r - 1 + i] || [];
      rows[r - 1 + i][c - 1 + j] = store(v);
    }))
  });
  return {
    rows,
    appendRow: (vals) => rows.push(vals.map(store)),
    getDataRange: () => ({ getValues: () => rows.map((r) => r.slice()) }),
    getRange: range,
    deleteRow: (r) => rows.splice(r - 1, 1),
    setFrozenRows: () => {}
  };
}

function load(adminKey) {
  const sheets = {};
  const props = adminKey ? { ADMIN_KEY: adminKey } : {};
  const ctx = {
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (n) => sheets[n] || null,
        insertSheet: (n) => (sheets[n] = fakeSheet())
      })
    },
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } })
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      computeDigest: (alg, s) => Array.from(crypto.createHash(alg).update(s).digest()).map((b) => (b > 127 ? b - 256 : b)),
      getUuid: () => crypto.randomUUID()
    },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text) => ({ text, setMimeType() { return this; } })
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), ctx);
  const post = (body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  const get = () => JSON.parse(ctx.doGet({ parameter: { action: 'state' } }).text);
  return { ctx, sheets, props, post, get };
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`ok - ${name}`);
}

test('submit then read back, without leaking the PIN hash', () => {
  const b = load('secret');
  b.ctx.setup();
  const r = b.post({ action: 'submit', name: '  Sam   R. ', pin: '1234', availability: { '2026-10-14_wed-eve': 'y', '2026-10-17_sat-aft': 'm' }, note: 'hi' });
  assert.deepStrictEqual(r, { ok: true });
  const s = b.get();
  assert.strictEqual(s.responses.length, 1);
  assert.strictEqual(s.responses[0].name, 'Sam R.');
  assert.deepStrictEqual(s.responses[0].availability, { '2026-10-14_wed-eve': 'y', '2026-10-17_sat-aft': 'm' });
  assert.strictEqual(s.responses[0].note, 'hi');
  assert.ok(!JSON.stringify(s).includes(b.sheets.Responses.rows[1][2]), 'hash must not be returned');
  assert.strictEqual(s.schedule, null);
});

test('same name needs the same PIN to update; name match ignores case', () => {
  const b = load('secret');
  b.post({ action: 'submit', name: 'Alex', pin: '1111', availability: {} });
  assert.match(b.post({ action: 'submit', name: 'alex', pin: '2222', availability: {} }).error, /already has a response/);
  assert.deepStrictEqual(b.post({ action: 'submit', name: 'ALEX', pin: '1111', availability: { '2026-10-16_fri-eve': 'y' } }), { ok: true });
  const s = b.get();
  assert.strictEqual(s.responses.length, 1);
  assert.strictEqual(s.responses[0].name, 'ALEX');
  assert.deepStrictEqual(s.responses[0].availability, { '2026-10-16_fri-eve': 'y' });
});

test('rejects bad input', () => {
  const b = load('secret');
  assert.ok(b.post({ action: 'submit', name: '', pin: '1234', availability: {} }).error);
  assert.ok(b.post({ action: 'submit', name: 'A', pin: '12', availability: {} }).error);
  assert.ok(b.post({ action: 'submit', name: 'A', pin: '1234', availability: { bogus: 'y' } }).error);
  assert.ok(b.post({ action: 'submit', name: 'A', pin: '1234', availability: { '2026-10-14_wed-eve': 'x' } }).error);
  assert.ok(b.post({ action: 'nope' }).error);
  assert.strictEqual(JSON.parse(b.ctx.doPost({ postData: { contents: '{bad' } }).text).error, 'Bad request');
});

test('formula-looking names are stored as text', () => {
  const b = load('secret');
  b.post({ action: 'submit', name: '=HYPERLINK("x")', pin: '1234', availability: {} });
  assert.strictEqual(b.get().responses[0].name, '=HYPERLINK("x")');
});

test('admin key gates publish and delete', () => {
  const b = load('secret');
  b.post({ action: 'submit', name: 'Kim', pin: '1234', availability: {} });
  assert.match(b.post({ action: 'checkAdmin', adminKey: 'wrong' }).error, /Wrong/);
  assert.deepStrictEqual(b.post({ action: 'checkAdmin', adminKey: 'secret' }), { ok: true });

  const schedule = { events: [{ id: '2026-10-17_sat-aft', date: 'ignored', label: 'Sat afternoon', start: '12:00', end: '16:00' }], venue: 'The Shop', message: 'Bring decks' };
  assert.ok(b.post({ action: 'publish', adminKey: 'nope', schedule }).error);
  assert.deepStrictEqual(b.post({ action: 'publish', adminKey: 'secret', schedule }), { ok: true });
  const pub = b.get().schedule;
  assert.strictEqual(pub.events[0].date, '2026-10-17');
  assert.strictEqual(pub.venue, 'The Shop');
  assert.ok(pub.publishedAt);

  assert.ok(b.post({ action: 'publish', adminKey: 'secret', schedule: { events: [{ id: 'x', start: '1', end: '2' }] } }).error);
  assert.deepStrictEqual(b.post({ action: 'publish', adminKey: 'secret', schedule: null }), { ok: true });
  assert.strictEqual(b.get().schedule, null);

  assert.ok(b.post({ action: 'delete', adminKey: 'nope', name: 'Kim' }).error);
  assert.deepStrictEqual(b.post({ action: 'delete', adminKey: 'secret', name: 'kim' }), { ok: true });
  assert.strictEqual(b.get().responses.length, 0);
});

test('admin actions explain a missing ADMIN_KEY', () => {
  const b = load(null);
  assert.match(b.post({ action: 'checkAdmin', adminKey: '' }).error, /not set up/);
});

console.log(`\n${passed} tests passed`);
