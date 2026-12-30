import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, readMode, modeData, untilOptions, untilValue, pinState, sceneCalls, autoText, greeting, messages, dial, wifiCode, answer, readTicks, writeTicks, isEvening, planToday, planCalendars, parseEvent, eveningNow, floorFrame, pictureUrl, clock, seasonOf, labelSide, isDark } from '../src/logic.js';
import { qrMatrix } from '../src/qr.js';
import { CONFIG, NOW, EVENING, MIA, CALENDARS, HOLIDAY, states } from './fixture.mjs';

const cfg = normalize(CONFIG);
const mode = (o) => readMode(states(o), cfg.entities);

test('Gäste-Modus lesen und schreiben', () => {
  const m = mode();
  assert.deepEqual([m.names, m.kids, m.rights], [['Oma', 'Opa'], false, 'lrs']);
  assert.equal(untilValue(m.until), '2027-01-13 10:00:00');
  assert.deepEqual(JSON.parse(modeData(m)), { n: ['Oma', 'Opa'], m: 'b', r: 'lrs' });
  assert.equal(mode({ 'input_boolean.gaeste_modus': { state: 'off' } }), null);
  assert.equal(mode({ 'input_datetime.gaeste_ende': { state: untilValue(null) } }).until, null);
  assert.deepEqual(mode({ 'input_text.gaeste_daten': { state: 'kaputt' } }).names, []);
});

test('Tür öffnen ist ohne ausdrückliche Erlaubnis nie dabei', () => {
  assert.ok(!mode({ 'input_text.gaeste_daten': { state: 'unknown' } }).rights.includes('t'));
});

test('Bis wann: Vergangenes fällt weg', () => {
  const l = (n) => untilOptions(cfg.until, n).map((o) => o.label);
  assert.deepEqual(l(NOW), ['18:00', '20:00', '23:00', 'morgen 10:00', 'bis ich ausschalte']);
  assert.deepEqual(l(EVENING), ['20:00', '23:00', 'morgen 10:00', 'bis ich ausschalte']);
  assert.equal(untilValue(untilOptions(['morgen 10:00'], NOW)[0].at), '2027-01-13 10:00:00');
  assert.equal(clock(1080), '18:00'); // YAML liest 18:00 ohne Anführungszeichen als Zahl
});

test('Begrüßung', () => {
  assert.deepEqual(greeting(cfg, mode(), NOW), { title: 'Hallo Oma und Opa, schön, dass ihr da seid', sub: 'Fühlt euch wie zu Hause' });
  assert.deepEqual(greeting(cfg, mode(MIA), NOW), { title: 'Hallo Mia, schön, dass du da bist', sub: 'Anna und Tom sind gegen 23:00 zurück' });
  assert.equal(greeting(cfg, { names: ['Gast'], kids: false, until: null }, NOW).title, 'Willkommen bei uns');
  assert.equal(messages(cfg, { names: ['Gast'] }).callback, 'Euer Besuch bittet um Rückruf');
  assert.equal(messages(cfg, mode()).callback, 'Oma und Opa bitten um Rückruf');
});

test('Nadeln', () => {
  const s = states({ 'cover.terrasse_links': { state: 'open', attributes: { current_position: 0 } }, 'cover.kueche': { state: 'closing', attributes: { current_position: 60 } }, 'light.terrasse': { state: 'unavailable' } });
  assert.deepEqual([pinState(s, cfg.pins[1].entities).text, pinState(s, cfg.pins[1].entities).next], ['teils offen', 'close_cover']);
  assert.equal(pinState(s, ['cover.kueche']).next, 'stop_cover');
  assert.equal(pinState(s, ['cover.gaestebad']).next, 'open_cover');
  assert.equal(pinState(s, ['cover.gaestezimmer']).text, '40 % offen');
  assert.equal(pinState(s, ['light.terrasse']).dead, true);
});

test('Rollo-Automatik aus: „Es wird dunkel“ lässt das Gästezimmer in Ruhe', () => {
  const ids = (o) => sceneCalls(cfg, states(o), 'dusk')[0][2].entity_id;
  assert.ok(!ids().includes('cover.gaestezimmer'));
  assert.ok(ids(MIA).includes('cover.gaestezimmer'));
  assert.deepEqual(sceneCalls(cfg, states(), 'glare')[0].slice(0, 2), ['cover', 'set_cover_position']);
  assert.equal(autoText(cfg, states()).short, 'aus, Fenster kann auf Kipp bleiben');
  assert.equal(autoText(cfg, states(MIA)).short, 'an, Rollo fährt um 23:00 zu');
  const own = { ...cfg, guest_room: { ...cfg.guest_room, close_time: 'input_datetime.zu' } };
  assert.equal(autoText(own, states({ ...MIA, 'input_datetime.zu': { state: '22:30:00' } })).short, 'an, Rollo fährt um 22:30 zu');
});

test('Rückruf: Antwort eine halbe Stunde zeigen', () => {
  const id = 'input_text.gaeste_antwort_anna';
  assert.equal(answer(states(), id, NOW), null);
  assert.deepEqual(answer(states({ [id]: { state: 'gesendet' } }), id, NOW), { sent: true });
  assert.deepEqual(answer(states({ [id]: { state: 'Ich rufe gleich an' } }), id, NOW), { text: 'Ich rufe gleich an', at: '16:09' });
  assert.equal(answer(states({ [id]: { state: 'Ich rufe gleich an', last_changed: '2027-01-12T14:00:00+01:00' } }), id, NOW), null);
});

test('Häkchen gelten bis 5 Uhr morgens', () => {
  const t = writeTicks(new Set(['p0', 'E1']), EVENING);
  assert.deepEqual([...readTicks(t, new Date('2027-01-13T01:00:00+01:00'))], ['p0', 'E1']);
  assert.equal(readTicks(t, new Date('2027-01-13T07:00:00+01:00')).size, 0);
});

test('Kinder: Tagesplan, Abend, Reihenfolge', () => {
  assert.equal(isEvening(cfg, mode(MIA), NOW), false);
  assert.equal(isEvening(cfg, mode(MIA), EVENING), true);
  assert.equal(isEvening(cfg, mode(), EVENING), false);
  assert.equal(eveningNow(cfg, new Set(['E0'])).stage.title, 'Ben ins Bett');
  assert.equal(eveningNow(cfg, new Set(['E0', 'E1', 'E2'])).done, true);
});

test('Tagesplan nach Kalender: Schulschluss, Ferien, Kalender fehlt', () => {
  const cals = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.map(parseEvent)]));
  const show = (c, now = NOW) => planToday(cfg, now, c).map((p) => `${p.time}|${p.text}|${p.note || ''}`);
  assert.deepEqual(planCalendars(cfg), ['calendar.stundenplan', 'calendar.kita']);
  assert.deepEqual(show(cals(CALENDARS)), ['13:15|Lea hat Schulschluss|', '15:00|Ben abholen|', '16:00|Hausaufgaben mit Lea|', '17:30|Abendbrot|']);
  assert.deepEqual(show(cals(HOLIDAY)), ['|Lea hat heute keine Schule|', '|Die KiTa ist heute zu|', '17:30|Abendbrot|']);
  assert.deepEqual(show(cals(CALENDARS), new Date('2027-01-16T10:00:00+01:00')), ['|Lea hat heute keine Schule|', '17:30|Abendbrot|']); // Samstag
  assert.equal(show({ 'calendar.stundenplan': 'error' })[0], '|Lea hat Schulschluss|Kalender fehlt');
  assert.equal(show({})[0], '|Lea hat Schulschluss|lädt');
  const late = normalize({ kids: { plan: [{ text: 'A', time: '14:00' }, { text: 'B', time: 'end', calendar: 'calendar.stundenplan' }] } });
  assert.deepEqual(planToday(late, NOW, cals(CALENDARS)).map((p) => p.key), ['p1', 'p0']); // nach Uhrzeit, Häkchen bleiben beim Punkt
  assert.throws(() => normalize({ kids: { plan: [{ text: 'A', time: 'end' }] } }), /calendar/);
});

test('Telefon und WLAN für den QR-Code', () => {
  assert.equal(dial('0221 471-0112'), 'tel:02214710112');
  assert.equal(dial('+49 171 3920011'), 'tel:+491713920011');
  assert.equal(wifiCode({ ssid: 'A;B', password: 'x:y\\z' }), 'WIFI:T:WPA;S:A\\;B;P:x\\:y\\\\z;;');
});

test('QR-Code: Größe und Suchmuster', () => {
  assert.equal(qrMatrix('tel:112').length, 21);
  const m = qrMatrix('WIFI:T:WPA;S:Gastnetz;P:willkommen-bei-uns;;');
  assert.equal(m.length, 33);
  for (const [x, y] of [[0, 0], [26, 0], [0, 26]]) assert.ok(m[y][x] && !m[y + 1][x + 1] && m[y + 3][x + 3]);
  assert.throws(() => qrMatrix('x'.repeat(300)), /zu lang/);
});

test('Haus: Lage im Bild und gezeichnet', () => {
  const pic = normalize({ center: [3.5, 6], floors: [{ name: 'EG', shift: 90, picture: { box: [-6, -8, 13, 16], day: 'tag.webp', seasons: { winter: { night: 'wn.webp' } } } }] });
  const f = floorFrame(pic, 0, 764, 716);
  const [x, y] = f.at(3.5, 6, 0);
  assert.ok(Math.abs(x - (6 * 764) / 13) < 0.01 && Math.abs(y - ((8 * 764) / 13 - 90)) < 0.01);
  const sun = (elevation, azimuth) => ({ attributes: { elevation, azimuth } });
  assert.equal(pictureUrl(pic.floors[0].picture, NOW, sun(-20, 300)), 'wn.webp');
  assert.equal(pictureUrl(pic.floors[0].picture, new Date('2027-07-12T12:00:00'), sun(50, 180)), 'tag.webp');
  assert.equal(seasonOf(NOW), 'winter');
  const g = floorFrame(cfg, 0, 764, 716);
  for (const [a, b] of [[0, 0], [8.4, 0], [8.4, 11], [0, 11]]) { const [u, v] = g.at(a, b); assert.ok(u > 0 && u < 764 && v > 0 && v < 716); }
});

test('Fehler in der Konfiguration verständlich melden', () => {
  assert.throws(() => normalize({ pins: [{ entity: 'cover.a', pos: 5 }] }), /pos/);
  assert.throws(() => normalize({ floors: [{ name: 'EG' }], catalog: [{ name: 'X', floor: 'Keller' }] }), /Keller/);
  assert.equal(normalize({}).guests[0].name, 'Gast');
});

test('Namensschild weicht Punkten und Rand aus', () => {
  assert.equal(labelSide([200, 100], 'Töpfe', [], 764), 'l');
  assert.equal(labelSide([600, 100], 'Töpfe', [], 764), 'r');
  assert.equal(labelSide([200, 100], 'Töpfe', [[250, 105, 14]], 764), 'r');
  assert.equal(labelSide([200, 100], 'Töpfe', [[250, 200, 14]], 764), 'l');
  assert.equal(labelSide([40, 100], 'Töpfe', [[90, 100, 14]], 764), 'l'); // links ist kein Platz
});

test('Nachtsicht: dunkel nach Sonnenstand, sonst nach der Uhr', () => {
  const at = (h) => new Date(2027, 0, 12, h, 9);
  assert.equal(isDark(at(12), { state: 'below_horizon', attributes: { elevation: -3 } }), true);
  assert.equal(isDark(at(1), { state: 'above_horizon', attributes: { elevation: 4 } }), false);
  assert.equal(isDark(at(12), { state: 'below_horizon', attributes: {} }), true);
  assert.equal(isDark(at(1)), true);
  assert.equal(isDark(at(12)), false);
});
