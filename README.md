# Gäste-Karte fürs Wall Panel

Eine Seite für alle, die nicht jeden Tag da sind: Oma und Opa, die Babysitterin oder einfach ein Gast.
Das Panel zeigt dann nur noch, was Besuch braucht. Ausgelegt auf 1280 × 1024, hell und dunkel, kleinere und größere Flächen werden passend skaliert.

![Besuch](docs/vorschau.png)

| Kinder ins Bett bringen | Notfall |
|---|---|
| ![Abend](docs/vorschau-abend.png) | ![Notfall](docs/vorschau-notfall.png) |
| **Wo finde ich …?** | **Einschalten** |
| ![Wo finde ich](docs/vorschau-wo.png) | ![Einschalten](docs/vorschau-start.png) |

Alle Bilder zeigen ein ausgedachtes Haus mit ausgedachten Namen und Nummern.

## Was sie kann

- **Einschalten:** wer kommt, zu Besuch oder zum Aufpassen, bis wann, was erlaubt ist. Mehrere Namen zugleich gehen. Jeder Name kann Voreinstellungen haben.
- **Haus:** Rollos und Licht im Hausbild antippen. Dazu „Es blendet“ und „Es wird dunkel“ mit einem Tipp.
- **Rollo-Automatik Gästezimmer:** ausschalten, wenn das Fenster nachts auf Kipp stehen soll.
- **Wo finde ich …?:** ein Katalog, jeder Eintrag ist im Haus markiert, auf Wunsch mit Weg.
- **Aufpassen:** nachmittags der Tagesplan, abends Schritt für Schritt ins Bett, zum Abhaken.
- **Notfall:** 112, 110, Giftnotruf und eigene Nummern mit QR-Code zum Wählen, dazu die Adresse und was man am Telefon sagt. Ein Knopf schickt eine laute Mitteilung an die Eltern.
- **Um Rückruf bitten:** Mitteilung mit Antwortknöpfen, die Antwort steht danach am Panel.
- **Wer ist da?:** Kamera an der Haustür, sprechen und Tür öffnen (eine Sekunde halten) nur, wenn erlaubt. Mit Nachtsicht (`door.night`): Im Dunkeln geht das Infrarotlicht beim Öffnen von selbst an, dazu gibt es einen Knopf.
- **Ende:** nach Uhrzeit, über „Ich gehe jetzt“ oder mit der PIN hinter dem Schloss.

## Einbauen

1. HACS → ⋮ → Benutzerdefinierte Repositories → dieses Repo, Typ „Dashboard“ → herunterladen, Browser neu laden.
2. [`examples/paket.yaml`](examples/paket.yaml) nach `packages/` kopieren, die eigenen Handys eintragen, Home Assistant neu starten. Es legt die Helfer, die Mitteilungen und das automatische Ende an.
3. Neue Ansicht anlegen und [`examples/wandpanel.yaml`](examples/wandpanel.yaml) in ihren YAML-Editor einfügen. Die Karte ist direkt der Ansichtstyp. Danach die eigenen Werte eintragen.

Ohne die Helfer läuft die Karte nicht, sie sagt dann, welcher fehlt.

## Gut zu wissen

- **PIN und WLAN-Passwort stehen in der Dashboard-YAML.** Wer sich in Home Assistant anmelden kann, kann sie lesen. Darum ein Gäste-WLAN eintragen.
- **Am Wandpanel bleibt nur die Gäste-Karte offen,** solange der Gäste-Modus an ist: im Vollbild über Menüband, Seitenleiste und allen Ansichten, auch nach dem Neuladen. Als Panel zählt ein Linux-Rechner (z. B. Raspberry Pi), Handys und Laptops nicht. Zurück geht es mit der PIN hinter dem Schloss oder indem man `input_boolean.gaeste_modus` am Handy ausschaltet.
- **Es klingelt:** Mit `ha-cam-card` (oder `door.bell`) öffnet sich das Bild der Haustür in der Gäste-Karte, mit den Rechten des Gastes.
- **Nach „Ich gehe jetzt“** sperrt sich das Panel mit der Wortuhr, wenn `ha-lockclock-card` eingerichtet ist.
- **Das ist ein Schutz vor neugierigen Fingern,** keine Sicherung von Home Assistant selbst.
- **Die Mitteilungen brauchen Internet und die Companion-App.** Der Notfall-Knopf ersetzt keinen Notruf: erst 112, dann der Knopf.
- **Kritische Mitteilungen** (laut trotz „Nicht stören“) muss man auf dem iPhone in der App einmal erlauben.
- **Notrufnummern bitte selbst prüfen** und ab und zu wiederholen. Die Beispiele sind keine echten Nummern.
- **Sprechen** geht nur mit der HACS-Karte „WebRTC Camera“, einem Mikrofon am Panel und HTTPS.

## Einstellungen

Telefonnummern, PIN und Uhrzeiten immer in Anführungszeichen, sonst macht YAML daraus Zahlen.

| Schlüssel | Bedeutung |
|---|---|
| `guests` | `name`, dazu `kids: true` (passt auf), `until` (Vorschlag für das Ende), `automatic: false` (Rollo-Automatik aus), `anonymous: true` (Begrüßung ohne Namen) |
| `until` | Auswahl für das Ende: `"20:00"`, `"morgen 10:00"`, `offen` |
| `parents` | `id`, `name`, `role`, `phone`, `answer` (Helfer für die Antwort). Ohne `phone` kein QR-Code |
| `pin` | Ziffern für Ändern und Beenden. Ohne PIN öffnet das Schloss gleich das Menü |
| `lock` | `panel` (Vorgabe: nur das Wandpanel bleibt in der Gäste-Karte), `always` (jedes Gerät), `never` |
| `home_path` | Ansicht, zu der es nach dem Ende geht |
| `floors` | `name`, `level` (Höhe in m), `rooms` (`name`, `from`, `to`), `here` („Du bist hier“, grünes Schild), `here_name`, `prefix` („Treppe hoch“), `picture` (`box`, `day`, `evening`, `night`, `seasons`), `shift` (Bild nach oben schieben, px) |
| `view`, `center` | Drehung und Neigung des Hauses, Drehpunkt in Metern, passend zum Bild |
| `pins` | `entity` (eine oder Liste: Rollo, Licht, Schalter), `name`, `pos: [x, y]`, `z`, `floor` |
| `glare`, `dusk` | „Es blendet“ (`covers`, `position`) und „Es wird dunkel“ (`covers`, `lights`), jeweils `text` |
| `guest_room` | `name`, `title`, `cover`, `automatic` (Helfer), `close_time` (Uhrzeit oder Helfer) |
| `evening_light` | Licht, das abends beim Aufpassen statt „Es blendet“ erscheint |
| `door` | `camera` oder `stream` (go2rtc), `talk`, `open` (Taste, Schalter oder Schloss), `night` (Taste für das Infrarotlicht, z. B. einer DoorBird; geht nach rund 3 Minuten von selbst aus und wird im Dunkeln erneuert, solange das Fenster offen ist), `bell` (Klingel, nur nötig ohne `ha-cam-card`) |
| `catalog` | `name`, `room`, `floor`, `pos`, `z`, `icon`, `hint`, `way` (Punkte des Wegs), `quick` (kurzer Text für „Gut zu wissen“) |
| `kids` | `evening_from`, `plan` (`time`, `text`, `days`, `hint`, `calendar`, `free`, `closed`), `evening` (`title`, `time`, `steps`, `done`, `notify`) |
| `emergency` | `address`, `address_short`, `poison` (`number`, `name`, `text`), `numbers` (`name`, `text`, `number`, `icon`) |
| `wifi` | `ssid`, `password` für den WLAN-Code |
| `theme`, `height` | `light`, `dark` oder `auto`; feste Höhe, sonst füllt die Karte die Ansicht |
| `entities`, `scripts` | andere Namen für die Helfer und Skripte aus dem Paket |

**Tagesplan nach Kalender:** Mit `calendar` (Stundenplan) gilt ein Punkt nur an Tagen mit Unterricht. `time: end` nimmt das Ende der letzten Stunde, `time: start` den Beginn der ersten.
An Tagen ohne Unterricht steht dort der Text aus `free`, ohne `free` entfällt der Punkt. `closed` nennt einen Kalender, dessen ganztägige Termine wie „Schließtag“ oder „Ferien“ den Punkt genauso durch `free` ersetzen oder ausblenden.

Maße in Metern, x von links nach rechts, y von hinten nach vorn. Ohne `picture` zeichnet die Karte das Haus aus den Räumen.
Symbole: `aid`, `bolt`, `box`, `car`, `cup`, `door`, `drop`, `food`, `heart`, `okc`, `phone`, `wc`.

## Entwickeln

```bash
npm run build                                  # src/ → dist/
npm test                                       # Logik
node test/example.mjs                          # examples/wandpanel.yaml aus dem Beispielhaus
NODE_PATH=$(npm root -g) node test/preview.mjs # docs/vorschau*.png, mit OUT=ordner auch der Bedientest
NODE_PATH=$(npm root -g) node test/guard.mjs   # Sperre am Panel im Browser
```
