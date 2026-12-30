// Vorschau-Bilder mit ausgedachten Werten: node test/preview.mjs → docs/vorschau*.png (OUT=ordner: mehr Fälle, dazu ein Bedientest)
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { CONFIG, NOW, EVENING, MIA, CALENDARS, HOLIDAY, states } from './fixture.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const card = readFileSync('dist/ha-guest-card.js', 'utf8');
const dir = process.env.OUT || 'docs';
const OFF = { 'input_boolean.gaeste_modus': { state: 'off' } };
const BEN = { ...MIA, 'input_text.gaeste_haken': { state: '2027-01-12|E0,1.0' }, 'input_text.gaeste_antwort_anna': { state: 'Ich rufe gleich an' }, 'input_text.gaeste_antwort_tom': { state: 'gesendet' }, 'cover.terrasse_links': { state: 'closed', attributes: { current_position: 0 } }, 'cover.terrasse_rechts': { state: 'closed', attributes: { current_position: 0 } } };
const S = (name, o = {}) => ({ name, now: NOW, dark: false, over: {}, cals: CALENDARS, click: [], ...o });
const shots = [
  S('vorschau'),
  S('vorschau-abend', { now: EVENING, dark: true, over: BEN }),
  S('vorschau-notfall', { click: ['[data-act=nf]'] }),
  S('vorschau-wo', { click: ['[data-act=wo]:not(.li)', '.kt[data-i="1"]'] }),
  S('vorschau-start', { over: OFF, click: ['[data-act=guest][data-i="0"]', '[data-act=guest][data-i="1"]'] }),
];
if (process.env.OUT) {
  shots.push(
    S('kinder', { over: MIA }),
    S('kinder-ferien', { over: MIA, cals: HOLIDAY }),
    S('kinder-kalender-fehlt', { over: MIA, cals: {} }),
    S('gast', { over: { 'input_text.gaeste_daten': { state: '{"n":["Gast"],"m":"b","r":"s"}' } } }),
    S('oben', { dark: true, click: ['[data-act=wo]:not(.li)', '.kt[data-i="9"]'] }),
    S('notfall-dunkel', { dark: true, click: ['[data-act=nf]', '.nr[data-i="4"]'] }),
    S('leer', { over: OFF }),
    S('pin', { click: ['[data-act=lock]', '[data-n="2"]', '[data-n="5"]'] }),
    S('tuer', { over: { 'input_text.gaeste_daten': { state: '{"n":["Oma"],"m":"b","r":"lrst"}' } }, click: ['[data-act=door]'] }),
    S('tuer-nacht', { now: EVENING, dark: true, over: { 'input_text.gaeste_daten': { state: '{"n":["Oma"],"m":"b","r":"lrst"}' }, 'sun.sun': { state: 'below_horizon', attributes: { elevation: -30, azimuth: 280 } } }, click: ['[data-act=door]'] }),
    S('fehlt', { over: { ...OFF, 'input_text.gaeste_haken': null } }),
  );
}
const browser = await chromium.launch();
const open = async (s) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1024 }, deviceScaleFactor: Number(process.env.DSF || 2), timezoneId: 'Europe/Berlin', locale: 'de-DE' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(3000);
  page.on('pageerror', (e) => { console.log(s.name, 'Fehler:', e.message); process.exitCode = 1; });
  page.on('console', (m) => ['error'].includes(m.type()) && console.log(s.name, 'Browser:', m.text()));
  await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><body style="margin:0"></body>' }));
  await page.goto('http://preview.local/');
  await page.addScriptTag({ content: card });
  const st = states(Object.fromEntries(Object.entries(s.over).filter(([, v]) => v)), s.now);
  for (const [k, v] of Object.entries(s.over)) if (!v) delete st[k];
  await page.evaluate(({ cfg, st, now, dark, cals }) => {
    const el = document.createElement('ha-guest-card');
    el.setConfig({ ...cfg, height: '1024px' });
    el._now = () => new Date(now);
    window.calls = [];
    window.push = (o) => { el.hass = { ...el._hass, states: { ...el._hass.states, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { ...el._hass.states[k], state: v }])) } }; };
    el.hass = { states: st, themes: { darkMode: dark }, services: { script: { gaeste_rueckruf: {}, gaeste_notfall: {}, gaeste_info: {} } }, callService: async (...a) => { window.calls.push(a); }, callApi: async (m, path) => { const id = path.split(/[/?]/)[1]; if (!cals[id]) throw new Error('404'); return cals[id]; } };
    document.body.appendChild(el);
  }, { cfg: CONFIG, st, now: s.now.getTime(), dark: s.dark, cals: s.cals });
  await page.waitForTimeout(200);
  for (const c of s.click) { await page.click(c); await page.waitForTimeout(60); }
  return { ctx, page };
};
await Promise.all(shots.map(async (s) => {
  const { ctx, page } = await open(s);
  const cut = await page.evaluate(() => [...document.querySelector('ha-guest-card').shadowRoot.querySelectorAll('.c:not(.haus),.kat,.nrs,.rows,.tile,.btn,.li,.kt b,.nr em,.dlg,.gr,.t b,.an strong,.n112 strong,.pop,.pin')].filter((e) => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 1).map((e) => `${e.className || e.tagName} ${e.scrollWidth}/${e.clientWidth} ${e.scrollHeight}/${e.clientHeight} ${e.textContent.trim().slice(0, 40)}`));
  if (cut.length) console.log(s.name, 'abgeschnitten:', cut);
  await page.screenshot({ path: `${dir}/${s.name}.png` });
  await ctx.close();
}));

if (process.env.OUT && dir !== 'docs') {
  const calls = (page) => page.evaluate(() => window.calls.splice(0));
  // Besuch: schalten, Rückruf, Notfall abbrechen und senden, gehen
  let { ctx, page } = await open(S('bedienung'));
  await page.click('.pin[data-i="0"]');
  await page.click('.pin[data-i="2"]');
  assert.deepEqual(await calls(page), [['homeassistant', 'turn_off', { entity_id: ['light.terrasse'] }], ['cover', 'close_cover', { entity_id: ['cover.kueche'] }]]);
  await page.click('[data-act=dusk]');
  assert.ok(!(await calls(page))[0][2].entity_id.includes('cover.gaestezimmer'));
  await page.click('[data-act=auto]');
  assert.deepEqual(await calls(page), [['input_boolean', 'turn_on', { entity_id: 'input_boolean.rollo_automatik_gaestezimmer' }]]);
  await page.click('[data-act=callback][data-i=tom]');
  assert.deepEqual(await calls(page), [['script', 'gaeste_rueckruf', { person: 'tom', text: 'Oma und Opa bitten um Rückruf' }]]);
  await page.click('[data-act=nf]');
  await page.click('[data-act=alarm]');
  await page.click('[data-act=alarmstop]');
  await page.waitForTimeout(5300);
  assert.deepEqual(await calls(page), []);
  await page.click('[data-act=alarm]');
  await page.evaluate(() => document.querySelector('ha-guest-card').remove()); // Panel wechselt die Ansicht
  await page.waitForTimeout(5300);
  assert.equal((await calls(page))[0][1], 'gaeste_notfall');
  await ctx.close();
  // Gast ohne Rechte: nichts schaltbar, kein Rückruf, keine Türöffnung
  ({ ctx, page } = await open(S('ohne', { over: { 'input_text.gaeste_daten': { state: '{"n":["Gast"],"m":"b","r":""}' } } })));
  assert.equal(await page.locator('.pin:not([disabled]):not(.me)').count(), 0);
  assert.equal(await page.locator('[data-act=callback]').count(), 0);
  await page.click('[data-act=door]');
  assert.equal(await page.locator('[data-hold]').count() + await page.locator('[data-act=talk]').count(), 0);
  await page.click('[data-act=close] >> nth=0');
  await page.click('[data-act=leave]');
  assert.deepEqual(await calls(page), []);
  await page.click('[data-act=leave]');
  await page.waitForTimeout(100);
  assert.deepEqual((await calls(page)).map((c) => c[1]), ['gaeste_info', 'turn_off']);
  assert.equal(await page.evaluate(() => location.pathname), '/dashboard-monitor/start');
  await ctx.close();
  // Tür nur nach einer Sekunde Halten
  ({ ctx, page } = await open(S('tuer', { over: { 'input_text.gaeste_daten': { state: '{"n":["Oma"],"m":"b","r":"t"}' } }, click: ['[data-act=door]', '[data-hold]'] })));
  assert.deepEqual(await calls(page), []);
  await page.hover('[data-hold]');
  await page.mouse.down();
  await page.waitForTimeout(1150);
  await page.mouse.up();
  assert.deepEqual(await calls(page), [['button', 'press', { entity_id: 'button.haustuer_oeffnen' }]]);
  await ctx.close();
  // Nachtsicht: im Dunkeln von selbst, beim Sprechen nicht noch einmal, per Knopf jederzeit; tagsüber nur per Knopf
  const NIGHT = ['button', 'press', { entity_id: 'button.haustuer_nachtsicht' }];
  const RIGHTS = { 'input_text.gaeste_daten': { state: '{"n":["Oma"],"m":"b","r":"lrst"}' } };
  const DARK = { state: 'below_horizon', attributes: { elevation: -30, azimuth: 10 } };
  ({ ctx, page } = await open(S('nacht', { over: { ...RIGHTS, 'sun.sun': DARK }, click: ['[data-act=door]'] })));
  assert.deepEqual(await calls(page), [NIGHT]);
  assert.match(await page.textContent('[data-act=night]'), /Nachtsicht an/);
  await page.click('[data-act=talk]');
  assert.deepEqual(await calls(page), []);
  await page.click('[data-act=night]');
  assert.deepEqual(await calls(page), [NIGHT]);
  // Nach Ablauf erneuert, solange das Fenster offen ist, danach nicht mehr
  await page.evaluate(() => { const el = document.querySelector('ha-guest-card'); el._nightAt = Date.now() - 174800; el._nightShow(); });
  await page.waitForTimeout(500);
  assert.equal((await calls(page)).length, 1);
  await page.evaluate(() => { const el = document.querySelector('ha-guest-card'); el._nightAt = Date.now() - 174800; el._nightShow(); });
  await page.click('[data-act=close] >> nth=0');
  await page.waitForTimeout(500);
  assert.equal((await calls(page)).length, 0);
  await ctx.close();
  ({ ctx, page } = await open(S('tag', { over: { ...RIGHTS, 'sun.sun': { state: 'above_horizon', attributes: { elevation: 12, azimuth: 200 } } }, click: ['[data-act=door]'] })));
  assert.deepEqual(await calls(page), []);
  await page.click('[data-act=night]');
  assert.deepEqual(await calls(page), [NIGHT]);
  await ctx.close();
  ({ ctx, page } = await open(S('weg', { over: { ...RIGHTS, 'sun.sun': DARK, 'button.haustuer_nachtsicht': { state: 'unavailable' } }, click: ['[data-act=door]'] })));
  assert.deepEqual(await calls(page), []);
  assert.equal(await page.locator('[data-act=night]').count(), 0);
  await ctx.close();
  // PIN falsch und richtig, beenden
  ({ ctx, page } = await open(S('pin', { click: ['[data-act=lock]', ...'1111'.split('').map((n) => `[data-n="${n}"]`)] })));
  assert.equal(await page.locator('[data-act=endmode]').count(), 0);
  for (const n of '2580') await page.click(`[data-n="${n}"]`);
  await page.click('[data-act=edit]');
  await page.waitForTimeout(60);
  assert.equal(await page.locator('[data-act=guest].on').count(), 2);
  await page.click('[data-act=start]');
  await page.waitForTimeout(100);
  assert.deepEqual((await calls(page)).map((c) => c[2].value || c[2].datetime || c[1]), ['{"n":["Oma","Opa"],"m":"b","r":"lrs"}', '2027-01-13 10:00:00', 'turn_off', 'turn_on']);
  await ctx.close();
  // Einschalten für die Babysitterin, Schalter kommt zuletzt
  ({ ctx, page } = await open(S('start', { over: OFF, click: ['[data-act=guest][data-i="2"]', '[data-act=right][data-k=t]', '[data-act=start]'] })));
  await page.waitForTimeout(100);
  const c = await calls(page);
  assert.equal(c[0][2].value, '{"n":["Mia"],"m":"k","r":"lrst"}');
  assert.equal(c[1][2].datetime, '2027-01-12 23:00:00');
  assert.deepEqual(c.at(-1), ['input_boolean', 'turn_on', { entity_id: 'input_boolean.gaeste_modus' }]);
  assert.match(await page.locator('.head').innerText(), /Hallo Mia/);
  await ctx.close();
  // Abend: abhaken, Abschnitt fertig, nächster kommt
  ({ ctx, page } = await open(S('abend', { now: EVENING, over: { ...MIA, 'input_text.gaeste_haken': { state: '2027-01-12|E0,1.0' } } })));
  await page.click('[data-key="1.1"]');
  await page.waitForTimeout(50);
  assert.equal((await calls(page))[0][2].value, '2027-01-12|E0,1.0,1.1');
  await page.click('[data-act=stage]');
  await page.waitForTimeout(50);
  assert.deepEqual((await calls(page)).map((x) => x[2].value || x[2].text), ['2027-01-12|E0,E1', 'Mia: Ben schläft']);
  assert.match(await page.locator('.jz').innerText(), /Lea ins Bett/);
  await ctx.close();
  console.log('Bedienung ok');
}
await browser.close();
