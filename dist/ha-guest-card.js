/* ha-guest-card – erzeugt aus src/, nicht von Hand ändern */
(() => {
const mod_qr = (() => {
// Kleiner QR-Code-Erzeuger ohne Abhängigkeiten: Byte-Modus, Fehlerkorrektur M, Version 1 bis 10 (bis 213 Zeichen).

const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; // Prüfwörter je Block
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
const ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

function gmul(a, b) {
  let r = 0;
  for (let i = 7; i >= 0; i--) {
    r = (r << 1) ^ ((r >>> 7) * 0x11d);
    r ^= ((b >>> i) & 1) * a;
  }
  return r;
}

function divisor(n) {
  const d = new Array(n).fill(0);
  d[n - 1] = 1;
  let root = 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      d[j] = gmul(d[j], root);
      if (j + 1 < n) d[j] ^= d[j + 1];
    }
    root = gmul(root, 2);
  }
  return d;
}

function remainder(data, div) {
  const r = div.map(() => 0);
  for (const b of data) {
    const f = b ^ r.shift();
    r.push(0);
    div.forEach((c, i) => { r[i] ^= gmul(c, f); });
  }
  return r;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function penalty(m) {
  const n = m.length;
  let p = 0;
  let dark = 0;
  for (const get of [(a, b) => m[a][b], (a, b) => m[b][a]]) {
    for (let a = 0; a < n; a++) {
      let run = 1;
      let line = get(a, 0) ? '1' : '0';
      for (let b = 1; b < n; b++) {
        const v = get(a, b);
        line += v ? '1' : '0';
        if (v === get(a, b - 1)) {
          run++;
          if (run === 5) p += 3;
          else if (run > 5) p++;
        } else run = 1;
      }
      for (let b = 0; b + 11 <= n; b++) {
        const s = line.slice(b, b + 11);
        if (s === '10111010000' || s === '00001011101') p += 40;
      }
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (m[y][x]) dark++;
      if (x + 1 < n && y + 1 < n && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
    }
  }
  return p + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}

/** Text → Matrix aus true (dunkel) und false. */
function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(String(text))];
  let v = 1;
  const cap = (k) => TOTAL[k] - EC[k] * BLOCKS[k];
  while (v <= 10 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > cap(v) * 8) v++;
  if (v > 10) throw new Error('Text ist zu lang für den QR-Code');

  const bits = [];
  const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4);
  put(bytes.length, v < 10 ? 8 : 16);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, cap(v) * 8 - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < cap(v) * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // In Blöcke teilen, Prüfwörter anhängen, verschränken
  const nb = BLOCKS[v];
  const short = nb - (TOTAL[v] % nb);
  const len = Math.floor(TOTAL[v] / nb) - EC[v];
  const div = divisor(EC[v]);
  const blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const part = data.slice(k, k + len + (i < short ? 0 : 1));
    k += part.length;
    blocks.push([part, remainder(part, div)]);
  }
  const words = [];
  for (let i = 0; i <= len; i++) blocks.forEach(([d]) => { if (i < d.length) words.push(d[i]); });
  for (let i = 0; i < EC[v]; i++) blocks.forEach(([, e]) => words.push(e[i]));

  const n = v * 4 + 17;
  const m = Array.from({ length: n }, () => new Array(n).fill(false));
  const fix = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, on) => { m[y][x] = on; fix[y][x] = true; };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4);
      }
    }
  }
  const al = ALIGN[v];
  al.forEach((ax, i) => al.forEach((ay, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const format = (mask) => {
    let r = mask; // Stufe M = 00
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((mask << 10) | r) ^ 0x5412;
    const bit = (i) => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  format(0);
  if (v >= 7) {
    let r = v;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const b = (v << 12) | r;
    for (let i = 0; i < 18; i++) {
      const on = ((b >>> i) & 1) === 1;
      const x = n - 11 + (i % 3);
      const y = Math.floor(i / 3);
      set(x, y, on);
      set(y, x, on);
    }
  }
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (!fix[y][x] && i < words.length * 8) {
          m[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
          i++;
        }
      }
    }
  }
  const flip = (k) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fix[y][x] && MASKS[k](x, y)) m[y][x] = !m[y][x]; };
  let best = 0;
  let low = Infinity;
  for (let k = 0; k < 8; k++) {
    flip(k);
    format(k);
    const p = penalty(m);
    if (p < low) { low = p; best = k; }
    flip(k);
  }
  flip(best);
  format(best);
  return m;
}

/** QR-Code als SVG mit weißem Rand, damit er auch auf dunklem Grund lesbar bleibt. */
function qrSvg(text, quiet = 2) {
  const m = qrMatrix(text);
  const n = m.length + quiet * 2;
  let d = '';
  m.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (row[x + w]) w++;
      d += `M${x + quiet} ${y + quiet}h${w}v1h-${w}z`;
      x += w;
    }
  });
  return `<svg class="qr" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR-Code"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${d}"/></svg>`;
}

return { qrMatrix, qrSvg };
})();
const mod_logic = (() => {
// Reine Logik ohne DOM: Konfiguration prüfen, Gäste-Modus lesen und schreiben, Texte bauen, Haus projizieren.

const esc = (s) => String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const list = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]);
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const num = (v, d) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? d : Number(v));
const bad = (t) => { throw new Error(`ha-guest-card: ${t}`); };

/** YAML macht aus 18:00 ohne Anführungszeichen die Zahl 1080. Beides verstehen. */
function clock(v) {
  if (typeof v === 'number') return `${pad(Math.floor(v / 60) % 24)}:${pad(v % 60)}`;
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v === undefined || v === null ? '' : v));
  return m ? `${pad(Number(m[1]))}:${m[2]}` : '';
}

// ---------- Konfiguration ----------

const ENTITIES = {
  active: 'input_boolean.gaeste_modus',
  data: 'input_text.gaeste_daten',
  until: 'input_datetime.gaeste_ende',
  ticks: 'input_text.gaeste_haken',
};
const SCRIPTS = { callback: 'script.gaeste_rueckruf', alarm: 'script.gaeste_notfall', info: 'script.gaeste_info' };
const RIGHTS = [['l', 'Rollos und Licht', true], ['r', 'Um Rückruf bitten', true], ['s', 'An der Haustür sprechen', true], ['t', 'Haustür öffnen', false]];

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

function normalize(raw) {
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
const val = (states, id) => (id && states[id] ? states[id].state : null);
const alive = (states, id) => !DEAD.includes(val(states, id));

/** Laufender Gäste-Modus aus den Helfern, sonst null. */
function readMode(states, ent) {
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
const modeData = (m) => JSON.stringify({ n: m.names, m: m.kids ? 'k' : 'b', r: m.rights });

/** Auswahl „Bis wann?“: „20:00“ heute, „morgen 10:00“, „offen“. Vergangene Zeiten fallen weg. */
function untilOptions(opts, now) {
  return opts.map((o) => {
    if (/^offen$/i.test(o)) return { label: 'bis ich ausschalte', at: null };
    const t = new Date(now);
    const [h, m] = (clock(o.replace(/^morgen\s*/i, '')) || '00:00').split(':').map(Number);
    if (/^morgen/i.test(o)) t.setDate(t.getDate() + 1);
    t.setHours(h, m, 0, 0);
    return { label: o, at: t };
  }).filter((o) => !o.at || o.at > now);
}
const untilValue = (at) => (at ? `${ymd(at)} ${hhmm(at)}:00` : '2099-12-31 00:00:00');

const LIGHTS = ['light', 'switch', 'input_boolean'];
const isCover = (id) => String(id).startsWith('cover.');

/** Zustand einer Nadel: Rollo (auch mehrere zusammen) oder Licht. */
function pinState(states, ids) {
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
function sceneCalls(cfg, states, which) {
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

function autoText(cfg, states) {
  const r = cfg.guest_room || {};
  const on = val(states, r.automatic) !== 'off';
  const at = r.close_time && String(r.close_time).includes('.') ? clock(val(states, r.close_time)) : clock(r.close_time);
  return { on, long: on ? `an, das Rollo fährt ${at ? `um ${at} zu` : 'von selbst'}` : 'aus, das Rollo fährt nicht von selbst und das Fenster kann nachts auf Kipp bleiben', short: on ? `an, Rollo fährt ${at ? `um ${at} zu` : 'von selbst'}` : 'aus, Fenster kann auf Kipp bleiben' };
}

// ---------- Texte ----------

const join = (a) => (a.length < 2 ? a[0] || '' : `${a.slice(0, -1).join(', ')} und ${a[a.length - 1]}`);
const known = (cfg, m) => m.names.filter((n) => !(cfg.guests.find((g) => g.name === n) || {}).anonymous);

function greeting(cfg, m, now) {
  const n = known(cfg, m);
  const title = !n.length ? 'Willkommen bei uns' : n.length > 1 ? `Hallo ${join(n)}, schön, dass ihr da seid` : `Hallo ${n[0]}, schön, dass du da bist`;
  const back = m.kids && m.until && cfg.parents.length;
  const day = back && ymd(m.until) !== ymd(now) ? 'morgen ' : '';
  const sub = back ? `${join(cfg.parents.map((p) => p.name))} ${cfg.parents.length > 1 ? 'sind' : 'ist'} ${day}gegen ${hhmm(m.until)} zurück` : m.kids ? 'Alles Wichtige für heute' : `${m.names.length === 1 ? 'Fühl dich' : 'Fühlt euch'} wie zu Hause`;
  return { title, sub };
}

/** Texte für die Mitteilungen auf die Handys. */
function messages(cfg, m) {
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

const dial = (n) => `tel:${String(n).trim().replace(/(?!^\+)\D/g, '')}`;
const wifiCode = (w) => {
  const q = (s) => String(s).replace(/([\\;,":])/g, '\\$1');
  return w.password ? `WIFI:T:WPA;S:${q(w.ssid)};P:${q(w.password)};;` : `WIFI:T:nopass;S:${q(w.ssid)};;`;
};

/** Antwort eines Elternteils: input_text mit „gesendet“ oder dem Antworttext, eine halbe Stunde sichtbar. */
function answer(states, id, now) {
  const s = states[id];
  if (!s || DEAD.includes(s.state)) return null;
  const at = new Date(s.last_changed);
  if (now - at > 30 * 60000) return null;
  return s.state === 'gesendet' ? { sent: true } : { text: s.state, at: hhmm(at) };
}

// ---------- Kinder: Tagesplan und Abend ----------

/** Vor 5 Uhr zählt noch der Vortag, damit Häkchen einen langen Abend überstehen. */
const dayKey = (now) => ymd(new Date(now.getTime() - 5 * 3600000));

function readTicks(text, now) {
  const [day, rest] = String(text || '').split('|');
  return new Set(day === dayKey(now) && rest ? rest.split(',') : []);
}
const writeTicks = (set, now) => `${dayKey(now)}|${[...set].join(',')}`.slice(0, 255);

const isEvening = (cfg, m, now) => Boolean(m.kids && cfg.kids.evening.length && (hhmm(now) >= cfg.kids.evening_from || now.getHours() < 5));

const DAYS = ['so', 'mo', 'di', 'mi', 'do', 'fr', 'sa'];

/** Kalendereintrag der HA-API: Titel, Beginn, Ende, ganztägig. */
function parseEvent(raw) {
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
const planCalendars = (cfg) => [...new Set(cfg.kids.plan.flatMap((p) => [p.calendar, p.closed]).filter(Boolean))];

const CLOSED = /geschlossen|schlie(ß|ss)|ferien|feiertag|keine kita/i;

/**
 * Tagesplan für heute. `calendar`: Der Punkt gilt nur an Tagen mit Terminen in diesem Kalender (Stundenplan),
 * `time: end` nimmt das Ende des letzten, `time: start` den Beginn des ersten. An anderen Tagen steht dort `free` oder nichts.
 * `closed`: Dasselbe bei einem ganztägigen Termin wie „Schließtag“ oder „Ferien“.
 * cals: je Kalender eine Liste, 'error' oder nichts (lädt noch). Ohne Antwort wird nie eine Uhrzeit behauptet.
 */
function planToday(cfg, now, cals = {}) {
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
function eveningNow(cfg, ticks) {
  const all = cfg.kids.evening;
  const i = all.findIndex((s, k) => !ticks.has(`E${k}`));
  if (i < 0) return { done: true, total: all.length };
  return { i, stage: all[i], next: all[i + 1] || null, total: all.length };
}

// ---------- Haus ----------

function projection(cfg) {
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
function floorFrame(cfg, fi, w, h) {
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
const WALL = 1.1;

const seasonOf = (now) => ['winter', 'spring', 'summer', 'autumn'][Math.floor(((now.getMonth() + 1) % 12) / 3)];
/** Draußen dunkel? Sonne unter dem Horizont, ohne Sonnenwerte grob nach der Uhr. */
function isDark(now, sun) {
  const el = sun && sun.attributes ? Number(sun.attributes.elevation) : NaN;
  if (Number.isFinite(el)) return el < 0;
  if (sun && ['above_horizon', 'below_horizon'].includes(sun.state)) return sun.state === 'below_horizon';
  return now.getHours() < 7 || now.getHours() >= 19;
}
/** Passendes Hausbild, gleiche Schreibweise wie in ha-eg-card: day, evening, night und seasons. */
function pictureUrl(pic, now, sun) {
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
function labelSide([x, y], text, others, width) {
  const w = 44 + String(text).length * 10;
  const hits = (a, b) => (a < 4 || b > width - 4 ? 99 : 0) + others.filter(([ox, oy, r]) => Math.abs(oy - y) < 32 && ox + r > a && ox - r < b).length;
  const right = hits(x - 18, x - 18 + w);
  const left = hits(x + 18 - w, x + 18);
  return left < right || (left === right && x > width / 2) ? 'r' : 'l';
}

return { esc, list, pad, hhmm, ymd, clock, ENTITIES, SCRIPTS, RIGHTS, normalize, val, alive, readMode, modeData, untilOptions, untilValue, isCover, pinState, sceneCalls, autoText, join, greeting, messages, dial, wifiCode, answer, dayKey, readTicks, writeTicks, isEvening, parseEvent, planCalendars, planToday, eveningNow, projection, floorFrame, WALL, seasonOf, isDark, pictureUrl, labelSide };
})();
const mod_guard = (() => {
// Solange der Gäste-Modus an ist, zeigt das Wandpanel nur die Gäste-Karte: im Vollbild über Menüband, Seitenleiste
// und allen Ansichten. Läuft, sobald die Karte geladen ist, also auch auf anderen Ansichten und nach dem Neuladen.

const KEY = 'ha-guest-card.view'; // { path, entity, lock }, bewusst ohne PIN, Nummern und WLAN
const RING_NAV = 'ha-cam-card.ringnav'; // ha-cam-card merkt sich hier die Klingel
const LAYER = 2147481000; // unter der Wortuhr (…2000), dem Eilband (…3000) und der Nacht-Ebene (…3647)
const PATIENCE = 30000; // so lange darf die Gäste-Ansicht zum Laden brauchen
const BAD = ['unavailable', 'unknown', '', undefined, null];

/** Gesperrt wird nur das Panel: ein Linux-Rechner wie der Raspberry Pi, kein Handy und kein Laptop. */
function isPanel(lock, nav) {
  if (lock === 'never' || lock === false) return false;
  return lock === 'always' || (/linux/i.test((nav && nav.platform) || '') && !/android/i.test((nav && nav.userAgent) || ''));
}

function startGuard(win) {
  if (win.__haGuestGuard) return win.__haGuestGuard;
  const doc = win.document;
  const load = (key) => { try { return JSON.parse(win.localStorage.getItem(key)); } catch (e) { return null; } };
  const root = () => doc.querySelector('home-assistant');

  let view = load(KEY);
  let raw = null; // Einstellungen der Karte, nur im Speicher
  let host = null;
  let card = null;
  let on = false; // letzter sicherer Stand des Gäste-Modus
  let since = 0; // seit wann auf die Gäste-Ansicht gewartet wird
  let bell;
  let hidden = []; // [Element, display] der verdeckten Dialoge

  const go = (path) => {
    if (!path || win.location.pathname === path) return;
    win.history.pushState(null, '', path);
    win.dispatchEvent(new win.CustomEvent('location-changed', { detail: { replace: false } }));
  };

  /** Dialoge liegen im Browser über allem. Darum werden sie so lange ausgeblendet. */
  const cover = (yes) => {
    const ha = root();
    for (const el of ha && ha.shadowRoot ? ha.shadowRoot.children : []) {
      if (el.localName === 'home-assistant-main') el.toggleAttribute('inert', yes);
      else if (yes && el.localName !== 'style' && el.style && el.style.display !== 'none') {
        hidden.push([el, el.style.display]);
        el.style.display = 'none';
      }
    }
    if (!yes) { hidden.forEach(([el, d]) => { el.style.display = d; }); hidden = []; }
  };

  const drop = () => {
    if (!host) return;
    host.remove();
    host = null;
    card = null;
    cover(false);
  };

  const show = (hass) => {
    if (!host) {
      host = doc.createElement('div');
      host.id = 'ha-guest-guard';
      const dark = hass.themes && hass.themes.darkMode;
      host.style.cssText = `position:fixed;inset:0;box-sizing:border-box;border:0 solid transparent;z-index:${LAYER};background:${dark ? '#0F1418' : '#F2F4F6'}`;
      doc.body.appendChild(host);
    }
    if (raw && !card) {
      card = doc.createElement('ha-guest-card');
      card.fullscreen = true;
      card.setConfig(raw);
      card.hass = hass;
      host.appendChild(card);
    }
    if (card && card.seen !== hass) { card.seen = hass; card.hass = hass; }
    // Ein Eilband bleibt lesbar, die Karte rückt darunter
    const news = doc.getElementById('ha-news-eilband');
    const band = news && news.shadowRoot && news.shadowRoot.querySelector('.band');
    host.style.borderTopWidth = band ? `${Math.round(band.getBoundingClientRect().bottom)}px` : '0';
    cover(true);
  };

  /** Klingelt es, springt ha-cam-card zur Kamera-Ansicht. Gäste bleiben in ihrer Karte und sehen die Tür dort. */
  const rang = (hass) => {
    const nav = load(RING_NAV);
    const id = (raw && raw.door && raw.door.bell) || (nav && nav.entity);
    const next = id && hass.states[id] ? hass.states[id].state : undefined;
    const yes = !BAD.includes(bell) && !BAD.includes(next) && bell !== next;
    bell = next;
    return yes;
  };

  const tick = () => {
    const ha = root();
    const hass = ha && ha.hass;
    if (!hass || !hass.states || !view || !isPanel(view.lock, win.navigator)) { drop(); return; }
    const state = hass.states[view.entity] && hass.states[view.entity].state;
    const was = on;
    if (state === 'on' || state === 'off') on = state === 'on'; // beim Neustart von HA gilt der letzte Stand weiter
    const ring = rang(hass);
    if (!on) {
      drop();
      since = 0;
      if (was && raw) go(raw.home_path);
      return;
    }
    // Ist die Wortuhr gesperrt, hat sie das Sagen
    if (win.__haLockclock && win.__haLockclock.locked) { drop(); return; }
    if (!raw) {
      since = since || Date.now();
      // Gibt es die Ansicht nicht mehr, bleibt das Panel bedienbar, statt leer zu sein
      if (Date.now() - since > PATIENCE) { drop(); return; }
    }
    show(hass);
    go(view.path);
    if (ring && card) card.ring();
  };

  const api = {
    /** Von der Karte in ihrer Ansicht: wo sie liegt und was sie zeigt. */
    remember(config, entity, path) {
      if (raw === config) return;
      // HA reicht beim Wechsel der Ansicht gern eine Kopie herein. Nur echte Änderungen bauen neu auf, sonst ginge z. B. ein laufender Notfall-Zähler zu.
      const same = raw && view && view.path === path && JSON.stringify(raw) === JSON.stringify(config);
      raw = config;
      if (same) return;
      view = { path, entity, lock: config.lock };
      try { win.localStorage.setItem(KEY, JSON.stringify(view)); } catch (e) { /* gilt dann bis zum Neuladen */ }
      drop(); // mit neuen Einstellungen neu aufbauen
      win.setTimeout(tick, 0);
    },
    /** Der Gast geht: Danach ist nicht das ganze Haus offen, sondern die Wortuhr zu, falls es sie gibt. */
    left() { if (host && win.__haLockclock) win.__haLockclock.lock(); },
    get active() { return Boolean(host); },
    tick,
  };
  win.__haGuestGuard = api;
  for (const type of ['location-changed', 'popstate']) win.addEventListener(type, () => win.setTimeout(tick, 0));
  win.setInterval(tick, 250);
  tick();
  return api;
}

return { isPanel, startGuard };
})();
const { qrSvg } = mod_qr;
const { esc, list, hhmm, RIGHTS, WALL, normalize, val, alive, readMode, modeData, untilOptions, untilValue, pinState, sceneCalls, autoText, greeting, messages, dial, wifiCode, answer, readTicks, writeTicks, isEvening, planToday, planCalendars, labelSide, parseEvent, eveningNow, floorFrame, pictureUrl, isDark, } = mod_logic;
const { startGuard } = mod_guard;

/** Das Infrarotlicht einer DoorBird geht nach rund 3 Minuten von selbst aus, einen Aus-Befehl gibt es nicht. */
const NIGHT_MS = 175000;
/** Dienst, der eine Taste, einen Schalter oder ein Schloss auslöst. */
const pressOf = (id) => { const dom = id.split('.')[0]; return [dom, { button: 'press', input_button: 'press', lock: 'unlock' }[dom] || 'turn_on']; };
const VERSION = '0.3.0';
const DESIGN_W = 1280;
const DESIGN_H = 1024;
const HW = 764; // Hausfläche
const HH = 716;
const ALARM_S = 5; // so lange lässt sich „sofort Bescheid sagen“ noch abbrechen

// ---------- Symbole (Linien, wie im Entwurf) ----------

const I = {
  box: '<path d="M4 8.500 12 4.500l8 4v8l-8 4-8-4zM4 8.500l8 4 8-4M12 12.500v8"/>',
  qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500H14zM18 18h2v2h-2zM18.500 14h1.500M14 19.500h1"/>',
  heart: '<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z"/>',
  person: '<circle cx="12" cy="7" r="4" fill="currentColor"/><path d="M4.500 21a7.500 7.500 0 0 1 15 0z" fill="currentColor"/>',
  moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  okc: '<circle cx="12" cy="12" r="9"/><path d="m8 12.300 2.800 2.800L16 9.800"/>',
  blind: '<path d="M4 4h16M6 4v16M18 4v16M6 8h12M6 12h12M4 20h16"/>',
  bulb: '<path d="M9 18h6M10 21h4M8.500 15c-1.500-1.200-2.500-3-2.500-5a6 6 0 0 1 12 0c0 2-1 3.800-2.500 5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M5.600 18.400 7 17M17 7l1.400-1.400"/>',
  find: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  door: '<rect x="6" y="3" width="12" height="18" rx="1"/><path d="M15 12h.01M3 21h18"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  drop: '<path d="M12 3.500s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>',
  aid: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4.500h6V7M12 10.500v6M9 13.500h6"/>',
  cup: '<path d="M6 4h12l-1.500 16h-9zM6.700 11h10.600"/>',
  food: '<path d="M7 3v7a2.500 2.500 0 0 0 5 0V3M9.500 3v18M17 21v-7h-2.500V7c0-2.500 1-4 2.500-4z"/>',
  car: '<path d="M4 16v-4l2-5.500h12L20 12v4zM4 12h16M6 16v2.500M18 16v2.500M7.500 14h.01M16.500 14h.01"/>',
  wc: '<path d="M6 4h4v7H6zM6 11h13a6 6 0 0 1-6 6H9l-3-6zM9 17l-1 4h7l-1-4"/>',
  phone: '<path d="M6 3h4l1.500 5L9 9.500a12 12 0 0 0 5.500 5.500l1.500-2.500 5 1.500v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
};
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n] || I.box}</svg>`;

const qrCache = {};
const qr = (text) => {
  if (!(text in qrCache)) { try { qrCache[text] = qrSvg(text); } catch (e) { qrCache[text] = ''; } }
  return qrCache[text];
};

// ---------- Aussehen: dieselben Farben, Schrift und Abstände wie die anderen Wall-Panel-Karten ----------

const STYLE = `
:host{display:block;position:relative;overflow:hidden;box-sizing:border-box;font-family:Inter,Roboto,system-ui,sans-serif;background:var(--bg);
  --bg:#F2F4F6;--card:#FFF;--inner:#EEF1F4;--line:#D9DFE5;--text:#16202A;--muted:#55626E;--border:#B5C0CA;--accent:#F2B544;--acc-t:#8A5A00;--good:#1E9E7A;--good-t:#13755A;--bad:#D64545;--bad-t:#B52E2E;--on:#FFF}
:host([data-theme="dark"]){--bg:#0F1418;--card:#182028;--inner:#1F2933;--line:#26313B;--text:#E8EEF2;--muted:#9AA8B4;--border:#33414D;--acc-t:#F2B544;--good:#5FD4B1;--good-t:#5FD4B1;--bad:#FF6B6B;--bad-t:#FF8A8A;--on:#0F1418}
*{box-sizing:border-box;margin:0}
[hidden]{display:none!important}
button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;border:0;background:none;padding:0;text-align:left}
button:disabled{cursor:default}
.stage{position:absolute;left:0;top:0;width:${DESIGN_W}px;height:${DESIGN_H}px;transform-origin:0 0;background:var(--bg);color:var(--text);font-size:15px;line-height:1.35;overflow:hidden;font-variant-numeric:tabular-nums;user-select:none;-webkit-user-select:none}
.p{position:absolute;inset:0;padding:16px;display:grid;gap:12px}
.p.home,.p.wo{grid-template-columns:${HW}px 472px;grid-template-rows:112px ${HH}px 140px}
.p.nf{grid-template-columns:1fr 1fr 1fr;grid-template-rows:112px 208px 532px 104px}
.p>div{display:contents}
.c{background:var(--card);border-radius:12px;padding:18px 20px;display:flex;flex-direction:column;overflow:hidden;min-width:0;min-height:0}
svg.i{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none;display:block}
h3{font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted);margin-bottom:10px;display:flex;align-items:center;min-height:18px;flex:none}
h3 span{margin-left:auto;letter-spacing:0;text-transform:none;font-weight:600;font-size:13px}
.head{grid-column:1/-1;flex-direction:row;align-items:center;gap:20px;padding:16px 20px}
.ico{width:64px;height:64px;border-radius:12px;display:grid;place-items:center;flex:none;background:color-mix(in srgb,var(--accent) 20%,var(--card));color:var(--acc-t)}
.ico svg.i{width:34px;height:34px}
.t{flex:1;min-width:0}
.t b{font-size:30px;display:block;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.t span{font-size:16px;color:var(--muted);display:block;margin-top:5px}
.box{background:var(--inner);border-radius:10px;height:80px;padding:14px 18px;flex:none}
.box small{font-size:12px;font-weight:700;letter-spacing:1px;color:var(--muted);text-transform:uppercase;display:block}
.box b{font-size:30px;line-height:1.15}
.key{width:52px;height:80px;border-radius:10px;background:var(--inner);color:var(--muted);display:grid;place-items:center;flex:none;margin-left:-8px}

/* Haus */
.haus{position:relative;padding:0;background:color-mix(in srgb,var(--good) 9%,var(--inner))}
.haus>img{position:absolute;left:0;pointer-events:none}
.haus>svg{position:absolute;inset:0;pointer-events:none}
.fl{fill:color-mix(in srgb,var(--accent) 10%,var(--card));stroke:var(--border);stroke-width:1.5}
.w1{fill:color-mix(in srgb,var(--text) 14%,var(--card))}
.w2{fill:color-mix(in srgb,var(--text) 24%,var(--card))}
.rn{fill:var(--muted);font-size:14px;font-weight:600;text-anchor:middle}
.dim{position:absolute;inset:0;background:#0F141866;pointer-events:none}
.pin{position:absolute;transform:translate(-50%,-50%);height:52px;border-radius:99px;background:#fff;color:#16202A;display:flex;align-items:center;gap:9px;padding:0 16px 0 6px;font-weight:700;font-size:16px;line-height:1.1;box-shadow:0 2px 8px #0005;white-space:nowrap;z-index:2}
.pin small{display:block;font-size:13px;font-weight:500;color:#55626E;margin-top:2px}
.pin u{width:40px;height:40px;border-radius:50%;background:#EEF1F4;display:grid;place-items:center;text-decoration:none;flex:none}
.pin.y u{background:#F2B544}
.pin.off{opacity:.75}
.pin.me{background:#16202A;color:#fff;height:40px;padding:0 16px;pointer-events:none}
:host([data-theme="dark"]) .pin.me{background:#E8EEF2;color:#16202A}
/* Der eigene Standort ist das einzige grüne Schild, Gelb bleibt der gesuchte Platz */
.pin.me.hier,:host([data-theme="dark"]) .pin.me.hier{background:#13755A;color:#fff;height:44px;padding:0 18px 0 12px;gap:7px;border:3px solid #fff;box-shadow:0 0 0 5px #13755A66,0 3px 10px #0007}
:host([data-theme="dark"]) .pin.me.hier{background:#5FD4B1;color:#0F1418;border-color:#0F1418;box-shadow:0 0 0 4px #5FD4B1,0 3px 12px #000A}
.pin.me svg{width:20px;height:20px;flex:none}
.pin.big{background:#F2B544;font-size:17px;height:36px;padding:0 14px 0 4px;gap:8px;z-index:3}
.pin.big.l{transform:translate(-18px,-50%)}
.pin.big.r{transform:translate(calc(-100% + 18px),-50%);flex-direction:row-reverse;padding:0 4px 0 14px}
.pin.big u{background:#fff;width:28px;height:28px;font-size:14px}
.tip{position:absolute;left:16px;bottom:16px;background:#fffffff0;color:#16202A;border-radius:10px;padding:10px 16px;font-weight:600;font-size:15px;z-index:2}
.rz{display:flex;align-items:center;gap:16px;line-height:1.3;width:100%}
.rz b{display:block;font-size:17px}
.rz em{font-style:normal;font-size:15px;color:var(--muted)}
.tg{margin-left:auto;flex:none;width:52px;height:30px;border-radius:99px;background:#8896A2;position:relative}
.tg:after{content:"";position:absolute;left:3px;top:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:left .15s}
.on>.tg{background:#1E9E7A}
.on>.tg:after{left:25px}
.rz.am{position:absolute;right:16px;bottom:16px;width:auto;z-index:2;background:#fffffff5;color:#16202A;border-radius:12px;padding:12px 16px}
.rz.am em{color:#55626E}
.nd{position:absolute;transform:translate(-50%,-50%);width:28px;height:28px;border-radius:50%;background:#fff;color:#16202A;font-weight:700;font-size:14px;display:grid;place-items:center;box-shadow:0 1px 5px #0006;z-index:2}
.nd:after{content:"";position:absolute;inset:-8px;border-radius:50%}
.nd~.pin.me{height:30px;padding:0 12px;font-size:14px}
.nd~.pin.me.hier,:host([data-theme="dark"]) .nd~.pin.me.hier{height:34px;padding:0 12px 0 8px;gap:5px;border-width:2px}
.nd~.pin.me svg{width:16px;height:16px}
.et{position:absolute;right:16px;top:16px;z-index:3;background:#fffffff5;border-radius:12px;padding:5px;display:grid;gap:4px;color:#16202A;font-weight:700;font-size:16px}
.et button{min-width:92px;padding:0 12px;height:46px;display:grid;place-items:center;border-radius:9px}
.et .on{background:#16202A;color:#fff}
.hin{position:absolute;left:16px;right:16px;bottom:16px;z-index:3;background:#fffffff5;color:#16202A;border-radius:12px;padding:12px 18px;display:flex;align-items:center;gap:16px}
.hin svg.i{width:32px;height:32px;color:#8A5A00}
.hin b{font-size:20px;display:block;line-height:1.25}
.hin em{font-style:normal;font-size:17px;color:#55626E}

/* Rechte Seite */
.tiles{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:136px;gap:12px;flex:none}
.tile{border-radius:12px;background:var(--inner);padding:14px 16px;display:flex;flex-direction:column;align-items:flex-start;line-height:1.25;min-width:0}
.tile svg.i{width:34px;height:34px;margin-bottom:auto}
.tile b{font-size:20px}
.tile em{font-style:normal;font-size:14px;color:var(--muted);margin-top:4px}
.tile.y{background:color-mix(in srgb,var(--accent) 24%,var(--card))}
.tile.y svg.i{color:var(--acc-t)}
.tile:disabled{opacity:.5}
h3.sp{margin-top:auto;padding-top:14px}
.rows{min-height:0;overflow:auto;flex:0 1 auto;scrollbar-width:none}
.li{display:flex;align-items:center;gap:16px;width:100%;height:56px;border-top:1px solid var(--line);font-size:18px;font-weight:700}
.li>svg.i{width:28px;height:28px;color:var(--muted)}
.li>em{font-style:normal;margin-left:auto;font-size:15px;font-weight:500;color:var(--muted);text-align:right}
.li .w{width:56px;flex:none}
.li>i{width:28px;height:28px;border-radius:7px;border:2px solid var(--border);display:grid;place-items:center;flex:none}
.li.d{color:var(--muted)}
.li.d>i{background:var(--good);border-color:var(--good);color:var(--on)}
.li.d>i svg.i{width:18px;height:18px;stroke-width:3}
.li.s{height:46px}
.btn{height:60px;border-radius:10px;border:1px solid var(--border);font-weight:700;font-size:18px;display:flex;align-items:center;justify-content:center;gap:10px;margin-top:12px;flex:none;width:100%;background:var(--card);color:var(--text)}
.btn.k{background:var(--text);color:var(--card);border-color:var(--text)}
.btn.ok{background:color-mix(in srgb,var(--good) 16%,var(--card));border-color:transparent}
.btn.ok svg.i{color:var(--good-t)}
.btn.y{background:var(--accent);border-color:var(--accent);color:#16202A;font-size:20px}
.btn.b{background:var(--bad);border-color:var(--bad);color:var(--on)}
.jz{font-size:30px;font-weight:700;line-height:1.2;margin-bottom:6px;flex:none}
.nxt{font-size:14px;color:var(--muted);margin-top:9px;text-align:center;flex:none}

/* Fußzeile */
.unten{grid-column:1/-1;display:flex;gap:12px;min-width:0}
.unten .c{padding:14px;flex-direction:row;align-items:center;gap:14px}
.unten small{font-size:14px;color:var(--muted);display:block}
.unten strong{display:block;line-height:1.2}
.an{flex:0 0 322px}
.an>div:last-child{flex:1;min-width:0}
.an strong{font-size:21px;white-space:nowrap}
.an strong.re{white-space:normal;font-size:19px;line-height:1.25}
.an .btn{height:44px;margin-top:9px;font-size:15px}
.unten .n112{flex:1;background:color-mix(in srgb,var(--bad) 13%,var(--card));color:var(--text)}
.n112>b{font-size:42px;color:var(--bad-t);line-height:1}
.n112 strong{font-size:16px;white-space:nowrap}
.n112 span{display:block;margin-top:5px;font-size:15px;font-weight:700;color:var(--bad-t)}
.wl{flex:0 0 238px}
.wl strong{font-size:18px}
.qt{background:#fff;border-radius:8px;flex:none;width:112px;height:112px;overflow:hidden}
.qt svg{display:block;width:100%;height:100%}

/* Katalog */
.p.wo h3{margin-bottom:4px}
.p.wo h3.ob{margin-top:12px}
.kat h3{flex:none}
.kat{display:flex;flex-direction:column;flex:1 1 auto;min-height:0;overflow:auto;margin:0 -10px;padding:0 10px;scrollbar-width:thin}
.kt{display:flex;align-items:center;gap:14px;width:100%;flex:0 1 43px;min-height:37px;border-top:1px solid var(--line);font-size:17px}
h3+.kt{border-color:transparent}
.kt u{text-decoration:none;width:28px;height:28px;border-radius:50%;background:var(--inner);display:grid;place-items:center;font-weight:700;font-size:14px;flex:none}
.kt b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.kt em{font-style:normal;margin-left:auto;font-size:15px;color:var(--muted);white-space:nowrap}
.kt.on{background:color-mix(in srgb,var(--accent) 24%,var(--card));border-color:transparent;border-radius:10px;margin:0 -10px;padding:0 10px;width:calc(100% + 20px)}
.kt.on+.kt{border-color:transparent}
.kt.on u{background:#F2B544;color:#16202A}
.kt.on em{color:var(--acc-t)}

/* Notfall */
.gr{border-radius:12px;padding:20px 24px;background:color-mix(in srgb,var(--bad) 13%,var(--card));display:flex;flex-direction:column;position:relative}
.gr.v{background:var(--bad);color:var(--on)}
.gr b{font-size:76px;line-height:1;letter-spacing:-1px;color:var(--bad-t)}
.gr.v b,.gr.v em{color:inherit}
.gr b.m{font-size:38px;line-height:76px;letter-spacing:0}
.gr b.l{font-size:30px}
.gr strong{font-size:22px;margin-top:auto}
.gr em{font-style:normal;font-size:16px;color:var(--muted);margin-top:2px}
.gr .qt{position:absolute;right:20px;top:18px;width:124px;height:124px}
.ls{grid-column:1/3}
.nrs{flex:1;min-height:0;display:flex;flex-direction:column;overflow:auto;margin:0 -10px;padding:0 10px}
.nr{display:flex;align-items:center;gap:18px;flex:1 0 54px;max-height:76px;border-top:1px solid var(--line)}
.nr:first-child{border-color:transparent}
.nr>svg.i{width:32px;height:32px;color:var(--muted)}
.nr>svg.i:last-child{width:26px;height:26px}
.nr div{line-height:1.3;min-width:0}
.nr div b{font-size:20px;display:block}
.nr div em{font-style:normal;font-size:15px;color:var(--muted);display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.nr>strong{margin-left:auto;font-size:25px;white-space:nowrap}
.nr.on{background:color-mix(in srgb,var(--accent) 24%,var(--card));border-color:transparent;border-radius:10px;margin:0 -10px;padding:0 10px}
.nr.on+.nr{border-color:transparent}
.nr.on svg.i,.nr.on div em{color:var(--acc-t)}
.re2{display:grid;grid-template-rows:232px 288px;gap:12px;min-width:0}
.scan>div{display:flex;gap:16px;align-items:center;flex:1}
.scan .qt{width:164px;height:164px}
.scan b{font-size:20px;display:block;line-height:1.25}
.scan strong{font-size:21px;white-space:nowrap}
.scan em{font-style:normal;display:block;font-size:15px;color:var(--muted);margin-top:8px}
.sag ol{list-style:none;padding:0;display:flex;flex-direction:column;gap:8px;font-size:17px;line-height:1.3}
.sag li b{display:block;font-size:14px;font-weight:600;color:var(--muted)}
.sag li strong{font-size:22px}
.sag .leg{margin-top:auto;border-radius:10px;background:var(--inner);padding:10px 14px;font-weight:600;font-size:15px}
.fu{grid-column:1/-1;display:grid;grid-template-columns:1fr 2fr;gap:12px}
.fu .btn{height:100%;margin:0;font-size:22px}

/* Einschalten */
.p.start{place-items:center;display:grid}
.dlg{width:840px;background:var(--card);border-radius:16px;padding:24px 32px}
.dlg h2{font-size:30px;line-height:1.2}
.dlg>p{color:var(--muted);font-size:16px;margin:4px 0 22px}
.dlg h3{margin:18px 0 8px}
.pills{display:flex;gap:10px;flex-wrap:wrap}
.pills button{height:52px;padding:0 24px;border-radius:99px;border:1px solid var(--border);font-weight:700;font-size:17px;display:flex;align-items:center}
.pills .on{background:var(--text);color:var(--card);border-color:var(--text)}
.who{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.who button{border-radius:12px;background:var(--inner);padding:16px 18px;height:122px;display:flex;flex-direction:column;align-items:flex-start;border:2px solid transparent;line-height:1.3}
.who .on{background:color-mix(in srgb,var(--accent) 20%,var(--card));border-color:var(--accent)}
.who svg.i{width:32px;height:32px;margin-bottom:auto}
.who b{font-size:20px}
.who em{font-style:normal;font-size:14px;color:var(--muted)}
.sw{display:grid;grid-template-columns:1fr 1fr;column-gap:32px}
.sw button{display:flex;align-items:center;height:52px;border-top:1px solid var(--line);font-weight:600;font-size:17px}
.sw button:nth-child(-n+2){border:0}
.end{display:flex;gap:12px;margin-top:20px}
.end .btn{margin:0;flex:1 1 0;width:auto}
.end .btn:first-child:not(:last-child){flex:0 0 200px}
.warnl{margin-top:16px;border-radius:10px;background:color-mix(in srgb,var(--bad) 13%,var(--card));padding:10px 14px;font-weight:600;font-size:14px}

/* Fenster: Kamera, PIN */
.over{position:absolute;inset:0;background:#0F1418B3;z-index:10;display:grid;place-items:center}
.pop{background:var(--card);border-radius:16px;padding:24px 28px;display:flex;flex-direction:column}
.pop h2{font-size:26px;line-height:1.2;display:flex;align-items:center;gap:12px}
.pop p{color:var(--muted);font-size:16px;margin-top:4px}
.x{margin-left:auto;width:52px;height:52px;border-radius:10px;background:var(--inner);display:grid;place-items:center}
.cam{width:1100px}
.cam .bild{height:640px;border-radius:12px;background:#000;margin-top:16px;overflow:hidden;position:relative;display:grid;place-items:center;color:#fff;font-weight:600}
.cam .bild>*{width:100%;height:100%}
.cam .bild>p{height:auto;text-align:center;color:#fff}
.cam .bild img{object-fit:contain}
.cam .end .btn,.cam .end .btn:first-child:not(:last-child){flex:1 1 auto}
.hold{position:relative;overflow:hidden}
.hold:before{content:"";position:absolute;inset:0;background:color-mix(in srgb,var(--good) 45%,transparent);transform:scaleX(0);transform-origin:0 0}
.hold.go:before{transform:none;transition:transform 1s linear}
.hold>*{position:relative}
.pinp{width:380px}
.dots{display:flex;gap:14px;justify-content:center;margin:22px 0 20px}
.dots i{width:18px;height:18px;border-radius:50%;border:2px solid var(--border)}
.dots i.f{background:var(--text);border-color:var(--text)}
.pad{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px}
.pad button{height:68px;border-radius:12px;background:var(--inner);font-size:24px;font-weight:700;display:grid;place-items:center}
.am[disabled] .tg{opacity:.45}
.toast{position:absolute;pointer-events:none;left:50%;bottom:28px;transform:translateX(-50%);background:var(--text);color:var(--card);padding:14px 22px;border-radius:10px;font-size:17px;font-weight:600;z-index:12;max-width:1000px}
.toast.bad{background:var(--bad);color:var(--on)}
`;

const WEBRTC_STYLE = 'ha-card{border-radius:0;box-shadow:none;background:transparent;height:100%;overflow:hidden} .player,video-rtc{height:100%} video{width:100%;height:100%;object-fit:contain} .header{display:none}';
const MONTHLESS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];

class HaGuestCard extends HTMLElement {
  setConfig(config) {
    this._cfg = normalize(config);
    this._raw = config;
    this._cals = {};
    this._calKey = null;
    this._parts = {};
    this._page = 'home';
    this._draft = null;
    if (this._root) this.style.height = this._height();
    this._queue();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._live) this._live.hass = hass;
    if (this.isConnected && this._cfg && !this._root) this._build();
    this._queue();
  }

  getCardSize() { return 12; }

  static getStubConfig() { return { guests: [{ name: 'Oma' }, { name: 'Gast', anonymous: true }] }; }

  connectedCallback() {
    if (this._hass && this._cfg && !this._root) this._build();
    if (typeof ResizeObserver !== 'undefined' && this._root && !this._ro) this._observe();
    this._timer = setInterval(() => this._queue(), 10000);
    this._queue();
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    // Ein laufender Notfall-Zähler läuft weiter: Wechselt das Panel die Ansicht (z. B. Klingel), geht die Mitteilung trotzdem raus.
    clearTimeout(this._idleT);
    if (this._ro) this._ro.disconnect();
    this._ro = null;
    if (this._root) this._closeOver();
    this._page = 'home';
  }

  _height() { return this.fullscreen ? '100%' : String(this._cfg.height || 'calc(100vh - var(--header-height, 56px))'); }

  _observe() {
    this._ro = new ResizeObserver(() => this._fit());
    this._ro.observe(this);
  }

  _build() {
    if (!this.shadowRoot) this.attachShadow({ mode: 'open' });
    this.style.height = this._height();
    this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="stage"><div id="page"></div><div class="over" id="over" hidden></div><div class="toast" id="toast" hidden></div></div>`;
    this._root = this.shadowRoot;
    this._stage = this._root.querySelector('.stage');
    this._over = this._root.getElementById('over');
    this._toastEl = this._root.getElementById('toast');
    this._parts = {};
    this._root.addEventListener('click', (ev) => this._onClick(ev));
    this._root.addEventListener('pointerdown', (ev) => this._onDown(ev));
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) this._root.addEventListener(t, () => this._holdEnd(), true);
    if (typeof ResizeObserver !== 'undefined') this._observe();
  }

  /** Die Entwurfsfläche 1280 × 1024 als Ganzes auf die verfügbare Größe skalieren und mittig setzen. */
  _fit() {
    const w = this.clientWidth;
    const h = this.clientHeight;
    if (!w || !h || !this._stage) return;
    const k = Math.min(w / DESIGN_W, h / DESIGN_H);
    this._stage.style.transform = `translate(${Math.max(0, (w - DESIGN_W * k) / 2)}px, ${Math.max(0, (h - DESIGN_H * k) / 2)}px) scale(${k})`;
  }

  /** Liegt die Karte in ihrer Ansicht (nicht im Editor), kennt die Sperre damit Ort und Einstellungen. */
  _remember() {
    if (this.fullscreen || !this.isConnected || this.preview || this.editMode || /[?&]edit=1/.test(window.location.search)) return;
    startGuard(window).remember(this._raw, this._cfg.entities.active, window.location.pathname);
  }

  _queue() {
    if (this._raf || !this._root) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = null;
      try { this._render(); } catch (e) { console.error('ha-guest-card:', e); }
    });
  }

  // ---------- Zustand ----------

  _time() { return this._now ? this._now() : new Date(); }

  /** Zustände, ergänzt um gerade erst gesetzte Werte, damit das Panel sofort reagiert. */
  _states() {
    const s = this._hass.states;
    if (!this._opt) return s;
    const now = Date.now();
    for (const [id, o] of Object.entries(this._opt)) if (now > o.end || val(s, id) === o.state) delete this._opt[id];
    const o = Object.entries(this._opt).map(([id, x]) => [id, { ...(s[id] || { attributes: {} }), state: x.state }]);
    return o.length ? { ...s, ...Object.fromEntries(o) } : s;
  }

  _guess(id, state) {
    this._opt = { ...(this._opt || {}), [id]: { state, end: Date.now() + 5000 } };
    setTimeout(() => this._queue(), 5100);
    this._queue();
  }

  _mode() { return readMode(this._states(), this._cfg.entities); }

  _missing() {
    const s = this._hass.states;
    return Object.values(this._cfg.entities).filter((id) => !s[id]);
  }

  _toast(text, bad = false) {
    const t = this._toastEl;
    t.textContent = text;
    t.className = `toast${bad ? ' bad' : ''}`;
    t.hidden = false;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => { t.hidden = true; }, bad ? 8000 : 4000);
  }

  async _call(domain, service, data, fail) {
    try {
      await this._hass.callService(domain, service, data);
      return true;
    } catch (e) {
      console.warn('ha-guest-card:', domain, service, e);
      this._toast(fail || 'Das hat gerade nicht geklappt', true);
      return false;
    }
  }

  /** Mitteilung über ein Skript. Fehlt es, ehrlich sagen, dass nichts ankommt. */
  _script(key, data) {
    const id = String(this._cfg.scripts[key]);
    const name = id.replace(/^script\./, '');
    const fail = 'Mitteilung ging nicht raus. Bitte mit dem Handy anrufen.';
    const known = this._hass.services && this._hass.services.script;
    if (known && !known[name]) { this._toast(fail, true); return Promise.resolve(false); }
    return this._call('script', name, data, fail);
  }

  // ---------- Zeichnen ----------

  _render() {
    if (!this._hass || !this._stage) return;
    this._remember();
    if (!this.fullscreen && startGuard(window).active) { // darüber liegt dieselbe Karte im Vollbild
      clearTimeout(this._restT);
      this._restT = setTimeout(() => this._queue(), 1000);
      return;
    }
    const c = this._cfg;
    const dark = c.theme === 'dark' || (c.theme !== 'light' && this._hass.themes && this._hass.themes.darkMode);
    this.setAttribute('data-theme', dark ? 'dark' : 'light');
    const m = this._mode();
    if (this._was && !m) this._ended();
    this._was = Boolean(m);
    const page = this._draft || !m ? 'start' : this._page;
    const parts = page === 'start' ? this._start(m) : page === 'nf' ? this._emergency() : page === 'wo' ? this._catalog(m) : this._home(m);
    // Nur geänderte Teile neu zeichnen, sonst flackert das Hausbild und ein Tipp geht verloren.
    const host = this._root.getElementById('page');
    if (this._shown !== page) {
      this._shown = page;
      this._parts = {};
      host.className = `p ${page === 'start' ? 'start' : page}`;
      host.innerHTML = Object.keys(parts).map((k) => `<div data-part="${k}"></div>`).join('');
    }
    for (const [k, html] of Object.entries(parts)) {
      if (this._parts[k] === html) continue;
      this._parts[k] = html;
      const el = host.querySelector(`[data-part="${k}"]`);
      const old = el.querySelector('.kat,.nrs,.rows');
      const top = old ? old.scrollTop : 0;
      el.innerHTML = html;
      const neu = el.querySelector('.kat,.nrs,.rows');
      if (neu && top) neu.scrollTop = top;
    }
    this._fit();
  }

  _ended() {
    this._page = 'home';
    this._draft = null;
    this._closeOver();
    if (this._cfg.home_path) this._go(this._cfg.home_path);
  }

  _go(path) {
    if (window.location.pathname === path) return;
    window.history.pushState(null, '', path);
    window.dispatchEvent(new CustomEvent('location-changed', { bubbles: true, composed: true, detail: { replace: false } }));
  }

  _head(icon, title, sub, lock) {
    const n = this._time();
    return `<header class="c head"><div class="ico">${ic(icon)}</div><div class="t"><b>${esc(title)}</b><span>${esc(sub)}</span></div>
      <div class="box"><small>${MONTHLESS[n.getDay()]}, ${n.getDate()}.${n.getMonth() + 1}.</small><b>${hhmm(n)}</b></div>${lock ? `<button class="key" data-act="lock" aria-label="Gäste-Modus ändern oder beenden">${ic('lock')}</button>` : ''}</header>`;
  }

  _home(m) {
    const c = this._cfg;
    const s = this._states();
    const now = this._time();
    const g = greeting(c, m, now);
    const eve = isEvening(c, m, now);
    return { head: this._head('heart', g.title, g.sub, true), haus: this._house(m, s), rechts: `<section class="c"><h3>Was brauchst du?</h3>${this._tiles(m, s, eve)}${eve ? this._evening(s, now) : m.kids && c.kids.plan.length ? this._plan(s, now) : this._good(m)}</section>`, unten: this._foot(m, s, now) };
  }

  _pic(fi) {
    const fl = this._cfg.floors[fi];
    const f = floorFrame(this._cfg, fi, HW, HH);
    if (!fl.picture) return { f, html: `<svg width="${HW}" height="${HH}">${this._drawn(fl, f)}</svg>` };
    const url = pictureUrl(fl.picture, this._time(), this._hass.states['sun.sun']);
    return { f, html: `<img src="${esc(url)}" alt="" style="width:${f.img.width}px;height:${f.img.height.toFixed(1)}px;top:${f.img.top.toFixed(1)}px">` };
  }

  /** Ohne eigenes Bild: das Haus aus den Räumen zeichnen, hintere und linke Wände angedeutet. */
  _drawn(fl, f) {
    const pt = (x, y, z = 0) => f.at(x, y, z).map((v) => v.toFixed(1)).join(',');
    return [...fl.rooms].sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]).map(({ name, box: [a, b, c, d] }) => {
      const [tx, ty] = f.at((a + c) / 2, d - 0.35);
      return `<polygon class="fl" points="${pt(a, b)} ${pt(c, b)} ${pt(c, d)} ${pt(a, d)}"/><polygon class="w1" points="${pt(a, b)} ${pt(c, b)} ${pt(c, b, WALL)} ${pt(a, b, WALL)}"/><polygon class="w2" points="${pt(a, b)} ${pt(a, d)} ${pt(a, d, WALL)} ${pt(a, b, WALL)}"/><text class="rn" x="${tx.toFixed(1)}" y="${ty.toFixed(1)}">${esc(name)}</text>`;
    }).join('');
  }

  _here(fl, f) {
    if (!fl.here) return '';
    const [x, y] = f.at(fl.here[0], fl.here[1], fl.picture ? 1 : 0);
    return `<div class="pin me${fl.here_name ? '' : ' hier'}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px">${fl.here_name ? esc(fl.here_name) : `${ic('person')}Du bist hier`}</div>`;
  }

  _house(m, s) {
    const c = this._cfg;
    if (!c.floors.length) return '<section class="c haus"></section>';
    const { f, html } = this._pic(0);
    const may = m.rights.includes('l');
    const pins = c.pins.map((p, i) => {
      if ((p.floor || 0) !== 0) return '';
      const z = pinState(s, p.entities);
      const [x, y] = f.at(p.pos[0], p.pos[1], p.z);
      return `<button class="pin ${z.kind === 'light' && z.on ? 'y' : ''} ${z.dead ? 'off' : ''}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px" data-act="pin" data-i="${i}" ${z.dead || !may ? 'disabled' : ''}><u>${ic(z.kind === 'light' ? 'bulb' : 'blind')}</u><div>${esc(p.name || p.entities[0])}<small>${esc(z.text)}</small></div></button>`;
    }).join('');
    const r = c.guest_room || {};
    const a = autoText(c, s);
    const auto = r.automatic ? `<button class="rz am ${a.on ? 'on' : ''}" data-act="auto" ${alive(s, r.automatic) && may ? '' : 'disabled'}><div><b>Rollo-Automatik ${esc(r.name || 'Gästezimmer')}</b><em>${esc(alive(s, r.automatic) ? a.short : 'nicht erreichbar')}</em></div><i class="tg"></i></button>` : '';
    return `<section class="c haus">${html}${pins}${this._here(c.floors[0], f)}${may && c.pins.length ? '<div class="tip">Antippen schaltet auf oder zu</div>' : ''}${auto}</section>`;
  }

  _tiles(m, s, eve) {
    const c = this._cfg;
    const may = m.rights.includes('l');
    const t = (act, i, b, em, o = {}) => `<button class="tile ${o.y ? 'y' : ''}" data-act="${act}" ${o.off ? 'disabled' : ''}>${ic(i)}<b>${esc(b)}</b><em>${esc(em)}</em></button>`;
    const el = c.evening_light;
    const out = [];
    if (eve && el && el.entity) {
      const z = pinState(s, list(el.entity));
      out.push(t('elight', 'bulb', el.name || 'Licht', z.dead ? z.text : z.on ? 'an, antippen schaltet aus' : 'aus, antippen schaltet an', { y: z.on, off: z.dead || !may }));
    } else if (c.glare) out.push(t('glare', 'sun', 'Es blendet', c.glare.text || 'Rollos halb zu', { off: !may }));
    if (c.dusk) out.push(t('dusk', 'moon', 'Es wird dunkel', c.dusk.text || (list(c.dusk.lights).length ? 'Rollos zu, Licht an' : 'Rollos zu'), { off: !may }));
    if (c.door && (c.door.camera || c.door.stream)) out.push(t('door', 'door', 'Wer ist da?', 'Kamera an der Haustür'));
    if (c.catalog.length) out.push(t('wo', 'find', 'Wo finde ich …?', 'zeigt es im Haus'));
    return `<div class="tiles">${out.join('')}</div>`;
  }

  _good(m) {
    const rows = this._cfg.catalog.map((e, i) => ({ e, i })).filter(({ e }) => e.quick).slice(0, 4);
    return `<h3 class="sp">Gut zu wissen</h3><div class="rows">${rows.map(({ e, i }) => `<button class="li" data-act="wo" data-i="${i}">${ic(e.icon)}${esc(e.name)}<em>${esc(typeof e.quick === 'string' ? e.quick : e.room)}</em></button>`).join('')}</div>
      ${m.kids ? `<button class="btn ok" data-act="fine">${ic('okc')}Uns geht’s gut</button>` : `<button class="btn ${this._armed === 'leave' ? 'k' : ''}" data-act="leave">${ic('door')}${this._armed === 'leave' ? 'Noch einmal tippen zum Beenden' : m.names.length === 1 ? 'Ich gehe jetzt' : 'Wir gehen jetzt'}</button>`}`;
  }

  _tick(key, done, inner, cls = '') {
    return `<button class="li ${cls} ${done ? 'd' : ''}" data-act="tick" data-key="${key}">${inner}<i>${done ? ic('check') : ''}</i></button>`;
  }

  /** Kalender für den Tagesplan: beim ersten Zeigen, an jedem neuen Tag und alle 15 Minuten, nach einem Fehler alle 2. */
  async _loadCals(now) {
    const c = this._cfg;
    const ids = planCalendars(c);
    if (!ids.length || this._calBusy) return;
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const same = this._calKey === +day;
    const wait = ids.some((id) => this._cals[id] === 'error') ? 2 : 15;
    if (same && now - this._calAt < wait * 60000) return;
    if (!same) this._cals = {};
    this._calBusy = true;
    const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
    const got = {};
    await Promise.all(ids.map(async (id) => {
      try {
        const raw = await this._hass.callApi('GET', `calendars/${id}?start=${encodeURIComponent(day.toISOString())}&end=${encodeURIComponent(end.toISOString())}`);
        got[id] = raw.map(parseEvent).filter(Boolean);
      } catch (e) {
        // Heute schon gelesen? Dann gilt der alte Stand weiter.
        got[id] = same && Array.isArray(this._cals[id]) ? this._cals[id] : 'error';
      }
    }));
    this._calBusy = false;
    if (this._cfg === c) { this._cals = got; this._calKey = +day; this._calAt = +now; }
    this._queue();
  }

  _plan(s, now) {
    const t = this._ticks(s, now);
    this._loadCals(now);
    const all = planToday(this._cfg, now, this._cals);
    return `<h3 class="sp">Heute mit den Kindern<span>antippen, wenn erledigt</span></h3><div class="rows">${all.length ? all.map((p) => (p.info ? `<div class="li"><span class="w"></span>${esc(p.text)}</div>` : this._tick(p.key, t.has(p.key), `<span class="w">${p.time || '?'}</span>${esc(p.text)}<em>${esc(p.note || p.hint || '')}</em>`))).join('') : '<div class="li">Heute steht nichts Festes an</div>'}</div>
      <button class="btn ok" data-act="fine">${ic('okc')}Uns geht’s gut</button>`;
  }

  _evening(s, now) {
    const t = this._ticks(s, now);
    const e = eveningNow(this._cfg, t);
    if (e.done) return `<h3 class="sp">Heute Abend</h3><div class="jz">Alles geschafft</div><button class="btn ok" data-act="fine">${ic('okc')}Uns geht’s gut</button>`;
    const st = e.stage;
    return `<h3 class="sp">Jetzt dran<span>Schritt ${e.i + 1} von ${e.total}</span></h3><div class="jz">${esc(st.title)}</div><div class="rows">${st.steps.map((x, k) => this._tick(`${e.i}.${k}`, t.has(`${e.i}.${k}`), `${esc(x.text)}<em>${esc(x.hint || '')}</em>`, 's')).join('')}</div>
      <button class="btn y" data-act="stage" data-i="${e.i}">${ic('check')}${esc(st.done || 'Erledigt')}</button><div class="nxt">${e.next ? `Danach: ${esc(e.next.title)}${e.next.time ? ` um ${e.next.time}` : ''}` : 'Das ist der letzte Schritt'}</div>`;
  }

  _ticks(s, now) { return readTicks(val(s, this._cfg.entities.ticks), now); }

  _foot(m, s, now) {
    const c = this._cfg;
    const e = c.emergency;
    const tel = c.parents.map((p) => {
      const a = answer(s, p.answer, now);
      const name = `${esc(p.name)}${m.kids && p.role ? ` · ${esc(p.role)}` : p.phone ? ' · Handy' : ''}`;
      const right = a && a.text ? `<small>${esc(p.name)} · ${a.at}</small><strong class="re">„${esc(a.text)}“</strong>`
        : `<small>${name}</small><strong>${esc(p.phone || '')}</strong>${!m.rights.includes('r') ? '' : a && a.sent ? `<div class="btn ok">${ic('check')}Gesendet</div>` : `<button class="btn k" data-act="callback" data-i="${esc(p.id)}">Um Rückruf bitten</button>`}`;
      return `<div class="c an">${p.phone ? `<div class="qt">${qr(dial(p.phone))}</div>` : ''}<div>${right}</div></div>`;
    }).join('');
    const w = c.wifi && c.wifi.ssid ? `<div class="c wl"><div class="qt">${qr(wifiCode(c.wifi))}</div><div><strong>WLAN</strong><small>Handy-Kamera draufhalten</small></div></div>` : '';
    return `<div class="unten">${tel}<button class="c n112" data-act="nf"><b>112</b><div><strong>${esc(e.address_short || e.address || 'Notruf')}</strong>${e.poison ? `<small>Giftnotruf</small><strong>${esc(e.poison.number)}</strong>` : ''}<span>Alle Notrufe ›</span></div></button>${w}</div>`;
  }

  _catalog(m) {
    const c = this._cfg;
    const N = Math.min(this._nr || 0, c.catalog.length - 1);
    const cur = c.catalog[N];
    const fi = this._floor === undefined ? cur.floor : this._floor;
    const fl = c.floors[fi];
    let haus = '<section class="c haus"></section>';
    if (fl) {
      const { f, html } = this._pic(fi);
      const P = (q) => f.at(...q).map((v) => v.toFixed(1));
      const here = cur.floor === fi;
      const room = here && fl.rooms.find((r) => r.name === cur.room);
      let mark = '';
      if (room) {
        const [a, b, x, y] = room.box;
        const front = fl.picture ? Math.max(b + 0.4, y - 0.95) : y; // im Bild verdeckt die vordere Wand den Boden
        mark += `<polygon points="${[[a, b], [x, b], [x, front], [a, front]].map((q) => P(q).join(',')).join(' ')}" fill="#F2B544" opacity=".42"/>`;
      }
      if (here && cur.way.length) mark += `<path d="M${cur.way.map((q) => P(q).join(' ')).join('L')}" fill="none" stroke="#F2B544" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 17"/>`;
      const spot = (e) => (e.floor === fi && e.pos ? f.at(...e.pos, fl.picture ? e.z : 0) : null);
      const others = c.catalog.filter((e) => e !== cur).map(spot).filter(Boolean).map(([x, y]) => [x, y, 14]);
      if (fl.here) others.push([...f.at(fl.here[0], fl.here[1], fl.picture ? 1 : 0), fl.here_name ? 56 : 68]);
      const dots = c.catalog.map((e, i) => {
        const q = spot(e);
        if (!q) return '';
        const [x, y] = q.map((v) => v.toFixed(1));
        const at = `style="left:${x}px;top:${y}px"`;
        return i === N ? `<div class="pin big ${labelSide(q, e.name, others, HW)}" ${at}><u>${i + 1}</u><div>${esc(e.name)}</div></div>` : `<button class="nd" ${at} data-act="wo" data-i="${i}" aria-label="${esc(e.name)}">${i + 1}</button>`;
      }).join('');
      const floors = c.floors.length > 1 ? `<div class="et">${c.floors.map((x, i) => ({ x, i })).reverse().map(({ x, i }) => `<button class="${i === fi ? 'on' : ''}" data-act="floor" data-i="${i}">${esc(x.name)}</button>`).join('')}</div>` : '';
      haus = `<section class="c haus">${html}${fl.picture ? '<div class="dim"></div>' : ''}<svg width="${HW}" height="${HH}" style="z-index:1">${mark}</svg>${dots}${this._here(fl, f)}${floors}
        <div class="hin">${ic(cur.icon)}<div><b>${esc(cur.name)}</b><em>${esc([c.floors[cur.floor].prefix, cur.room === cur.name ? '' : cur.room, cur.hint].filter(Boolean).join(' · '))}</em></div></div></section>`;
    }
    const groups = (c.floors.length ? c.floors : [{ name: '' }]).map((x, k) => {
      const rows = c.catalog.map((e, i) => (e.floor === k ? `<button class="kt ${i === N ? 'on' : ''}" data-act="wo" data-i="${i}"><u>${i + 1}</u><b>${esc(e.name)}</b><em>${esc(e.room)}</em></button>` : '')).join('');
      return rows ? `<h3 class="${k ? 'ob' : ''}">${esc(x.name)}</h3>${rows}` : '';
    }).join('');
    return {
      head: this._head('find', 'Wo finde ich …?', 'Antippen, das Haus zeigt dir den Platz'),
      haus,
      rechts: `<section class="c"><div class="kat">${groups}</div><button class="btn" data-act="home">${ic('back')}Zurück</button></section>`,
      unten: this._foot(m, this._states(), this._time()),
    };
  }

  _emergency() {
    const c = this._cfg;
    const e = c.emergency;
    const gr = (n, b, t, cls = '') => `<div class="gr ${cls}"><b>${n}</b><strong>${b}</strong><em>${t}</em></div>`;
    const po = e.poison;
    const sel = e.numbers[Math.min(this._num || 0, e.numbers.length - 1)];
    const names = c.parents.map((p) => p.name);
    const who = names.length > 1 ? `${names.slice(0, -1).join(', ')} und ${names[names.length - 1]}` : names[0] || 'Die Eltern';
    return {
      head: this._head('aid', 'Notfall', 'Mit dem eigenen Handy wählen oder den QR-Code scannen'),
      gross: `${gr('112', 'Feuerwehr und Rettungsdienst', 'Lebensgefahr, Unfall, Feuer', 'v')}${gr('110', 'Polizei', 'Einbruch, Bedrohung')}${po ? `<div class="gr"><div class="qt">${qr(dial(po.number))}</div><b class="${String(po.number).length > 10 ? 'm l' : 'm'}">${esc(po.number)}</b><strong>${esc(po.name || 'Giftnotruf')}</strong><em>${esc(po.text || 'etwas verschluckt · Tag und Nacht')}</em></div>` : '<div></div>'}`,
      liste: `<section class="c ls"><h3>Dringend, aber keine Lebensgefahr<span>antippen zeigt rechts den QR-Code</span></h3><div class="nrs">${e.numbers.map((x) => `<button class="nr ${x === sel ? 'on' : ''}" data-act="num" data-i="${e.numbers.indexOf(x)}">${ic(x.icon || 'phone')}<div><b>${esc(x.name || '')}</b><em>${esc(x.text || '')}</em></div><strong>${esc(x.number)}</strong>${ic('qr')}</button>`).join('')}</div></section>`,
      neben: `<div class="re2"><section class="c scan"><h3>Mit dem Handy anrufen</h3>${sel ? `<div><div class="qt">${qr(dial(sel.number))}</div><div><b>${esc(sel.name || '')}</b><strong>${esc(sel.number)}</strong><em>Handy-Kamera draufhalten, dann auf Anrufen tippen</em></div></div>` : ''}</section>
        <section class="c sag"><h3>Das sagst du am Telefon</h3><ol><li><b>Wo?</b><strong>${esc(e.address || 'Adresse sagen')}</strong></li><li><b>Was ist passiert?</b>Kurz sagen, was du siehst</li><li><b>Wer ist betroffen?</b>Wie viele, wie alt</li></ol><div class="leg">Erst auflegen, wenn die Leitstelle es sagt</div></section></div>`,
      fuss: `<div class="fu">${this._alarm ? `<button class="btn" data-act="alarmstop">Abbrechen</button><div class="btn b">${ic('phone')}Mitteilung geht in ${this._alarm} s raus</div>` : `<button class="btn" data-act="home">${ic('back')}Zurück</button>${this._alarmOk ? `<div class="btn ok">${ic('check')}${esc(who)} ${names.length > 1 ? 'haben' : 'hat'} die Mitteilung</div>` : `<button class="btn k" data-act="alarm">${ic('phone')}${esc(who)} sofort Bescheid sagen</button>`}`}</div>`,
    };
  }

  // ---------- Einschalten ----------

  _fresh() {
    const c = this._cfg;
    const auto = val(this._hass.states, (c.guest_room || {}).automatic) !== 'off';
    return { names: [], kids: false, rights: RIGHTS.filter((r) => r[2]).map((r) => r[0]).join(''), until: null, untilSet: false, auto };
  }

  _start(m) {
    const c = this._cfg;
    if (!this._draft) this._draft = this._fresh();
    const d = this._draft;
    const opts = untilOptions(c.until, this._time());
    if (d.edit && d.until && !opts.some((o) => o.at && o.at.getTime() === d.until.getTime())) opts.unshift({ label: hhmm(d.until), at: d.until });
    const same = (o) => d.untilSet && (o.at ? d.until && o.at.getTime() === d.until.getTime() : !d.until);
    const w = (k, i, n, t) => `<button class="${d.kids === k ? 'on' : ''}" data-act="kind" data-k="${k ? 1 : ''}">${ic(i)}<b>${n}</b><em>${t}</em></button>`;
    const r = c.guest_room || {};
    const auto = { ...c, guest_room: { ...r, automatic: 'x' } };
    const rights = RIGHTS.filter(([k]) => (k === 's' ? c.door && c.door.talk : k === 't' ? c.door && c.door.open : k === 'r' ? c.parents.length : true));
    const miss = this._missing();
    const ready = d.names.length && d.untilSet && !miss.length;
    return {
      dlg: `<div class="dlg"><h2>Gäste-Modus ${m ? 'ändern' : 'einschalten'}</h2><p>Das Panel zeigt dann nur noch, was Besuch braucht.</p>
        <h3 style="margin-top:0">Wer kommt?<span>mehrere möglich</span></h3><div class="pills">${c.guests.map((g, i) => `<button class="${d.names.includes(g.name) ? 'on' : ''}" data-act="guest" data-i="${i}">${esc(g.name)}</button>`).join('')}</div>
        <h3>Was macht der Gast?</h3><div class="who">${w(false, 'heart', 'Ist zu Besuch', 'Haus, WLAN und Gut zu wissen')}${w(true, 'moon', 'Passt auf die Kinder auf', 'dazu Tagesplan, abends Schritt für Schritt')}</div>
        <h3>Bis wann?</h3><div class="pills">${opts.map((o) => `<button class="${same(o) ? 'on' : ''}" data-act="until" data-at="${o.at ? o.at.getTime() : ''}">${esc(o.label)}</button>`).join('')}</div>
        <h3>Was darf der Gast?</h3><div class="sw">${rights.map(([k, n]) => `<button class="${d.rights.includes(k) ? 'on' : ''}" data-act="right" data-k="${k}">${n}<i class="tg"></i></button>`).join('')}</div>
        ${r.automatic ? `<h3>${esc(r.title || r.name || 'Gästezimmer')}</h3><button class="rz ${d.auto ? 'on' : ''}" data-act="dauto"><div><b>Rollo-Automatik</b><em>${esc(autoText(auto, { ...this._hass.states, x: { state: d.auto ? 'on' : 'off' } }).long)}</em></div><i class="tg"></i></button>` : ''}
        ${miss.length ? `<div class="warnl">Es fehlt noch in Home Assistant: ${esc(miss.join(', '))}. Bitte das Paket aus der Anleitung einbauen.</div>` : ''}
        <div class="end">${m || c.home_path ? '<button class="btn" data-act="cancel">Abbrechen</button>' : ''}<button class="btn k" data-act="start" ${ready ? '' : 'disabled style="opacity:.45"'}>${m ? 'Änderungen speichern' : !d.names.length ? 'Bitte Gast wählen' : !d.untilSet ? 'Bitte „Bis wann?“ wählen' : 'Gäste-Modus starten'}</button></div></div>`,
    };
  }

  async _save() {
    const d = this._draft;
    const e = this._cfg.entities;
    const r = this._cfg.guest_room || {};
    const fail = 'Gäste-Modus ließ sich nicht starten. Gibt es alle Helfer?';
    if (this._saving) return;
    this._saving = true;
    // Zuerst alle Angaben, zuletzt der Schalter: Sonst sähe die Automation kurz eine alte Endzeit.
    const steps = [
      ['input_text', 'set_value', { entity_id: e.data, value: modeData(d) }],
      ['input_datetime', 'set_datetime', { entity_id: e.until, datetime: untilValue(d.until) }],
      ...(d.edit ? [] : [['input_text', 'set_value', { entity_id: e.ticks, value: '' }]]),
      ...(r.automatic && alive(this._hass.states, r.automatic) ? [[r.automatic.split('.')[0], d.auto ? 'turn_on' : 'turn_off', { entity_id: r.automatic }]] : []),
      ['input_boolean', 'turn_on', { entity_id: e.active }],
    ];
    for (const x of steps) if (!(await this._call(...x, fail))) { this._saving = false; return; }
    this._saving = false;
    this._guess(e.data, modeData(d));
    this._guess(e.until, untilValue(d.until));
    if (!d.edit) this._guess(e.ticks, '');
    this._guess(e.active, 'on');
    this._draft = null;
    this._page = 'home';
    this._queue();
  }

  // ---------- Fenster ----------

  _openOver(html) {
    this._over.innerHTML = html;
    this._over.hidden = false;
  }

  _closeOver() {
    this._live = null;
    clearTimeout(this._nightT);
    this._over.hidden = true;
    this._over.innerHTML = ''; // beendet auch Bild, Ton und Mikrofon
  }

  /** Es hat geklingelt. Ein Notfall geht vor, sonst öffnet sich das Bild der Haustür. */
  ring() {
    const d = this._cfg.door;
    if (!this._mode() || !this._root) return;
    this._touch();
    if (this._alarm || this._page === 'nf' || !d || !(d.camera || d.stream)) this._toast('Es klingelt an der Haustür');
    else this._camera(false, 'Es klingelt');
  }

  _camera(talk, title = 'Wer ist da?') {
    const d = this._cfg.door;
    const m = this._mode();
    if (!m) return;
    const mayTalk = d.talk && m.rights.includes('s');
    const open = d.open && m.rights.includes('t');
    this._openOver(`<div class="pop cam"><h2>${ic('door')}${title}<button class="x" data-act="close" aria-label="Schließen">${ic('close')}</button></h2><div class="bild"></div>
      <div class="end">${mayTalk ? `<button class="btn ${talk ? 'ok' : ''}" data-act="talk" data-on="${talk ? '' : 1}">${ic('mic')}${talk ? 'Sprechen beenden' : 'Sprechen'}</button>` : ''}${this._nightReady() ? '<button class="btn" data-act="night"></button>' : ''}${open ? `<button class="btn k hold" data-hold="open">${ic('lock')}<span>Haustür öffnen: gedrückt halten</span></button>` : ''}<button class="btn" data-act="close">Schließen</button></div></div>`);
    this._nightShow();
    if (isDark(this._time(), this._hass.states['sun.sun'])) this._night();
    const box = this._over.querySelector('.bild');
    const st = this._hass.states[d.camera];
    if (customElements.get('webrtc-camera')) {
      try {
        const el = document.createElement('webrtc-camera');
        el.setConfig({ type: 'custom:webrtc-camera', muted: false, ui: false, intersection: 0, style: WEBRTC_STYLE, ...(d.stream ? { url: d.stream } : { entity: d.camera }), ...(talk ? { media: 'video,audio,microphone' } : {}) });
        el.hass = this._hass;
        this._live = el;
        box.appendChild(el);
        return;
      } catch (e) { this._live = null; }
    }
    const token = st && st.attributes && st.attributes.access_token;
    if (token) box.innerHTML = `<img alt="Kamera an der Haustür" src="/api/camera_proxy_stream/${esc(d.camera)}?token=${esc(token)}">`;
    else box.innerHTML = '<p>Die Kamera ist gerade nicht erreichbar.</p>';
    if (talk) this._toast('Sprechen geht nur mit der Karte „WebRTC Camera“', true);
  }

  _nightReady() {
    const st = this._cfg.door.night && this._hass.states[this._cfg.door.night];
    return Boolean(st) && st.state !== 'unavailable';
  }

  /** Infrarotlicht an der Tür einschalten. Läuft es noch, nur die Restzeit abwarten. */
  async _night(again) {
    if (!this._nightReady()) return;
    if (again || !this._nightLeft()) {
      this._nightAt = Date.now();
      const id = this._cfg.door.night;
      if (!(await this._call(...pressOf(id), { entity_id: id }, 'Die Nachtsicht ließ sich nicht einschalten'))) this._nightAt = 0;
    }
    this._nightShow();
  }

  _nightLeft() { return Math.max(0, (this._nightAt || 0) + NIGHT_MS - Date.now()); }

  /** Knopf nachführen, ohne das laufende Bild neu zu laden. Im Dunkeln bleibt das Licht an, solange das Fenster offen ist. */
  _nightShow() {
    clearTimeout(this._nightT);
    const b = this._over.querySelector('[data-act=night]');
    if (!b) return;
    const left = this._nightLeft();
    b.classList.toggle('ok', left > 0);
    b.innerHTML = `${ic('moon')}${left ? 'Nachtsicht an' : 'Nachtsicht'}`;
    if (left) this._nightT = setTimeout(() => (isDark(this._time(), this._hass.states['sun.sun']) ? this._night() : this._nightShow()), left + 50);
  }

  _askPin(input = '') {
    this._pinIn = input;
    this._openOver(`<div class="pop pinp"><h2>PIN eingeben<button class="x" data-act="close" aria-label="Schließen">${ic('close')}</button></h2><div class="dots">${[...this._cfg.pin].map((_, i) => `<i class="${i < input.length ? 'f' : ''}"></i>`).join('')}</div>
      <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-act="digit" data-n="${n}">${n}</button>`).join('')}<span></span><button data-act="digit" data-n="0">0</button><button data-act="digit" data-n="" aria-label="Löschen">${ic('back')}</button></div></div>`);
  }

  _menu() {
    this._openOver(`<div class="pop" style="width:520px"><h2>Gäste-Modus<button class="x" data-act="close" aria-label="Schließen">${ic('close')}</button></h2>
      <button class="btn" style="margin-top:20px" data-act="edit">Ändern</button><button class="btn k" data-act="endmode">Gäste-Modus beenden</button></div>`);
  }

  // ---------- Bedienung ----------

  _onDown(ev) {
    this._touch();
    const el = ev.composedPath().find((n) => n.dataset && n.dataset.hold);
    if (!el) return;
    el.classList.add('go');
    this._holdT = setTimeout(() => {
      this._holdEnd();
      const id = this._cfg.door.open;
      const m = this._mode();
      if (!m || !m.rights.includes('t')) return;
      this._call(...pressOf(id), { entity_id: id }, 'Die Haustür ließ sich nicht öffnen').then((ok) => { if (ok) this._toast('Haustür ist offen'); });
    }, 1000);
  }

  _holdEnd() {
    clearTimeout(this._holdT);
    if (this._over) this._over.querySelectorAll('.go').forEach((e) => e.classList.remove('go'));
  }

  /** Nach einer Weile ohne Berührung zurück zur Startseite, der Notfall bleibt länger stehen. */
  _touch() {
    clearTimeout(this._idleT);
    this._idleT = setTimeout(() => {
      this._closeOver();
      this._page = 'home';
      this._draft = null;
      this._queue();
    }, (this._page === 'nf' ? 15 : 3) * 60000);
  }

  _arm(key) {
    this._armed = key;
    clearTimeout(this._armT);
    this._armT = setTimeout(() => { this._armed = null; this._queue(); }, 5000);
  }

  _startAlarm() {
    this._alarm = ALARM_S;
    clearInterval(this._alarmT);
    this._alarmT = setInterval(() => {
      this._alarm -= 1;
      if (this._alarm <= 0) {
        clearInterval(this._alarmT);
        this._alarm = null;
        const m = this._mode() || { names: [], rights: '' };
        this._script('alarm', { text: messages(this._cfg, m).alarm }).then((ok) => {
          this._alarmOk = ok;
          this._queue();
          setTimeout(() => { this._alarmOk = false; this._queue(); }, 60000);
        });
      }
      this._queue();
    }, 1000);
  }

  _setTicks(change) {
    const id = this._cfg.entities.ticks;
    const now = this._time();
    const t = this._ticks(this._states(), now);
    change(t);
    const value = writeTicks(t, now);
    this._guess(id, value);
    return this._call('input_text', 'set_value', { entity_id: id, value });
  }

  async _finish(tell) {
    const m = this._mode();
    if (tell && m && this._cfg.parents.length) await this._script('info', { text: messages(this._cfg, m).leave });
    if (await this._call('input_boolean', 'turn_off', { entity_id: this._cfg.entities.active }, 'Gäste-Modus ließ sich nicht beenden')) {
      if (tell) startGuard(window).left();
      this._guess(this._cfg.entities.active, 'off');
    }
  }

  _pickGuest(g) {
    const d = this._draft;
    const on = !d.names.includes(g.name);
    d.names = on ? this._cfg.guests.map((x) => x.name).filter((n) => n === g.name || d.names.includes(n)) : d.names.filter((n) => n !== g.name);
    if (!on || d.edit) return;
    // Voreinstellungen des Gastes übernehmen
    if (g.kids !== undefined) d.kids = Boolean(g.kids);
    if (g.automatic !== undefined) d.auto = Boolean(g.automatic);
    if (g.until) {
      const o = untilOptions([String(g.until)], this._time())[0];
      if (o) { d.until = o.at; d.untilSet = true; }
    }
  }

  _onClick(ev) {
    const el = ev.composedPath().find((n) => n.dataset && n.dataset.act);
    if (!el || el.disabled) return;
    const { act, i, k } = el.dataset;
    const c = this._cfg;
    const m = this._mode();
    const s = this._states();
    const d = this._draft;
    const run = (calls) => calls.forEach((x) => this._call(...x));
    const toggle = (ids) => {
      const z = pinState(s, ids);
      if (z.dead) return;
      const live = ids.filter((id) => alive(s, id));
      run([[z.kind === 'cover' ? 'cover' : 'homeassistant', z.next, { entity_id: live }]]);
      if (z.kind === 'light') live.forEach((id) => this._guess(id, z.on ? 'off' : 'on'));
    };
    const pages = {
      home: () => { this._page = 'home'; },
      nf: () => { this._page = 'nf'; this._num = 0; },
      wo: () => { this._page = 'wo'; if (i !== undefined) this._nr = Number(i); this._floor = undefined; },
      floor: () => { this._floor = Number(i); },
      num: () => { this._num = Number(i); },
      lock: () => { if (c.pin) this._askPin(); else this._menu(); },
      close: () => this._closeOver(),
      digit: () => {
        const v = el.dataset.n === '' ? this._pinIn.slice(0, -1) : this._pinIn + el.dataset.n;
        if (v.length < c.pin.length) this._askPin(v);
        else if (v === c.pin) this._menu();
        else { this._askPin(); this._toast('PIN stimmt nicht', true); }
      },
      edit: () => { if (!m) return; this._closeOver(); this._draft = { ...m, untilSet: true, edit: true, auto: val(s, (c.guest_room || {}).automatic) !== 'off' }; },
      endmode: () => this._finish(false),
      leave: () => { if (this._armed === 'leave') { this._armed = null; this._finish(true); } else this._arm('leave'); },
      pin: () => { if (m && m.rights.includes('l')) toggle(c.pins[i].entities); },
      elight: () => { if (m && m.rights.includes('l')) toggle(list(c.evening_light.entity)); },
      glare: () => { if (m && m.rights.includes('l')) { run(sceneCalls(c, s, 'glare')); this._toast('Die Rollos fahren halb zu'); } },
      dusk: () => { if (m && m.rights.includes('l')) { run(sceneCalls(c, s, 'dusk')); this._toast('Die Rollos fahren zu'); } },
      auto: () => {
        const id = c.guest_room.automatic;
        const on = val(s, id) !== 'off';
        this._guess(id, on ? 'off' : 'on');
        run([[id.split('.')[0], on ? 'turn_off' : 'turn_on', { entity_id: id }]]);
      },
      door: () => this._camera(false),
      night: () => this._night(true),
      talk: () => this._camera(Boolean(el.dataset.on)),
      callback: () => {
        const p = c.parents.find((x) => x.id === i);
        if (!m || !p) return;
        el.disabled = true;
        this._script('callback', { person: p.id, text: messages(c, m).callback }).then((ok) => { el.disabled = false; if (ok) this._toast(`${p.name} bekommt eine Mitteilung`); });
      },
      fine: () => { if (m) this._script('info', { text: messages(c, m).fine }).then((ok) => { if (ok) this._toast('Mitteilung ist raus'); }); },
      tick: () => this._setTicks((t) => { const key = el.dataset.key; if (!t.delete(key)) t.add(key); }),
      stage: () => {
        const st = c.kids.evening[i];
        // Die einzelnen Häkchen des Abschnitts werden nicht mehr gebraucht.
        this._setTicks((t) => { [...t].filter((x) => x.startsWith(`${i}.`)).forEach((x) => t.delete(x)); t.add(`E${i}`); });
        if (st.notify && m) this._script('info', { text: `${messages(c, m).who}: ${st.done || st.title}` }).then((ok) => { if (ok) this._toast('Die Eltern wissen Bescheid'); });
      },
      alarm: () => this._startAlarm(),
      alarmstop: () => { clearInterval(this._alarmT); this._alarm = null; },
      guest: () => this._pickGuest(c.guests[i]),
      kind: () => { d.kids = Boolean(k); },
      until: () => { d.until = el.dataset.at ? new Date(Number(el.dataset.at)) : null; d.untilSet = true; },
      right: () => { d.rights = d.rights.includes(k) ? d.rights.replace(k, '') : d.rights + k; },
      dauto: () => { d.auto = !d.auto; },
      cancel: () => { this._draft = null; if (!m && c.home_path) this._go(c.home_path); },
      start: () => this._save(),
    };
    if (pages[act]) pages[act]();
    this._queue();
  }
}

if (!customElements.get('ha-guest-card')) {
  customElements.define('ha-guest-card', HaGuestCard);
  startGuard(window);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'ha-guest-card', name: 'ha-guest-card', description: 'Gäste-Modus fürs Wall Panel: Haus bedienen, Notrufe mit QR-Code, Rückruf bitten, „Wo finde ich …?“ und Abendablauf für Babysitter.' });
  console.info(`%c ha-guest-card ${VERSION} `, 'background:#F2B544;color:#16202A;border-radius:3px');
}

})();
