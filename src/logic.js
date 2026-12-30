// Reine Logik ohne DOM: Konfiguration prüfen, Gäste-Modus lesen und schreiben, Texte bauen, Haus projizieren.

export const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const list = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]);
export const pad = (n) => String(n).padStart(2, '0');
export const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = (v, d) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? d : Number(v));
const bad = (t) => { throw new Error(`ha-guest-card: ${t}`); };

/** YAML macht aus 18:00 ohne Anführungszeichen die Zahl 1080. Beides verstehen. */
export function clock(v) {
  if (typeof v === 'number') return `${pad(Math.floor(v / 60) % 24)}:${pad(v % 60)}`;
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v === undefined || v === null ? '' : v));
  return m ? `${pad(Number(m[1]))}:${m[2]}` : '';
}

// ---------- Konfiguration ----------

export const ENTITIES = {
  active: 'input_boolean.gaeste_modus',
  data: 'input_text.gaeste_daten',
  until: 'input_datetime.gaeste_ende',
  ticks: 'input_text.gaeste_haken',
};
export const SCRIPTS = { callback: 'script.gaeste_rueckruf', alarm: 'script.gaeste_notfall', info: 'script.gaeste_info' };
export const RIGHTS = [['l', 'Rollos und Licht', true], ['r', 'Um Rückruf bitten', true], ['s', 'An der Haustür sprechen', true], ['t', 'Haustür öffnen', false]];

const listOf = (c, key, need) => {
  const v = c[key];
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) bad(`"${key}" muss eine Liste sein`);
  v.forEach((x, i) => { if (!x || typeof x !== 'object' || !x[need]) bad(`"${key}", Eintrag ${i + 1} braucht "${need}"`); });
  return v;
};
const point = (v, name, n = 2) => {
  if (!Array.isArray(v) || v.length !== n || !v.every((x) => Number.isFinite(Number(x)))) bad(`"${name}" braucht ${n} Zahlen, z. B. [${n === 2 ? '1.5, 4.2' : '0, 0, 10, 12'}]`);
  return v.map(Number);
};

export function normalize(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const guests = listOf(c, 'guests', 'name').map((g) => ({ ...g, name: String(g.name) }));
  if (!guests.length) guests.push({ name: 'Gast', anonymous: true });
  const floors = listOf(c, 'floors', 'name').map((f, i) => {
    const p = f.picture || null;
    if (p) point(p.box, `floors[${i}].picture.box`, 4);
    return {
      ...f,
      level: num(f.level, 0),
      picture: p,
      rooms: listOf(f, 'rooms', 'name').filter((r) => r.from && r.to).map((r) => {
        const a = point(r.from, `Raum ${r.name}, from`);
        const b = point(r.to, `Raum ${r.name}, to`);
        return { name: String(r.name), box: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])] };
      }),
      here: f.here ? point(f.here, `floors[${i}].here`) : null,
    };
  });
  const pins = listOf(c, 'pins', 'entity').map((p) => ({ ...p, entities: list(p.entity), pos: point(p.pos, `Nadel ${p.name || p.entity}, pos`), z: num(p.z, 1) }));
  const catalog = listOf(c, 'catalog', 'name').map((e) => {
    const floor = typeof e.floor === 'string' ? floors.findIndex((f) => f.name === e.floor) : num(e.floor, 0);
    if (floors.length && !floors[floor]) bad(`Katalog „${e.name}“: Etage „${e.floor}“ gibt es nicht`);
    return { ...e, name: String(e.name), room: e.room || '', floor, pos: e.pos ? point(e.pos, `Katalog „${e.name}“, pos`) : null, z: num(e.z, 1), way: list(e.way).map((w) => point(w, `Katalog „${e.name}“, way`)) };
  });
  const kids = c.kids || {};
  return {
    ...c,
    view: { rotate: num(c.view && c.view.rotate, 8), tilt: num(c.view && c.view.tilt, 50) },
    entities: { ...ENTITIES, ...(c.entities || {}) },
    scripts: { ...SCRIPTS, ...(c.scripts || {}) },
    guests,
    floors,
    pins,
    catalog,
    parents: listOf(c, 'parents', 'name').map((p, i) => ({ ...p, id: String(p.id || i + 1) })),
    until: (c.until || ['18:00', '20:00', '23:00', 'morgen 10:00', 'offen']).map((x) => (typeof x === 'number' ? clock(x) : String(x))),
    kids: {
      evening_from: clock(kids.evening_from) || '18:00',
      plan: listOf(kids, 'plan', 'text').map((p) => {
        const edge = ['start', 'end'].includes(p.time) ? p.time : '';
        if (edge && !p.calendar) bad(`Tagesplan „${p.text}“: „time: ${edge}“ braucht einen "calendar"`);
        return { ...p, edge, time: clock(p.time) };
      }),
      evening: listOf(kids, 'evening', 'title').map((s) => ({ ...s, time: clock(s.time), steps: list(s.steps).map((x) => (typeof x === 'string' ? { text: x } : x)) })),
    },
    emergency: { ...(c.emergency || {}), numbers: listOf(c.emergency || {}, 'numbers', 'number') },
    pin: c.pin === undefined || c.pin === null || c.pin === '' ? '' : String(c.pin),
  };
}

// ---------- Zustände ----------

const DEAD = ['unavailable', 'unknown', '', undefined, null];
export const val = (states, id) => (id && states[id] ? states[id].state : null);
export const alive = (states, id) => !DEAD.includes(val(states, id));

/** Laufender Gäste-Modus aus den Helfern, sonst null. */
export function readMode(states, ent) {
  if (val(states, ent.active) !== 'on') return null;
  let d = {};
  try { d = JSON.parse(val(states, ent.data)) || {}; } catch (e) { /* leer oder von Hand geändert */ }
  const u = String(val(states, ent.until) || '');
  const t = /^\d{4}-\d\d-\d\d/.test(u) ? new Date(u.replace(' ', 'T')) : null;
  return {
    names: Array.isArray(d.n) ? d.n.map(String) : [],
    kids: d.m === 'k',
    rights: typeof d.r === 'string' ? d.r : 'lrs',
    until: t && !Number.isNaN(t.getTime()) && t.getFullYear() < 2090 ? t : null,
  };
}

/** Für input_text (höchstens 255 Zeichen). */
export const modeData = (m) => JSON.stringify({ n: m.names, m: m.kids ? 'k' : 'b', r: m.rights });

/** Auswahl „Bis wann?“: „20:00“ heute, „morgen 10:00“, „offen“. Vergangene Zeiten fallen weg. */
export function untilOptions(opts, now) {
  return opts.map((o) => {
    if (/^offen$/i.test(o)) return { label: 'bis ich ausschalte', at: null };
    const t = new Date(now);
    const [h, m] = (clock(o.replace(/^morgen\s*/i, '')) || '00:00').split(':').map(Number);
    if (/^morgen/i.test(o)) t.setDate(t.getDate() + 1);
    t.setHours(h, m, 0, 0);
    return { label: o, at: t };
  }).filter((o) => !o.at || o.at > now);
}
export const untilValue = (at) => (at ? `${ymd(at)} ${hhmm(at)}:00` : '2099-12-31 00:00:00');

const LIGHTS = ['light', 'switch', 'input_boolean'];
export const isCover = (id) => String(id).startsWith('cover.');

/** Zustand einer Nadel: Rollo (auch mehrere zusammen) oder Licht. */
export function pinState(states, ids) {
  const ok = ids.filter((id) => alive(states, id));
  if (!ok.length) return { kind: isCover(ids[0]) ? 'cover' : 'light', dead: true, text: 'nicht erreichbar', on: false };
  if (!isCover(ids[0])) {
    const on = ok.some((id) => val(states, id) === 'on');
    return { kind: 'light', on, text: on ? 'an' : 'aus', next: on ? 'turn_off' : 'turn_on' };
  }
  const st = ok.map((id) => val(states, id));
  if (st.includes('opening') || st.includes('closing')) return { kind: 'cover', on: false, text: st.includes('opening') ? 'fährt auf, antippen stoppt' : 'fährt zu, antippen stoppt', next: 'stop_cover' };
  const pos = ok.map((id) => { const p = (states[id].attributes || {}).current_position; return Number.isFinite(p) ? p : val(states, id) === 'closed' ? 0 : 100; });
  const p = Math.round(pos.reduce((a, b) => a + b, 0) / pos.length);
  const text = p <= 1 ? 'zu' : p >= 99 ? 'offen' : pos.every((x) => x === pos[0]) ? `${p} % offen` : 'teils offen';
  return { kind: 'cover', on: false, position: p, text, next: p <= 1 ? 'open_cover' : 'close_cover' };
}

/** Dienstaufrufe für „Es blendet“ und „Es wird dunkel“. Ist die Rollo-Automatik im Gästezimmer aus, bleibt dessen Rollo stehen. */
export function sceneCalls(cfg, states, which) {
  const s = cfg[which] || {};
  const room = cfg.guest_room || {};
  const skip = which === 'dusk' && room.automatic && val(states, room.automatic) === 'off' ? list(room.cover) : [];
  const covers = list(s.covers).filter((id) => !skip.includes(id));
  const out = [];
  if (covers.length) {
    out.push(which === 'glare'
      ? ['cover', 'set_cover_position', { entity_id: covers, position: num(s.position, 50) }]
      : ['cover', 'close_cover', { entity_id: covers }]);
  }
  const lights = list(s.lights).filter((id) => LIGHTS.includes(id.split('.')[0]));
  if (lights.length) out.push(['homeassistant', 'turn_on', { entity_id: lights }]);
  return out;
}

export function autoText(cfg, states) {
  const r = cfg.guest_room || {};
  const on = val(states, r.automatic) !== 'off';
  const at = r.close_time && String(r.close_time).includes('.') ? clock(val(states, r.close_time)) : clock(r.close_time);
  return { on, long: on ? `an, das Rollo fährt ${at ? `um ${at} zu` : 'von selbst'}` : 'aus, das Rollo fährt nicht von selbst und das Fenster kann nachts auf Kipp bleiben', short: on ? `an, Rollo fährt ${at ? `um ${at} zu` : 'von selbst'}` : 'aus, Fenster kann auf Kipp bleiben' };
}

// ---------- Texte ----------

export const join = (a) => (a.length < 2 ? a[0] || '' : `${a.slice(0, -1).join(', ')} und ${a[a.length - 1]}`);
const known = (cfg, m) => m.names.filter((n) => !(cfg.guests.find((g) => g.name === n) || {}).anonymous);

export function greeting(cfg, m, now) {
  const n = known(cfg, m);
  const title = !n.length ? 'Willkommen bei uns' : n.length > 1 ? `Hallo ${join(n)}, schön, dass ihr da seid` : `Hallo ${n[0]}, schön, dass du da bist`;
  const back = m.kids && m.until && cfg.parents.length;
  const day = back && ymd(m.until) !== ymd(now) ? 'morgen ' : '';
  const sub = back ? `${join(cfg.parents.map((p) => p.name))} ${cfg.parents.length > 1 ? 'sind' : 'ist'} ${day}gegen ${hhmm(m.until)} zurück` : m.kids ? 'Alles Wichtige für heute' : `${m.names.length === 1 ? 'Fühl dich' : 'Fühlt euch'} wie zu Hause`;
  return { title, sub };
}

/** Texte für die Mitteilungen auf die Handys. */
export function messages(cfg, m) {
  const n = known(cfg, m);
  const who = n.length ? join(n) : 'Euer Besuch';
  const many = n.length > 1;
  return {
    who,
    callback: `${who} ${many ? 'bitten' : 'bittet'} um Rückruf`,
    alarm: `${who} ${many ? 'haben' : 'hat'} den Notfall-Knopf gedrückt. Bitte sofort anrufen.`,
    fine: `${who}: Uns geht’s gut`,
    leave: `${who} ${many ? 'gehen' : 'geht'} jetzt`,
  };
}

export const dial = (n) => `tel:${String(n).trim().replace(/(?!^\+)\D/g, '')}`;
export const wifiCode = (w) => {
  const q = (s) => String(s).replace(/([\\;,":])/g, '\\$1');
  return w.password ? `WIFI:T:WPA;S:${q(w.ssid)};P:${q(w.password)};;` : `WIFI:T:nopass;S:${q(w.ssid)};;`;
};

/** Antwort eines Elternteils: input_text mit „gesendet“ oder dem Antworttext, eine halbe Stunde sichtbar. */
export function answer(states, id, now) {
  const s = states[id];
  if (!s || DEAD.includes(s.state)) return null;
  const at = new Date(s.last_changed);
  if (now - at > 30 * 60000) return null;
  return s.state === 'gesendet' ? { sent: true } : { text: s.state, at: hhmm(at) };
}

// ---------- Kinder: Tagesplan und Abend ----------

/** Vor 5 Uhr zählt noch der Vortag, damit Häkchen einen langen Abend überstehen. */
export const dayKey = (now) => ymd(new Date(now.getTime() - 5 * 3600000));

export function readTicks(text, now) {
  const [day, rest] = String(text || '').split('|');
  return new Set(day === dayKey(now) && rest ? rest.split(',') : []);
}
export const writeTicks = (set, now) => `${dayKey(now)}|${[...set].join(',')}`.slice(0, 255);

export const isEvening = (cfg, m, now) => Boolean(m.kids && cfg.kids.evening.length && (hhmm(now) >= cfg.kids.evening_from || now.getHours() < 5));

const DAYS = ['so', 'mo', 'di', 'mi', 'do', 'fr', 'sa'];

/** Kalendereintrag der HA-API: Titel, Beginn, Ende, ganztägig. */
export function parseEvent(raw) {
  const part = (p) => {
    const v = p && typeof p === 'object' ? p.dateTime || p.date : p;
    if (!v) return null;
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v);
    return m ? { d: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), all: true } : { d: new Date(v), all: false };
  };
  const a = part(raw.start);
  if (!a) return null;
  const b = part(raw.end) || a;
  return { title: String(raw.summary || ''), start: a.d, end: b.d, all: a.all };
}

/** Alle Kalender, die der Tagesplan braucht. */
export const planCalendars = (cfg) => [...new Set(cfg.kids.plan.flatMap((p) => [p.calendar, p.closed]).filter(Boolean))];

const CLOSED = /geschlossen|schlie(ß|ss)|ferien|feiertag|keine kita/i;

/**
 * Tagesplan für heute. `calendar`: Der Punkt gilt nur an Tagen mit Terminen in diesem Kalender (Stundenplan),
 * `time: end` nimmt das Ende des letzten, `time: start` den Beginn des ersten. An anderen Tagen steht dort `free` oder nichts.
 * `closed`: Dasselbe bei einem ganztägigen Termin wie „Schließtag“ oder „Ferien“.
 * cals: je Kalender eine Liste, 'error' oder nichts (lädt noch). Ohne Antwort wird nie eine Uhrzeit behauptet.
 */
export function planToday(cfg, now, cals = {}) {
  const d = DAYS[now.getDay()];
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const today = (id) => (Array.isArray(cals[id]) ? cals[id].filter((e) => e.start < to && e.end > from) : null);
  const rows = [];
  cfg.kids.plan.forEach((p, i) => {
    if (p.days && !list(p.days).map((x) => String(x).toLowerCase().slice(0, 2)).includes(d)) return;
    const row = { ...p, key: `p${i}` };
    const off = () => { if (p.free) rows.push({ ...row, time: '', text: p.free, hint: '', info: true }); };
    if (p.closed && (today(p.closed) || []).some((e) => e.all && CLOSED.test(e.title))) { off(); return; }
    if (p.calendar) {
      const all = today(p.calendar);
      if (!all) {
        if (p.edge) row.note = cals[p.calendar] === 'error' ? 'Kalender fehlt' : 'lädt';
      } else {
        const ev = all.filter((e) => !e.all);
        if (!ev.length) { off(); return; }
        if (p.edge === 'end') row.time = hhmm(new Date(Math.max(...ev.map((e) => +e.end))));
        if (p.edge === 'start') row.time = hhmm(new Date(Math.min(...ev.map((e) => +e.start))));
      }
    }
    rows.push(row);
  });
  return rows.sort((a, b) => a.time.localeCompare(b.time));
}

/** Der erste Abschnitt, der noch nicht fertig gemeldet ist. */
export function eveningNow(cfg, ticks) {
  const all = cfg.kids.evening;
  const i = all.findIndex((s, k) => !ticks.has(`E${k}`));
  if (i < 0) return { done: true, total: all.length };
  return { i, stage: all[i], next: all[i + 1] || null, total: all.length };
}

// ---------- Haus ----------

export function projection(cfg) {
  const a = (cfg.view.rotate * Math.PI) / 180;
  const t = (cfg.view.tilt * Math.PI) / 180;
  const all = cfg.floors.flatMap((f) => f.rooms.map((r) => r.box));
  const mid = (i, j) => (all.length ? (Math.min(...all.map((b) => b[i])) + Math.max(...all.map((b) => b[j]))) / 2 : 0);
  const [cx, cy] = cfg.center ? cfg.center.map(Number) : [mid(0, 2), mid(1, 3)];
  return (x, y, z = 0) => {
    const dx = x - cx;
    const dy = y - cy;
    return [dx * Math.cos(a) - dy * Math.sin(a), (dx * Math.sin(a) + dy * Math.cos(a)) * Math.cos(t) - z * Math.sin(t)];
  };
}

/** Ausschnitt eines Geschosses in Pixeln: at(x, y, z) → [links, oben], dazu die Lage des Bildes. */
export function floorFrame(cfg, fi, w, h) {
  const fl = cfg.floors[fi];
  const p = projection(cfg);
  if (fl.picture) {
    const [bx, by, bw, bh] = fl.picture.box.map(Number);
    const k = w / bw;
    const ih = bh * k;
    const top = -Math.min(Math.max(0, ih - h), Math.max(0, num(fl.shift, (ih - h) / 2)));
    return { at: (x, y, z = 0) => { const [u, v] = p(x, y, z + fl.level); return [(u - bx) * k, (v - by) * k + top]; }, img: { width: w, height: ih, top } };
  }
  const pts = fl.rooms.flatMap(({ box: [a, b, c, d] }) => [[a, b], [c, b], [c, d], [a, d]]).flatMap(([x, y]) => [p(x, y, fl.level), p(x, y, fl.level + WALL)]);
  if (!pts.length) pts.push([-5, -5], [5, 5]);
  const us = pts.map((q) => q[0]);
  const vs = pts.map((q) => q[1]);
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  const k = Math.min((w - 150) / (u1 - u0), (h - 190) / (v1 - v0));
  const ox = (w - (u1 - u0) * k) / 2;
  const oy = (h - 60 - (v1 - v0) * k) / 2;
  return { at: (x, y, z = 0) => { const [u, v] = p(x, y, z + fl.level); return [(u - u0) * k + ox, (v - v0) * k + oy]; }, img: null };
}
export const WALL = 1.1;

export const seasonOf = (now) => ['winter', 'spring', 'summer', 'autumn'][Math.floor(((now.getMonth() + 1) % 12) / 3)];
/** Draußen dunkel? Sonne unter dem Horizont, ohne Sonnenwerte grob nach der Uhr. */
export function isDark(now, sun) {
  const el = sun && sun.attributes ? Number(sun.attributes.elevation) : NaN;
  if (Number.isFinite(el)) return el < 0;
  if (sun && ['above_horizon', 'below_horizon'].includes(sun.state)) return sun.state === 'below_horizon';
  return now.getHours() < 7 || now.getHours() >= 19;
}
/** Passendes Hausbild, gleiche Schreibweise wie in ha-eg-card: day, evening, night und seasons. */
export function pictureUrl(pic, now, sun) {
  const el = sun && sun.attributes ? Number(sun.attributes.elevation) : NaN;
  const time = Number.isFinite(el) ? (el < -4 ? 'night' : el < 6 && Number(sun.attributes.azimuth) > 180 ? 'evening' : 'day') : now.getHours() >= 7 && now.getHours() < 19 ? 'day' : 'night';
  const order = { night: ['night', 'evening', 'day'], evening: ['evening', 'day', 'night'], day: ['day', 'evening', 'night'] }[time];
  const s = pic.seasons || {};
  for (const set of [s[seasonOf(now)], pic, ...Object.values(s)]) {
    const k = set && order.find((x) => set[x]);
    if (k) return set[k];
  }
  return '';
}

/**
 * Seite des Namensschilds am markierten Punkt: 'l' = Schild läuft nach rechts, 'r' = nach links.
 * Gewinnt die Seite, auf der weniger verdeckt wird, sonst die mit mehr Platz. others: [x, y, halbe Breite].
 */
export function labelSide([x, y], text, others, width) {
  const w = 44 + String(text).length * 10;
  const hits = (a, b) => (a < 4 || b > width - 4 ? 99 : 0) + others.filter(([ox, oy, r]) => Math.abs(oy - y) < 32 && ox + r > a && ox - r < b).length;
  const right = hits(x - 18, x - 18 + w);
  const left = hits(x + 18 - w, x + 18);
  return left < right || (left === right && x > width / 2) ? 'r' : 'l';
}
