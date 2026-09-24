(function () {
  'use strict';

  const CFG = window.LEAGUE_CONFIG;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const NEXT = { '': 'y', y: 'm', m: '' };
  const STATE_LABEL = { y: 'Available', m: 'If needed', '': 'Not available' };

  // ---------- helpers ----------

  const pad = (n) => String(n).padStart(2, '0');
  const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmtShort = (d) => `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  const fmtLong = (d) => d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
  const nameKey = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();

  function parseISO(s) {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function daysBetween(a, b) {
    return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
      Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
  }

  function fmtTime(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const suffix = h >= 12 ? 'pm' : 'am';
    const h12 = h % 12 || 12;
    return m ? `${h12}:${pad(m)} ${suffix}` : `${h12} ${suffix}`;
  }

  const timeRange = (def) => `${fmtTime(def.start)} – ${fmtTime(def.end)}`;

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function store(kind, key, value) {
    try {
      const s = kind === 'session' ? sessionStorage : localStorage;
      if (value === undefined) return JSON.parse(s.getItem(key) || 'null');
      if (value === null) s.removeItem(key);
      else s.setItem(key, JSON.stringify(value));
    } catch (e) { /* storage unavailable: conveniences only */ }
    return null;
  }

  // ---------- season slots ----------

  const DEFS = CFG.slots;
  const DEF_BY_ID = Object.fromEntries(DEFS.map((d) => [d.id, d]));
  const BLACKOUT = new Set(CFG.blackoutDates || []);
  const SLOTS = [];
  const SLOT_BY_ID = {};
  const WEEKS = [];

  (function buildSlots() {
    const end = parseISO(CFG.seasonEnd);
    const weekByKey = {};
    for (let d = parseISO(CFG.seasonStart); d <= end; d.setDate(d.getDate() + 1)) {
      const iso = toISO(d);
      if (BLACKOUT.has(iso)) continue;
      const monday = new Date(d);
      monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
      const wk = toISO(monday);
      DEFS.forEach((def) => {
        if (def.day !== d.getDay()) return;
        const slot = { id: `${iso}_${def.id}`, iso, date: new Date(d), def };
        SLOTS.push(slot);
        SLOT_BY_ID[slot.id] = slot;
        if (!weekByKey[wk]) {
          weekByKey[wk] = { key: wk, monday, cells: {} };
          WEEKS.push(weekByKey[wk]);
        }
        weekByKey[wk].cells[def.id] = slot;
      });
    }
    SLOTS.sort((a, b) => a.date - b.date || a.def.start.localeCompare(b.def.start));
  })();

  // "Oct 12" on narrow screens, "Oct 12–18" / "Oct 26 – Nov 1" when there's room.
  function weekLabel(week) {
    const sun = new Date(week.monday);
    sun.setDate(sun.getDate() + 6);
    const rest = sun.getMonth() === week.monday.getMonth() ? `–${sun.getDate()}` : ` – ${fmtShort(sun)}`;
    return `${esc(fmtShort(week.monday))}<span class="week-rest">${esc(rest)}</span>`;
  }

  // ---------- data layer ----------

  function remoteApi(url) {
    async function call(req) {
      const res = await req;
      if (!res.ok) throw new Error(`Server responded ${res.status}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      return data;
    }
    // A plain-text POST body avoids a CORS preflight, which Apps Script can't answer.
    const post = (payload) => call(fetch(url, { method: 'POST', body: JSON.stringify(payload) }));
    return {
      demo: false,
      getState: () => call(fetch(`${url}?action=state&t=${Date.now()}`)),
      submit: (p) => post({ action: 'submit', ...p }),
      checkAdmin: (p) => post({ action: 'checkAdmin', ...p }),
      publish: (p) => post({ action: 'publish', ...p }),
      deleteResponse: (p) => post({ action: 'delete', ...p })
    };
  }

  // Made-up players so demo mode shows what results look like. Each has favourite
  // time slots and a few weeks they're away; the random seed keeps it stable.
  function exampleResponses() {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const people = [
      ['Jordan (example)', { 'sat-aft': 0.85, 'sun-aft': 0.6, 'fri-eve': 0.3 }],
      ['Priya (example)', { 'tue-eve': 0.5, 'wed-eve': 0.7, 'fri-eve': 0.6, 'sat-aft': 0.5 }],
      ['Marco (example)', { 'sat-aft': 0.75, 'sat-eve': 0.6, 'sun-aft': 0.4 }],
      ['Aiko (example)', { 'fri-eve': 0.8, 'sat-eve': 0.5, 'sat-aft': 0.4 }],
      ['Sam (example)', { 'mon-eve': 0.45, 'sun-aft': 0.8, 'sat-aft': 0.6, 'wed-eve': 0.3 }],
      ['Leila (example)', { 'tue-eve': 0.4, 'wed-eve': 0.6, 'sat-aft': 0.7, 'sun-aft': 0.5 }]
    ];
    const out = {};
    people.forEach(([name, likes]) => {
      const away = new Set(WEEKS.filter(() => rand() < 0.15).map((w) => w.key));
      const availability = {};
      WEEKS.forEach((w) => {
        if (away.has(w.key)) return;
        Object.values(w.cells).forEach((s) => {
          const r = rand();
          const p = likes[s.def.id] || 0.05;
          if (r < p) availability[s.id] = 'y';
          else if (r < p + 0.12) availability[s.id] = 'm';
        });
      });
      out[nameKey(name)] = { name, pin: '0000', availability, note: '', updatedAt: new Date().toISOString() };
    });
    return out;
  }

  function demoApi() {
    const KEY = 'altered-league-demo';
    let mem = null; // used when browser storage is unavailable
    const load = () => {
      if (!mem) mem = store('local', KEY) || { responses: exampleResponses(), schedule: null };
      return mem;
    };
    const save = (db) => { mem = db; store('local', KEY, db); };
    const ok = (v) => Promise.resolve(v);
    const fail = (msg) => Promise.reject(new Error(msg));
    const checkKey = (k) => k === 'demo';
    return {
      demo: true,
      reset(withExamples) {
        save({ responses: withExamples ? exampleResponses() : {}, schedule: null });
      },
      getState() {
        const db = load();
        return ok({
          responses: Object.values(db.responses).map(({ pin, ...r }) => r),
          schedule: db.schedule
        });
      },
      submit({ name, pin, availability, note }) {
        const db = load();
        const key = nameKey(name);
        const existing = db.responses[key];
        if (existing && existing.pin !== pin) return fail('That name already has a response. Enter the PIN you used before to update it.');
        db.responses[key] = { name: name.trim(), pin, availability, note, updatedAt: new Date().toISOString() };
        save(db);
        return ok({ ok: true });
      },
      checkAdmin: ({ adminKey }) => (checkKey(adminKey) ? ok({ ok: true }) : fail('Wrong organizer key. In demo mode the key is "demo".')),
      publish({ adminKey, schedule }) {
        if (!checkKey(adminKey)) return fail('Wrong organizer key.');
        const db = load();
        db.schedule = schedule;
        save(db);
        return ok({ ok: true });
      },
      deleteResponse({ adminKey, name }) {
        if (!checkKey(adminKey)) return fail('Wrong organizer key.');
        const db = load();
        delete db.responses[nameKey(name)];
        save(db);
        return ok({ ok: true });
      }
    };
  }

  const api = CFG.apiUrl ? remoteApi(CFG.apiUrl) : demoApi();
  // Embedded previews (such as a claude.ai artifact) block file downloads.
  const CAN_DOWNLOAD = !window.claude;

  // ---------- app state ----------

  const saved = store('local', 'altered-league-me') || {};
  const state = {
    responses: [],
    schedule: null,
    loaded: false,
    name: saved.name || '',
    pin: saved.pin || '',
    draft: {},
    note: '',
    draftDirty: false,
    loadedFor: null,
    saveMsg: null,
    adminKey: store('session', 'altered-league-admin') || null,
    adminMsg: null,
    selected: new Set(),
    focus: null,
    eventsToSchedule: CFG.eventsToSchedule,
    minGap: CFG.minDaysBetween,
    maxGap: CFG.maxDaysBetween,
    venue: CFG.venue || '',
    message: '',
    tab: 'availability',
    confirming: null
  };

  function responseFor(name) {
    const k = nameKey(name);
    return k ? state.responses.find((r) => nameKey(r.name) === k) : undefined;
  }

  // Pull a returning player's saved answers into the grid, unless they've already started editing.
  function syncDraftFromSaved() {
    const r = responseFor(state.name);
    const k = nameKey(state.name);
    if (r && state.loadedFor !== k && !state.draftDirty) {
      state.draft = { ...(r.availability || {}) };
      state.note = r.note || '';
      state.loadedFor = k;
    }
  }

  function tally(slotId) {
    const t = { y: [], m: [], n: [] };
    state.responses.forEach((r) => {
      const v = (r.availability || {})[slotId];
      (v === 'y' ? t.y : v === 'm' ? t.m : t.n).push(r.name);
    });
    t.score = t.y.length + 0.5 * t.m.length;
    return t;
  }

  // Pick `k` slots, spaced minGap..maxGap days apart, that maximize total attendance.
  // Maybes count half; a small penalty nudges spacing toward an even two weeks.
  function suggest(k, minGap, maxGap) {
    const n = SLOTS.length;
    const score = SLOTS.map((s) => tally(s.id).score);
    for (let want = k; want >= 1; want--) {
      const dp = [score.slice()];
      const prev = [new Array(n).fill(-1)];
      for (let j = 1; j < want; j++) {
        dp[j] = new Array(n).fill(-Infinity);
        prev[j] = new Array(n).fill(-1);
        for (let i = 0; i < n; i++) {
          for (let p = 0; p < i; p++) {
            if (dp[j - 1][p] === -Infinity) continue;
            const gap = daysBetween(SLOTS[p].date, SLOTS[i].date);
            if (gap < minGap || gap > maxGap) continue;
            const v = dp[j - 1][p] + score[i] - 0.05 * Math.abs(gap - 14);
            if (v > dp[j][i]) { dp[j][i] = v; prev[j][i] = p; }
          }
        }
      }
      let best = -1;
      dp[want - 1].forEach((v, i) => { if (v > -Infinity && (best < 0 || v > dp[want - 1][best])) best = i; });
      if (best < 0) continue;
      const picks = [];
      for (let j = want - 1, i = best; j >= 0; i = prev[j][i], j--) picks.unshift(SLOTS[i].id);
      return picks;
    }
    return [];
  }

  // ---------- calendar export ----------

  function icsText(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  }

  function buildIcs(schedule) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Altered League Scheduler//EN', 'CALSCALE:GREGORIAN'];
    schedule.events.forEach((ev, i) => {
      const day = ev.date.replace(/-/g, '');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${ev.id}@altered-league-scheduler`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${day}T${ev.start.replace(':', '')}00`,
        `DTEND:${day}T${ev.end.replace(':', '')}00`,
        `SUMMARY:${icsText(`${CFG.leagueName} – Event ${i + 1}`)}`
      );
      if (schedule.venue) lines.push(`LOCATION:${icsText(schedule.venue)}`);
      if (schedule.message) lines.push(`DESCRIPTION:${icsText(schedule.message)}`);
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.join('\r\n');
  }

  function downloadIcs() {
    const blob = new Blob([buildIcs(state.schedule)], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'league-schedule.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---------- rendering ----------

  function gridHead(clickable) {
    return `<thead><tr><th class="week-col">Week</th>${DEFS.map((d) => `
      <th scope="col">${clickable ? `<button type="button" class="col-btn" data-col="${d.id}" title="Set every ${esc(d.label)}">` : ''}
        <span class="col-label"><span class="lbl-full">${esc(d.label)}</span><span class="lbl-short">${esc(d.short || d.label)}</span></span><span class="col-time">${esc(timeRange(d))}</span>
      ${clickable ? '</button>' : ''}</th>`).join('')}</tr></thead>`;
  }

  function renderPublished() {
    const el = document.getElementById('published');
    const sch = state.schedule;
    if (!sch || !sch.events || !sch.events.length) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `
      <div class="published-head">
        <div>
          <p class="eyebrow">Official schedule</p>
          <h2>${sch.events.length} league events</h2>
        </div>
        ${CAN_DOWNLOAD ? '<button type="button" class="btn" data-action="ics">Add to calendar</button>' : ''}
      </div>
      ${sch.venue ? `<p class="venue">📍 ${esc(sch.venue)}</p>` : ''}
      ${sch.message ? `<p class="message">${esc(sch.message)}</p>` : ''}
      <ol class="event-list">${sch.events.map((ev) => {
        const d = parseISO(ev.date);
        return `<li><span class="event-date">${esc(fmtLong(d))}</span><span class="event-time">${esc(fmtTime(ev.start))} – ${esc(fmtTime(ev.end))}</span></li>`;
      }).join('')}</ol>`;
  }

  function renderAvailability() {
    const el = document.getElementById('tab-availability');
    const existing = responseFor(state.name);
    const hasName = nameKey(state.name).length > 0;
    const count = Object.values(state.draft).filter(Boolean).length;
    const msg = state.saveMsg;

    el.innerHTML = `
      <div class="card">
        <h2>Who are you?</h2>
        <div class="identity">
          <label>Your name
            <input id="in-name" type="text" autocomplete="name" maxlength="40" value="${esc(state.name)}" placeholder="e.g. Sam R.">
          </label>
          <label>PIN <span class="hint">(4–8 digits, so only you can edit your answers)</span>
            <input id="in-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" value="${esc(state.pin)}" placeholder="••••">
          </label>
        </div>
        ${existing ? `<p class="note-ok">Welcome back, ${esc(existing.name)}. Your saved answers are loaded below. Enter the same PIN to save changes.</p>` : ''}
      </div>

      <div class="card">
        <div class="card-head">
          <h2>When can you play?</h2>
          <div class="legend">
            <span><i class="sw sw-y"></i>Available</span>
            <span><i class="sw sw-m"></i>If needed</span>
            <span><i class="sw sw-n"></i>Not available</span>
          </div>
        </div>
        <p class="hint">Tap a box to switch between <strong>Available</strong>, <strong>If needed</strong>, and <strong>Not available</strong>. Tap a column heading to set that whole column at once.</p>
        <div class="grid-scroll">
          <table class="grid avail-grid">
            ${gridHead(true)}
            <tbody>${WEEKS.map((w) => `<tr><th scope="row" class="week-col">${weekLabel(w)}</th>${DEFS.map((def) => {
              const s = w.cells[def.id];
              if (!s) return '<td class="empty"></td>';
              const v = state.draft[s.id] || '';
              return `<td><button type="button" class="cell st-${v || 'n'}" data-slot="${s.id}" aria-label="${esc(`${fmtLong(s.date)}, ${def.label}: ${STATE_LABEL[v]}`)}">
                <span class="cell-date">${s.date.getDate()}</span><span class="cell-mark">${v === 'y' ? '✓' : v === 'm' ? '?' : ''}</span></button></td>`;
            }).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>
        <div class="row-actions">
          <button type="button" class="btn-link" data-action="clear">Clear all</button>
          <span class="hint">${count} of ${SLOTS.length} time slots marked</span>
        </div>
        <label class="block">Anything the organizer should know? <span class="hint">(optional)</span>
          <textarea id="in-note" maxlength="300" rows="2" placeholder="e.g. I can only stay until 9 on Fridays">${esc(state.note)}</textarea>
        </label>
        <div class="save-row">
          <button type="button" class="btn primary" data-action="save" ${!state.loaded || !hasName ? 'disabled' : ''}>${existing ? 'Update my availability' : 'Submit my availability'}</button>
          ${msg ? `<span class="msg ${msg.ok ? 'ok' : 'err'}" role="status">${esc(msg.text)}</span>` : ''}
        </div>
      </div>`;
  }

  function renderResults() {
    const el = document.getElementById('tab-results');
    const n = state.responses.length;
    const tallies = Object.fromEntries(SLOTS.map((s) => [s.id, tally(s.id)]));
    const maxScore = Math.max(1, ...Object.values(tallies).map((t) => t.score));
    const top = SLOTS.filter((s) => tallies[s.id].score > 0)
      .sort((a, b) => tallies[b.id].score - tallies[a.id].score || a.date - b.date)
      .slice(0, 8);
    const focus = state.focus && SLOT_BY_ID[state.focus];

    el.innerHTML = `
      <div class="card">
        <div class="card-head">
          <h2>Group availability</h2>
          <button type="button" class="btn" data-action="refresh">Refresh</button>
        </div>
        <p class="hint">${n === 0 ? 'No responses yet. Share this page with your players.' :
          `${n} player${n === 1 ? ' has' : 's have'} responded. Each box shows how many can make it (plus “if needed”). Darker means more players. Tap a box to see who.`}</p>
        <div class="grid-scroll">
          <table class="grid results-grid">
            ${gridHead(false)}
            <tbody>${WEEKS.map((w) => `<tr><th scope="row" class="week-col">${weekLabel(w)}</th>${DEFS.map((def) => {
              const s = w.cells[def.id];
              if (!s) return '<td class="empty"></td>';
              const t = tallies[s.id];
              const heat = Math.round((t.score / maxScore) * 100);
              const cls = [heat > 55 ? 'hot' : '', state.selected.has(s.id) ? 'selected' : '', state.focus === s.id ? 'focused' : ''].join(' ');
              return `<td><button type="button" class="heat ${cls}" style="--heat:${heat}%" data-focus="${s.id}"
                aria-label="${esc(`${fmtLong(s.date)}, ${def.label}: ${t.y.length} available, ${t.m.length} if needed`)}">
                <span class="cell-date">${s.date.getDate()}</span>
                <span class="heat-count">${t.y.length}${t.m.length ? `<small>+${t.m.length}</small>` : ''}</span></button></td>`;
            }).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>
        ${state.selected.size ? '<p class="hint"><i class="sw sw-sel"></i> Outlined boxes are in the organizer’s draft schedule.</p>' : ''}
      </div>

      ${focus ? renderFocus(focus, tallies[focus.id]) : ''}

      ${top.length ? `<div class="card">
        <h2>Best time slots</h2>
        <ol class="top-list">${top.map((s) => {
          const t = tallies[s.id];
          return `<li><button type="button" class="top-item" data-focus="${s.id}">
            <span>${esc(fmtLong(s.date))} · ${esc(s.def.label)}</span>
            <span class="top-count">${t.y.length} available${t.m.length ? `, ${t.m.length} if needed` : ''}</span></button></li>`;
        }).join('')}</ol>
      </div>` : ''}

      ${renderOrganizer()}`;
  }

  function renderFocus(s, t) {
    const list = (title, names, cls) => `<div class="who ${cls}"><h3>${title} (${names.length})</h3>
      ${names.length ? `<ul>${names.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="hint">Nobody</p>'}</div>`;
    const notes = state.responses.filter((r) => r.note && ((r.availability || {})[s.id]));
    return `<div class="card focus-card">
      <div class="card-head">
        <div><p class="eyebrow">${esc(s.def.label)} · ${esc(timeRange(s.def))}</p><h2>${esc(fmtLong(s.date))}</h2></div>
        ${state.adminKey ? `<button type="button" class="btn ${state.selected.has(s.id) ? '' : 'primary'}" data-toggle="${s.id}">
          ${state.selected.has(s.id) ? 'Remove from schedule' : 'Add to schedule'}</button>` : ''}
      </div>
      <div class="who-grid">
        ${list('Available', t.y, 'who-y')}${list('If needed', t.m, 'who-m')}${list('Not available', t.n, 'who-n')}
      </div>
      ${notes.length ? `<div class="notes"><h3>Notes from these players</h3><ul>${notes.map((r) => `<li><strong>${esc(r.name)}:</strong> ${esc(r.note)}</li>`).join('')}</ul></div>` : ''}
    </div>`;
  }

  function renderOrganizer() {
    const msg = state.adminMsg;
    const msgHtml = msg ? `<p class="msg ${msg.ok ? 'ok' : 'err'}" role="status">${esc(msg.text)}</p>` : '';
    if (!state.adminKey) {
      return `<div class="card organizer">
        <h2>Organizer tools</h2>
        <p class="hint">Enter the organizer key to pick dates and publish the season schedule.</p>
        <div class="inline-form">
          <input id="in-admin" type="password" placeholder="Organizer key" autocomplete="off">
          <button type="button" class="btn" data-action="unlock">Unlock</button>
        </div>
        ${msgHtml}
      </div>`;
    }
    const picks = [...state.selected].map((id) => SLOT_BY_ID[id]).filter(Boolean).sort((a, b) => a.date - b.date);
    return `<div class="card organizer">
      <div class="card-head"><h2>Organizer tools</h2><button type="button" class="btn-link" data-action="lock">Lock</button></div>

      <h3>1. Get a suggestion</h3>
      <p class="hint">Picks the dates that the most players can make, spaced about two weeks apart. “If needed” counts as half a player.</p>
      <div class="suggest-form">
        <label>Events <input id="in-k" type="number" min="1" max="12" value="${state.eventsToSchedule}"></label>
        <label>Min days apart <input id="in-min" type="number" min="1" max="60" value="${state.minGap}"></label>
        <label>Max days apart <input id="in-max" type="number" min="1" max="60" value="${state.maxGap}"></label>
        <button type="button" class="btn" data-action="suggest">Suggest schedule</button>
      </div>

      <h3>2. Adjust</h3>
      <p class="hint">Tap any box in the grid above, then use <em>Add to schedule</em> or <em>Remove from schedule</em>.</p>
      ${picks.length ? `<ol class="pick-list">${picks.map((s, i) => {
        const t = tally(s.id);
        const gap = i ? daysBetween(picks[i - 1].date, s.date) : null;
        return `<li><div><strong>${esc(fmtLong(s.date))}</strong> · ${esc(s.def.label)}
          <span class="hint">${t.y.length} available${t.m.length ? `, ${t.m.length} if needed` : ''}${gap !== null ? ` · ${gap} days after previous` : ''}</span></div>
          <button type="button" class="btn-link" data-toggle="${s.id}">Remove</button></li>`;
      }).join('')}</ol>` : '<p class="hint">No dates picked yet.</p>'}

      <h3>3. Publish</h3>
      <label class="block">Venue <input id="in-venue" type="text" maxlength="120" value="${esc(state.venue)}" placeholder="Store name and address"></label>
      <label class="block">Message to players <textarea id="in-message" rows="2" maxlength="500" placeholder="Optional">${esc(state.message)}</textarea></label>
      <div class="save-row">
        <button type="button" class="btn primary" data-action="publish" ${picks.length ? '' : 'disabled'}>${state.confirming === 'publish' ? 'Tap again to publish' : 'Publish schedule'}</button>
        ${state.schedule ? `<button type="button" class="btn-link danger" data-action="unpublish">${state.confirming === 'unpublish' ? 'Tap again to unpublish' : 'Unpublish'}</button>` : ''}
      </div>
      ${msgHtml}

      <h3>Responses (${state.responses.length})</h3>
      ${state.responses.length ? `<ul class="player-list">${state.responses.slice().sort((a, b) => a.name.localeCompare(b.name)).map((r) => {
        const c = Object.values(r.availability || {});
        return `<li><div><strong>${esc(r.name)}</strong> <span class="hint">${c.filter((v) => v === 'y').length} available, ${c.filter((v) => v === 'm').length} if needed${r.updatedAt ? ` · updated ${esc(new Date(r.updatedAt).toLocaleDateString())}` : ''}</span>
          ${r.note ? `<div class="hint">“${esc(r.note)}”</div>` : ''}</div>
          <button type="button" class="btn-link danger" data-delete="${esc(r.name)}">${state.confirming === `delete:${r.name}` ? 'Tap again to delete' : 'Delete'}</button></li>`;
      }).join('')}</ul>` : '<p class="hint">Nobody yet.</p>'}
    </div>`;
  }

  function render() {
    renderPublished();
    if (state.tab === 'availability') renderAvailability();
    else renderResults();
    document.getElementById('tab-availability').hidden = state.tab !== 'availability';
    document.getElementById('tab-results').hidden = state.tab !== 'results';
    document.querySelectorAll('.tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
  }

  // Re-render without losing the caret in whichever text field has focus.
  function rerender() {
    const a = document.activeElement;
    const id = a && a.id;
    const sel = id && 'selectionStart' in a ? [a.selectionStart, a.selectionEnd] : null;
    render();
    const el = id && document.getElementById(id);
    if (el) {
      el.focus();
      if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* number inputs */ }
    }
  }

  // ---------- actions ----------

  async function refresh() {
    const status = document.getElementById('load-status');
    try {
      const data = await api.getState();
      state.responses = data.responses || [];
      state.schedule = data.schedule || null;
      if (!state.loaded && state.schedule) {
        state.selected = new Set((state.schedule.events || []).map((e) => e.id).filter((id) => SLOT_BY_ID[id]));
        state.venue = state.schedule.venue || state.venue;
        state.message = state.schedule.message || '';
      }
      state.loaded = true;
      status.hidden = true;
      syncDraftFromSaved();
    } catch (err) {
      status.hidden = false;
      status.className = 'status-line err';
      status.textContent = `Couldn't load league data: ${err.message}. Check your connection and reload the page.`;
    }
    render();
  }

  async function save() {
    const name = state.name.trim().replace(/\s+/g, ' ');
    if (!name) { state.saveMsg = { ok: false, text: 'Enter your name first.' }; return render(); }
    if (!/^\d{4,8}$/.test(state.pin)) { state.saveMsg = { ok: false, text: 'Choose a PIN of 4 to 8 digits.' }; return render(); }
    const availability = Object.fromEntries(Object.entries(state.draft).filter(([id, v]) => v && SLOT_BY_ID[id]));
    state.saveMsg = { ok: true, text: 'Saving…' };
    render();
    try {
      await api.submit({ name, pin: state.pin, availability, note: state.note.trim() });
      store('local', 'altered-league-me', { name, pin: state.pin });
      state.draftDirty = false;
      state.loadedFor = nameKey(name);
      await refresh();
      state.saveMsg = { ok: true, text: 'Saved! You can come back and change this any time.' };
    } catch (err) {
      state.saveMsg = { ok: false, text: err.message };
    }
    render();
  }

  async function adminCall(fn, okText) {
    state.adminMsg = { ok: true, text: 'Working…' };
    render();
    try {
      await fn();
      await refresh();
      state.adminMsg = okText ? { ok: true, text: okText } : null;
    } catch (err) {
      state.adminMsg = { ok: false, text: err.message };
    }
    render();
  }

  function buildSchedule() {
    const events = [...state.selected].map((id) => SLOT_BY_ID[id]).filter(Boolean)
      .sort((a, b) => a.date - b.date)
      .map((s) => ({ id: s.id, date: s.iso, label: s.def.label, start: s.def.start, end: s.def.end }));
    return { events, venue: state.venue.trim(), message: state.message.trim(), publishedAt: new Date().toISOString() };
  }

  const clampInt = (v, lo, hi, dflt) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
  };

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;

    // Destructive or public actions need a second tap on the same button.
    const confirmKey = t.dataset.delete ? `delete:${t.dataset.delete}` : ['publish', 'unpublish'].includes(t.dataset.action) ? t.dataset.action : null;
    if (confirmKey && state.confirming !== confirmKey) {
      state.confirming = confirmKey;
      return render();
    }
    const wasArmed = state.confirming;
    state.confirming = null;
    if (wasArmed && !confirmKey) render();

    if (t.dataset.tab) { state.tab = t.dataset.tab; return render(); }

    if (t.dataset.slot) {
      const id = t.dataset.slot;
      state.draft[id] = NEXT[state.draft[id] || ''];
      state.draftDirty = true;
      state.saveMsg = null;
      return render();
    }

    if (t.dataset.col) {
      const cells = WEEKS.map((w) => w.cells[t.dataset.col]).filter(Boolean);
      const vals = cells.map((s) => state.draft[s.id] || '');
      const to = vals.every((v) => v === 'y') ? 'm' : vals.every((v) => v === 'm') ? '' : 'y';
      cells.forEach((s) => { state.draft[s.id] = to; });
      state.draftDirty = true;
      state.saveMsg = null;
      return render();
    }

    if (t.dataset.focus) {
      state.focus = state.focus === t.dataset.focus ? null : t.dataset.focus;
      render();
      if (state.focus) document.querySelector('.focus-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    if (t.dataset.toggle) {
      const id = t.dataset.toggle;
      if (state.selected.has(id)) state.selected.delete(id); else state.selected.add(id);
      state.adminMsg = null;
      return render();
    }

    if (t.dataset.delete) {
      const name = t.dataset.delete;
      return adminCall(() => api.deleteResponse({ adminKey: state.adminKey, name }), `Deleted ${name}'s response.`);
    }

    switch (t.dataset.action) {
      case 'save': return save();
      case 'clear':
        state.draft = {};
        state.draftDirty = true;
        return render();
      case 'refresh': return refresh();
      case 'demo-reset':
      case 'demo-empty':
        api.reset(t.dataset.action === 'demo-reset');
        Object.assign(state, { loaded: false, selected: new Set(), focus: null, draft: {}, note: '', draftDirty: false, loadedFor: null, saveMsg: null, adminMsg: null, message: '', venue: CFG.venue || '' });
        return refresh();
      case 'ics': return downloadIcs();
      case 'unlock': {
        const key = document.getElementById('in-admin').value;
        if (!key) return;
        state.adminMsg = { ok: true, text: 'Checking…' };
        render();
        return api.checkAdmin({ adminKey: key }).then(() => {
          state.adminKey = key;
          store('session', 'altered-league-admin', key);
          state.adminMsg = null;
          render();
        }, (err) => {
          state.adminMsg = { ok: false, text: err.message };
          render();
        });
      }
      case 'lock':
        state.adminKey = null;
        store('session', 'altered-league-admin', null);
        return render();
      case 'suggest': {
        state.eventsToSchedule = clampInt(document.getElementById('in-k').value, 1, 12, CFG.eventsToSchedule);
        state.minGap = clampInt(document.getElementById('in-min').value, 1, 60, CFG.minDaysBetween);
        state.maxGap = Math.max(state.minGap, clampInt(document.getElementById('in-max').value, 1, 60, CFG.maxDaysBetween));
        const picks = suggest(state.eventsToSchedule, state.minGap, state.maxGap);
        state.selected = new Set(picks);
        state.adminMsg = picks.length < state.eventsToSchedule
          ? { ok: false, text: `Only ${picks.length} events fit with that spacing. Try a smaller minimum gap or fewer events.` }
          : { ok: true, text: `Suggested ${picks.length} dates. Review them below, then publish.` };
        return render();
      }
      case 'publish':
        return adminCall(() => api.publish({ adminKey: state.adminKey, schedule: buildSchedule() }), 'Schedule published.');
      case 'unpublish':
        return adminCall(() => api.publish({ adminKey: state.adminKey, schedule: null }), 'Schedule unpublished.');
    }
  });

  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'in-name') {
      state.name = t.value;
      state.saveMsg = null;
      const before = state.loadedFor;
      syncDraftFromSaved();
      // Only redraw when a returning player's saved answers were just pulled in.
      if (state.loadedFor !== before) rerender();
      else {
        const btn = document.querySelector('[data-action="save"]');
        if (btn) btn.disabled = !state.loaded || !nameKey(state.name);
      }
    } else if (t.id === 'in-pin') {
      state.pin = t.value.replace(/\D/g, '');
      if (t.value !== state.pin) t.value = state.pin;
    } else if (t.id === 'in-note') {
      state.note = t.value;
    } else if (t.id === 'in-venue') {
      state.venue = t.value;
    } else if (t.id === 'in-message') {
      state.message = t.value;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'in-admin') document.querySelector('[data-action="unlock"]')?.click();
  });

  // ---------- boot ----------

  document.title = `${CFG.leagueName} Scheduler`;
  document.getElementById('league-name').textContent = CFG.leagueName;
  document.getElementById('season-name').textContent = CFG.seasonName;
  document.getElementById('season-range').textContent =
    `Pick every time you could play between ${fmtLong(parseISO(CFG.seasonStart))} and ${fmtLong(parseISO(CFG.seasonEnd))}. ` +
    'Events run every two weeks.';
  document.getElementById('demo-banner').hidden = !api.demo;
  render();
  refresh();
})();
