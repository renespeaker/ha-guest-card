// Solange der Gäste-Modus an ist, zeigt das Wandpanel nur die Gäste-Karte: im Vollbild über Menüband, Seitenleiste
// und allen Ansichten. Läuft, sobald die Karte geladen ist, also auch auf anderen Ansichten und nach dem Neuladen.

const KEY = 'ha-guest-card.view'; // { path, entity, lock }, bewusst ohne PIN, Nummern und WLAN
const RING_NAV = 'ha-cam-card.ringnav'; // ha-cam-card merkt sich hier die Klingel
const LAYER = 2147481000; // unter der Wortuhr (…2000), dem Eilband (…3000) und der Nacht-Ebene (…3647)
const PATIENCE = 30000; // so lange darf die Gäste-Ansicht zum Laden brauchen
const BAD = ['unavailable', 'unknown', '', undefined, null];

/** Gesperrt wird nur das Panel: ein Linux-Rechner wie der Raspberry Pi, kein Handy und kein Laptop. */
export function isPanel(lock, nav) {
  if (lock === 'never' || lock === false) return false;
  return lock === 'always' || (/linux/i.test((nav && nav.platform) || '') && !/android/i.test((nav && nav.userAgent) || ''));
}

export function startGuard(win) {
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
