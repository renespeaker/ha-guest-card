// Sperre am Panel im echten Browser, mit einer kleinen Nachbildung von Home Assistant: node test/guard.mjs [bild.png]
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { CONFIG, NOW, MIA, CALENDARS, states } from './fixture.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const code = readFileSync('dist/ha-guest-card.js', 'utf8');
const GAST = '/dashboard-monitor/gaeste'; const WETTER = '/dashboard-monitor/wetter'; const KAMERA = '/dashboard-monitor/cam'; const START = CONFIG.home_path;
const browser = await chromium.launch();

async function start({ path = GAST, on = true, config = CONFIG, platform = 'Linux aarch64', ctx, clock = false, gone = false } = {}) {
  const c = ctx || await browser.newContext({ viewport: { width: 1280, height: 1024 }, timezoneId: 'Europe/Berlin', locale: 'de-DE' });
  const page = await c.newPage();
  page.on('pageerror', (e) => { console.log('Fehler:', e.message); process.exitCode = 1; });
  await page.addInitScript((p) => Object.defineProperty(navigator, 'platform', { get: () => p }), platform);
  await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><body style="margin:0"><home-assistant></home-assistant></body>' }));
  await page.goto(`http://ha.local${path}`);
  await page.evaluate(({ cfg, st, now, cals, GAST: G, clock: wc, gone: weg }) => {
    const ha = document.querySelector('home-assistant');
    ha.attachShadow({ mode: 'open' }).innerHTML = '<home-assistant-main><div id="menu" style="height:56px;background:#ccc">Menü</div><div id="view"></div></home-assistant-main><ha-more-info-dialog>Dialog</ha-more-info-dialog>';
    window.calls = [];
    ha.hass = { states: st, themes: {}, services: { script: { gaeste_info: {}, gaeste_notfall: {}, gaeste_rueckruf: {} } }, callApi: async (m, p) => cals[p.split(/[/?]/)[1]] || [], callService: async (d, s, data) => { window.calls.push(s); if (d === 'input_boolean') window.set({ [data.entity_id]: s === 'turn_on' ? 'on' : 'off' }); } };
    window.set = (o) => { ha.hass = { ...ha.hass, states: { ...ha.hass.states, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { ...ha.hass.states[k], entity_id: k, attributes: {}, state: v }])) } }; const el = window.inview(); if (el) el.hass = ha.hass; };
    window.inview = () => ha.shadowRoot.querySelector('ha-guest-card');
    window.go = (p) => { history.pushState(null, '', p); window.dispatchEvent(new CustomEvent('location-changed')); };
    window.view = () => {
      const v = ha.shadowRoot.getElementById('view');
      v.replaceChildren();
      if (location.pathname !== G || weg) return;
      const el = document.createElement('ha-guest-card'); el._now = () => new Date(now); el.setConfig(JSON.parse(JSON.stringify(cfg))); v.append(el); el.hass = ha.hass;
    };
    window.addEventListener('location-changed', window.view);
    if (wc) window.__haLockclock = { locked: false, lock() { this.locked = true; } };
  }, { cfg: config, st: states({ ...MIA, 'input_boolean.gaeste_modus': { state: on ? 'on' : 'off' }, 'image.klingel': { state: '2027-01-12T10:00:00+00:00' } }, NOW), now: NOW.getTime(), cals: CALENDARS, GAST, clock, gone });
  await page.addScriptTag({ content: code });
  await page.evaluate(() => window.view());
  await page.waitForTimeout(700);
  const layer = page.locator('#ha-guest-guard');
  return { ctx: c, page, layer, locked: () => layer.count().then(Boolean), path: () => page.evaluate(() => location.pathname), wait: () => page.waitForTimeout(600), set: (o) => page.evaluate((x) => window.set(x), o), go: (p) => page.evaluate((x) => window.go(x), p) };
}

// An: Vollbild über dem Menü, Dialoge weg, andere Ansichten nicht erreichbar
let p = await start();
assert.ok(await p.locked());
assert.deepEqual(await p.layer.locator('ha-guest-card').boundingBox(), { x: 0, y: 0, width: 1280, height: 1024 });
assert.equal(await p.page.evaluate(() => document.elementFromPoint(300, 20).closest('#ha-guest-guard') !== null), true, 'Menüband verdeckt');
assert.equal(await p.page.evaluate(() => { const r = document.querySelector('home-assistant').shadowRoot; return r.querySelector('ha-more-info-dialog').style.display + r.querySelector('home-assistant-main').hasAttribute('inert'); }), 'nonetrue');
await p.go(WETTER); await p.wait(); assert.equal(await p.path(), GAST); assert.ok(await p.locked());
if (process.argv[2]) await p.page.screenshot({ path: process.argv[2] });
// Gespeichert wird nichts Geheimes
const stored = await p.page.evaluate(() => JSON.stringify({ ...localStorage }));
assert.doesNotMatch(stored, /2580|willkommen|0171/);
// Falsche PIN öffnet nicht, die richtige beendet und führt zur Startansicht
await p.layer.locator('[data-act=lock]').click();
for (const n of '1111') await p.layer.locator(`[data-n="${n}"]`).click();
await p.wait(); assert.ok(await p.locked());
for (const n of '2580') await p.layer.locator(`[data-n="${n}"]`).click();
await p.layer.locator('[data-act=endmode]').click();
await p.wait(); assert.equal(await p.locked(), false); assert.equal(await p.path(), START);
assert.equal(await p.page.evaluate(() => { const r = document.querySelector('home-assistant').shadowRoot; return r.querySelector('ha-more-info-dialog').style.display + r.querySelector('home-assistant-main').hasAttribute('inert'); }), 'false');
await p.go(WETTER); await p.wait(); assert.equal(await p.path(), WETTER, 'danach ist alles frei');
// Vom Handy eingeschaltet, während das Panel woanders steht; HA-Neustart löst nicht; vom Handy beendet
await p.set({ 'input_boolean.gaeste_modus': 'on' }); await p.wait(); assert.ok(await p.locked());
await p.set({ 'input_boolean.gaeste_modus': 'unavailable' }); await p.wait(); assert.ok(await p.locked());
// Neuladen auf einer anderen Ansicht
const q = await start({ ctx: p.ctx, path: WETTER }); await q.wait(); assert.ok(await q.locked()); assert.equal(await q.path(), GAST); assert.equal(await q.layer.locator('ha-guest-card').count(), 1);
await q.set({ 'input_boolean.gaeste_modus': 'off' }); await q.wait(); assert.equal(await q.locked(), false);
await p.ctx.close();

// Klingel: Sprung zur Kamera-Ansicht wird zurückgeholt, die Tür erscheint in der Gäste-Karte mit den Rechten des Gastes
p = await start();
await p.page.evaluate((k) => localStorage.setItem('ha-cam-card.ringnav', JSON.stringify({ entity: 'image.klingel', path: k })), KAMERA);
await p.wait(); assert.equal(await p.layer.locator('.cam').count(), 0);
await p.go(KAMERA); await p.set({ 'image.klingel': '2027-01-12T15:10:00+00:00' }); await p.wait();
assert.equal(await p.path(), GAST); assert.match(await p.layer.locator('.cam h2').textContent(), /Es klingelt/); assert.equal(await p.layer.locator('[data-hold]').count(), 0);
await p.layer.locator('[data-act=close]').first().click();
await p.layer.locator('[data-act=nf]').first().click(); await p.set({ 'image.klingel': '2027-01-12T15:11:00+00:00' }); await p.wait();
assert.equal(await p.layer.locator('.cam').count(), 0, 'der Notfall geht vor'); assert.match(await p.layer.locator('.toast').textContent(), /klingelt/);
await p.ctx.close();

// „Ich gehe jetzt“ sperrt mit der Wortuhr
p = await start({ clock: true, config: CONFIG });
await p.set({ 'input_text.gaeste_daten': '{"n":["Oma"],"m":"b","r":"lrs"}' }); await p.wait();
await p.layer.locator('[data-act=leave]').click(); await p.layer.locator('[data-act=leave]').click(); await p.wait();
assert.equal(await p.page.evaluate(() => window.__haLockclock.locked), true); assert.equal(await p.locked(), false); assert.equal(await p.path(), START);
await p.ctx.close();

// Kein Panel, abgeschaltet, Modus aus: nichts verdeckt
for (const o of [{ platform: 'MacIntel' }, { config: { ...CONFIG, lock: 'never' } }, { on: false }]) { p = await start(o); assert.equal(await p.locked(), false); await p.go(WETTER); await p.wait(); assert.equal(await p.path(), WETTER); await p.ctx.close(); }

// Einschalten an der Karte selbst verdeckt das Menü sofort
p = await start({ on: false }); await p.page.locator('[data-act=guest]').nth(2).click(); await p.page.locator('[data-act=start]').click(); await p.wait(); assert.ok(await p.locked());
// Ansicht gelöscht: nach 30 Sekunden gibt die Sperre das Panel frei
const r = await start({ ctx: p.ctx, gone: true }); assert.ok(await r.locked()); await r.page.waitForTimeout(30500); assert.equal(await r.locked(), false);
await browser.close();
console.log('Sperre ok');
