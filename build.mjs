// Fügt src/qr.js, src/logic.js, src/guard.js und src/card.js zu einer einzigen Datei ohne Abhängigkeiten zusammen.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

/** Modul in eine Funktion packen, die alles Exportierte zurückgibt. */
const wrap = (file) => {
  const names = [];
  const code = readFileSync(`src/${file}.js`, 'utf8').replace(/^export (const|function) (\w+)/gm, (_, kind, name) => { names.push(name); return `${kind} ${name}`; });
  if (/^(import|export) /m.test(code)) throw new Error(`Unerwarteter import/export in ${file}.js`);
  return `const mod_${file} = (() => {\n${code}\nreturn { ${names.join(', ')} };\n})();\n`;
};
const card = readFileSync('src/card.js', 'utf8').replace(/^import (\{[\s\S]*?\}) from '\.\/(\w+)\.js';\n/gm, (_, what, file) => `const ${what.replace(/\s+/g, ' ')} = mod_${file};\n`);
if (/^import /m.test(card)) throw new Error('Unerwarteter import in card.js');

mkdirSync('dist', { recursive: true });
writeFileSync('dist/ha-guest-card.js', `/* ha-guest-card – erzeugt aus src/, nicht von Hand ändern */\n(() => {\n${wrap('qr')}${wrap('logic')}${wrap('guard')}${card}\n})();\n`);
console.log('dist/ha-guest-card.js geschrieben');
