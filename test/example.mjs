// Schreibt examples/wandpanel.yaml aus dem ausgedachten Haus: node test/example.mjs
import { writeFileSync } from 'node:fs';
import { CONFIG } from './fixture.mjs';
import { toYaml } from './yaml.mjs';

const head = `# Beispiel: Gäste-Ansicht fürs Wall Panel (1280 × 1024), Karte direkt als Ansichtstyp. Haus, Namen und Nummern sind ausgedacht.
# Einfügen: Ansicht bearbeiten → ⋮ → In YAML bearbeiten. Dazu gehört das Paket examples/paket.yaml.
# Maße in Metern: x von links nach rechts, y von hinten nach vorn (nicht „y:“ schreiben, HA macht daraus 'true').
# Telefonnummern, PIN und Uhrzeiten immer in Anführungszeichen. Alle Schlüssel stehen in der README.
`;
writeFileSync('examples/wandpanel.yaml', `${head}${toYaml({ type: 'custom:ha-guest-card', title: 'Gäste', path: 'gaeste', icon: 'mdi:account-heart', ...CONFIG, cards: [] }).replace(/^\n/, '')}\n`);
console.log('examples/wandpanel.yaml geschrieben');
