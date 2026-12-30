// Ausgedachtes Haus, ausgedachte Namen. Telefonnummern aus dem Bereich, den die Bundesnetzagentur für Film und Fernsehen freihält.
export const NOW = new Date('2027-01-12T16:10:00+01:00');
export const EVENING = new Date('2027-01-12T19:20:00+01:00');

const R = (name, a, b, c, d) => ({ name, from: [a, b], to: [c, d] });

export const CONFIG = {
  home_path: '/dashboard-monitor/start',
  pin: '2580',
  guests: [
    { name: 'Oma', until: 'morgen 10:00', automatic: false },
    { name: 'Opa', until: 'morgen 10:00', automatic: false },
    { name: 'Mia', kids: true, until: '23:00' },
    { name: 'Gast', anonymous: true },
  ],
  until: ['18:00', '20:00', '23:00', 'morgen 10:00', 'offen'],
  parents: [
    { id: 'anna', name: 'Anna', role: 'Mama', phone: '0171 3920011', answer: 'input_text.gaeste_antwort_anna' },
    { id: 'tom', name: 'Tom', role: 'Papa', phone: '0171 3920022', answer: 'input_text.gaeste_antwort_tom' },
  ],
  wifi: { ssid: 'Gastnetz', password: 'willkommen-bei-uns' },
  floors: [
    { name: 'Unten', here: [4.4, 7.4], rooms: [R('Wohnen', 0, 0, 8.4, 4.4), R('Küche', 0, 4.4, 3.4, 8), R('Flur', 3.4, 4.4, 5.6, 11), R('Vorrat', 5.6, 4.4, 8.4, 6.4), R('Technik', 5.6, 6.4, 8.4, 8.8), R('Gäste-Bad', 5.6, 8.8, 8.4, 11), R('Gästezimmer', 0, 8, 3.4, 11)] },
    { name: 'Oben', level: 2.9, prefix: 'Treppe hoch', here: [4.4, 6], here_name: 'Treppe', rooms: [R('Zimmer Ben', 0, 0, 4.2, 4.4), R('Zimmer Lea', 4.2, 0, 8.4, 4.4), R('Flur', 3.4, 4.4, 5.6, 8), R('Eltern', 0, 4.4, 3.4, 11), R('Bad', 5.6, 4.4, 8.4, 11), R('Ankleide', 3.4, 8, 5.6, 11)] },
  ],
  pins: [
    { name: 'Terrasse', entity: 'light.terrasse', pos: [6.9, -0.3] },
    { name: 'Rollo Terrasse', entity: ['cover.terrasse_links', 'cover.terrasse_rechts'], pos: [2.8, 1] },
    { name: 'Küche', entity: 'cover.kueche', pos: [0.7, 5.8] },
    { name: 'Gästezimmer', entity: 'cover.gaestezimmer', pos: [1.3, 10.9] },
    { name: 'Gäste-Bad', entity: 'cover.gaestebad', pos: [6.9, 10.4] },
  ],
  guest_room: { name: 'Gästezimmer', title: 'Gästezimmer (Home-Office)', cover: 'cover.gaestezimmer', automatic: 'input_boolean.rollo_automatik_gaestezimmer', close_time: '23:00' },
  glare: { covers: ['cover.terrasse_links', 'cover.terrasse_rechts'], position: 50 },
  dusk: { covers: ['cover.terrasse_links', 'cover.terrasse_rechts', 'cover.kueche', 'cover.gaestebad', 'cover.gaestezimmer'], lights: ['light.terrasse'], text: 'Rollos zu, Terrasse hell' },
  evening_light: { name: 'Licht Ben', entity: 'light.ben' },
  door: { camera: 'camera.haustuer', talk: true, open: 'button.haustuer_oeffnen', night: 'button.haustuer_nachtsicht' },
  catalog: [
    { name: 'Gläser und Tassen', room: 'Küche', floor: 'Unten', pos: [0.6, 5.2], icon: 'cup', hint: 'Schrank neben der Spüle', quick: 'Küche, neben der Spüle' },
    { name: 'Teller und Besteck', room: 'Küche', floor: 'Unten', pos: [2.4, 5.6], icon: 'food', hint: 'Schubladen in der Insel', way: [[4, 6.8], [3.2, 6], [2.7, 5.8]] },
    { name: 'Getränke', room: 'Küche', floor: 'Unten', pos: [0.7, 7.1], icon: 'drop', hint: 'Kühlschrank', quick: 'Kühlschrank' },
    { name: 'Verbandskasten', room: 'Küche', floor: 'Unten', pos: [2.2, 7.3], icon: 'aid', hint: 'Hoher Schrank, unterstes Fach', quick: 'Küche, unten links' },
    { name: 'Toilette', room: 'Gäste-Bad', floor: 'Unten', pos: [7, 9.8], icon: 'wc', hint: 'Tür neben der Haustür', quick: 'neben der Haustür' },
    { name: 'Vorrat: Essen und Trinken', room: 'Vorrat', floor: 'Unten', pos: [7, 5.4], icon: 'food', hint: 'Regal rechts' },
    { name: 'Stromkasten', room: 'Technik', floor: 'Unten', pos: [6.2, 7.6], icon: 'bolt', hint: 'Schrank an der Wand' },
    { name: 'Wasser abstellen', room: 'Technik', floor: 'Unten', pos: [7.8, 7.7], icon: 'drop', hint: 'Roter Hebel' },
    { name: 'Handtücher', room: 'Bad', floor: 'Oben', pos: [6.3, 6], icon: 'box', hint: 'Regal neben der Tür' },
    { name: 'Fieberthermometer', room: 'Bad', floor: 'Oben', pos: [7.6, 9], icon: 'aid', hint: 'Schublade am Waschtisch' },
    { name: 'Bettwäsche', room: 'Ankleide', floor: 'Oben', pos: [4.4, 10], icon: 'box', hint: 'Linke Schrankreihe, oben' },
    { name: 'Wechselsachen Ben', room: 'Zimmer Ben', floor: 'Oben', pos: [2, 2.4], icon: 'heart', hint: 'Kommode, zweite Schublade' },
  ],
  emergency: {
    address: 'Musterweg 1, 12345 Musterstadt',
    address_short: 'Musterweg 1, Musterstadt',
    poison: { number: '0221 4710555', name: 'Giftnotruf', text: 'etwas verschluckt · Tag und Nacht' },
    numbers: [
      { name: 'Kinderarzt', text: 'Praxis Dr. Muster · Mo bis Fr 8 bis 12 Uhr', number: '0221 4710112', icon: 'heart' },
      { name: 'Kinderzahnarzt', text: 'Praxis Dr. Beispiel · Mo bis Fr 9 bis 17 Uhr', number: '0221 4710334', icon: 'okc' },
      { name: 'Ärztlicher Notdienst', text: 'wenn die Praxis zu ist · Tag und Nacht', number: '116 117', icon: 'phone' },
      { name: 'Kinder-Notaufnahme', text: 'Musterklinik, Eingang B', number: '0221 4710778', icon: 'heart' },
      { name: 'Apotheken-Notdienst', text: 'vom Festnetz 0800 00 22833', number: '22833', icon: 'aid' },
      { name: 'Gasgeruch, Strom oder Wasser', text: 'bei Gasgeruch erst raus, dann draußen anrufen', number: '0221 4710990', icon: 'bolt' },
    ],
  },
  kids: {
    evening_from: '18:00',
    plan: [
      { time: 'end', calendar: 'calendar.stundenplan', text: 'Lea hat Schulschluss', free: 'Lea hat heute keine Schule' },
      { time: '15:00', text: 'Ben abholen', hint: 'bis 15:30', free: 'Die KiTa ist heute zu', days: ['mo', 'di', 'mi', 'do', 'fr'], closed: 'calendar.kita' },
      { time: '16:00', text: 'Hausaufgaben mit Lea', calendar: 'calendar.stundenplan' },
      { time: '17:30', text: 'Abendbrot' },
    ],
    evening: [
      { title: 'Abendbrot', time: '18:00', done: 'Fertig gegessen', steps: ['Hände waschen', { text: 'Tisch decken', hint: 'alle helfen mit' }] },
      { title: 'Ben ins Bett', time: '19:00', done: 'Ben schläft', notify: true, steps: ['Zähne putzen', { text: 'Buch vorlesen', hint: 'höchstens zwei' }, { text: 'Nachtlicht an', hint: 'Tür einen Spalt offen' }] },
      { title: 'Lea ins Bett', time: '20:15', done: 'Lea schläft', notify: true, steps: ['Zähne putzen', { text: 'Selbst lesen', hint: 'bis 20:30' }] },
    ],
  },
};

/** Antworten der Kalender-API für den 12.01.2027 (Dienstag). */
export const CALENDARS = {
  'calendar.stundenplan': [['Mathe', '08:00', '08:45'], ['Sport', '12:30', '13:15'], ['Deutsch', '08:50', '09:35']].map(([summary, a, b]) => ({ summary, start: { dateTime: `2027-01-12T${a}:00+01:00` }, end: { dateTime: `2027-01-12T${b}:00+01:00` } })),
  'calendar.kita': [],
};
export const HOLIDAY = {
  'calendar.stundenplan': [{ summary: 'Weihnachtsferien', start: { date: '2027-01-11' }, end: { date: '2027-01-16' } }],
  'calendar.kita': [{ summary: 'KiTa geschlossen', start: { date: '2027-01-12' }, end: { date: '2027-01-13' } }],
};

const cover = (p) => ({ state: p ? 'open' : 'closed', attributes: { current_position: p } });
export function states(o = {}, now = NOW) {
  const s = {
    'input_boolean.gaeste_modus': { state: 'on' },
    'input_text.gaeste_daten': { state: JSON.stringify({ n: ['Oma', 'Opa'], m: 'b', r: 'lrs' }) },
    'input_datetime.gaeste_ende': { state: '2027-01-13 10:00:00' },
    'input_text.gaeste_haken': { state: '2027-01-12|p0' },
    'input_text.gaeste_antwort_anna': { state: '' },
    'input_text.gaeste_antwort_tom': { state: '' },
    'input_boolean.rollo_automatik_gaestezimmer': { state: 'off' },
    'light.terrasse': { state: 'on' },
    'light.ben': { state: 'on' },
    'cover.terrasse_links': cover(100),
    'cover.terrasse_rechts': cover(100),
    'cover.kueche': cover(100),
    'cover.gaestezimmer': cover(40),
    'cover.gaestebad': cover(0),
    'camera.haustuer': { state: 'idle' },
    'button.haustuer_oeffnen': { state: 'unknown' },
    'button.haustuer_nachtsicht': { state: 'unknown' },
    ...o,
  };
  for (const [id, x] of Object.entries(s)) s[id] = { entity_id: id, attributes: {}, last_changed: new Date(now - 60000).toISOString(), ...x };
  return s;
}
export const MIA = { 'input_text.gaeste_daten': { state: JSON.stringify({ n: ['Mia'], m: 'k', r: 'lrs' }) }, 'input_datetime.gaeste_ende': { state: '2027-01-12 23:00:00' }, 'input_boolean.rollo_automatik_gaestezimmer': { state: 'on' } };
