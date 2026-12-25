# GeoCheck – ioBroker-Adapter

**Testversion 0.1.8 · kompatibel mit GeoCheck Android 2.0.0–2.0.3; Profilbild-Synchronisierung ab 2.0.2**  
Entwickler: peoples0815

GeoCheck erkennt auf dem Smartphone, ob ein Bewohner zu Hause, in der Nähe, auf dem Heimweg, abwesend oder unbekannt ist. Die App wertet GPS und ausgewählte Heim-WLANs lokal aus. Der Adapter empfängt die verschlüsselten Statusmeldungen direkt vom Telegram-Bot. Keine GPS-Koordinaten werden als laufende Meldung übertragen. ioBroker muss nicht aus dem Internet erreichbar sein.

> [!WARNING]
> **NUR FÜR KOMFORTAUTOMATIONEN – NICHT FÜR SICHERHEITSRELEVANTE ANWENDUNGEN!**
>
> GeoCheck nicht für Alarmanlagen, Zutrittskontrollen, Personenschutz oder Notrufsysteme verwenden. Messungen und Übertragungen können ausfallen, verspätet sein oder ungenau sein. UNKNOWN bedeutet nicht, dass eine Person abwesend ist.

## Voraussetzungen
- ioBroker mit Node.js 20 oder neuer, js-controller 5 oder neuer und Admin 7.8.20 oder neuer (nativer Geräte-Manager, Protokoll v3).
- Ausgehender HTTPS-Internetzugang zu Telegram.
- Telegram-Konto und ein eigens für GeoCheck eingerichteter Bot.
- Android-App GeoCheck (Version 2.x) aus [GeoCheck](https://github.com/peoples0815/GeoCheck).
- Diese Testversion ist noch nicht im offiziellen ioBroker-Adapterverzeichnis.

## Installation
1. Falls ein alter GeoCheck-Bot von einer Telegram-Instanz abgefragt wird: diese dedizierte Instanz stoppen (andere Bots weiterlaufen lassen). Für parallele Tests einen zweiten, separaten Bot verwenden. Nicht zwei Empfänger gleichzeitig mit demselben Token betreiben.
2. Im ioBroker-Admin unter **Adapter** die Installation aus eigener URL wählen. URL: `https://github.com/peoples0815/ioBroker.geocheck` (sobald der Quellcode dort hochgeladen wurde).
3. Falls nötig eine Instanz unter **Instanzen** hinzufügen. Einstellungen öffnen.

## Update einer bestehenden Installation
1. ioBroker-Backup erstellen. Die bestehende Instanz nicht löschen.
2. Quellcode im vorhandenen GitHub-Repository vollständig aktualisieren, einschließlich `admin/jsonConfig.json`, `admin/custom`, `admin/webcomponents` und `lib`. Die alte HTML-Oberfläche (`admin/index_m.html`, `admin/geocheck-admin.js`, `admin/geocheck-admin.css`, `admin/words.js`) wird nicht mehr benötigt und kann im GitHub-Repository entfernt werden. Die Instanz verwendet jetzt native Admin-Komponenten.
3. Adapter erneut über dieselbe GitHub-URL installieren. Falls die Oberfläche nicht aktualisiert wird, auf dem ioBroker-Host `iobroker upload geocheck` ausführen und den Admin-Tab neu laden.
4. Instanz starten, Version 0.1.8 prüfen und den Reiter **Bewohner** öffnen. Bestehende verschlüsselte Registrierungen bleiben bei unverändertem Instanzdatenverzeichnis und Systemschlüssel erhalten. Bewohner aus einem früheren JavaScript-/Telegram-Skript müssen einmalig eingeladen werden. Eine bereits registrierte GeoCheck-App muss nicht neu eingerichtet werden.
5. Falls die neue Ansicht in deiner Admin-Version nicht geladen wird, nutze den Reiter **Standardverwaltung**; darin steht die bisherige native Geräteverwaltung zur Verfügung.

## Telegram einmalig einrichten
1. Im offiziellen Telegram-Client @BotFather öffnen und `/newbot` eingeben. Name und eindeutigen Bot-Benutzernamen vergeben.
2. Bot-Token kopieren und ausschließlich im GeoCheck-Adapter eingeben; niemals in GitHub oder die App eintragen. Bereits öffentlich geteilte Tokens widerrufen und erneuern.
3. Auf [my.telegram.org/apps](https://my.telegram.org/apps) mit dem eigenen Telegram-Konto eine Telegram-Anwendung registrieren. Die numerische API-ID und den API-Hash kopieren. Die App benötigt diese Daten für die persönliche TDLib-Anmeldung; sie werden über den QR-Code übernommen.
4. Im Adapter unter **Einstellungen** Token, API-ID, API-Hash, drei Radien (100 m oder größer, aufsteigend), ggf. WLAN-Namen (eine SSID pro Zeile) und Statusablauf einstellen. Die Heimatkoordinaten werden automatisch aus den allgemeinen ioBroker-Systemeinstellungen (Breitengrad, Längengrad) übernommen. Der Adapter zeigt die gelesenen Werte an. Fehlende, ungültige oder auf 0/0 stehende Systemkoordinaten verhindern das Erstellen einer Einladung.
5. Speichern und Adapter starten. Prüfen, ob `geocheck.0.info.connection` true wird. **Gespeicherte Einstellungen testen** anklicken. Ein Telegram-Bot kann nur einen aktiven Long-Polling-Empfänger haben; ein vorhandener Webhook verhindert die Abfrage.

## Entfernungsradien

Alle drei Werte sind Entfernungen in Metern **vom selben Heimatpunkt**, nicht die Breite der jeweiligen Zone. Sie müssen aufsteigend sein.

| Einstellung | Standard | Bedeutung bei verwertbarem GPS |
|---|---:|---|
| Heimradius – Zu Hause | 150 m | Innerhalb der Heimatzone: HOME. Ein verbundenes Heim-WLAN kann ebenfalls HOME ergeben, sofern GPS nicht eindeutig widerspricht. |
| Nahradius – In der Nähe | 1.000 m | Außerhalb des Heimradius bis zum Nahradius: NEARBY. |
| Äußerer Radius – Auf dem Heimweg | 10.000 m | Außerhalb des Nahradius bis zum äußeren Radius: RETURNING bei erkannter Annäherung an die Heimatposition; sonst AWAY. Außerhalb des äußeren Radius: AWAY. |

Bei Messunsicherheit oder fehlendem bzw. veraltetem Standort kann UNKNOWN entstehen. Der Heimradius beträgt mindestens 100 m; der äußere Radius maximal 100.000 m. Die App wertet die Zonen aus. Änderungen der Adapterwerte werden bei neuen Einladungen übernommen; bereits eingerichtete Smartphones müssen ihre lokal gespeicherten Radien bei gestoppter Überwachung selbst aktualisieren.

## Heimatposition

Breitengrad und Längengrad sind im Adapter nicht mehr separat editierbar. In den ioBroker-Systemeinstellungen den Standort überprüfen und speichern. GeoCheck liest die aktuellen Werte beim Öffnen der Standortanzeige, bei der Konfigurationsprüfung und beim Anlegen bzw. Anzeigen des QR-Codes. Bereits eingerichtete Smartphones übernehmen Standortänderungen nicht automatisch. Dort die Heimatposition bei gestoppter Überwachung ändern. Ein bestehender Bewohner bleibt beim Update registriert; eine neue Einladung ist nur für eine erneute Einrichtung bzw. Schlüsselrotation nötig.

## Bewohner hinzufügen und freigeben
1. Reiter **Bewohner** öffnen und **Bewohner hinzufügen** anklicken. Bewohnername eingeben, z. B. MaxMustermann (Buchstaben, Ziffern, _ und -, keine Leerzeichen).
2. Den Namensdialog bestätigen. Der persönliche QR-Code wird direkt in einem ioBroker-Dialog angezeigt. Der Code ist 15 Minuten gültig, nur persönlich zeigen. Er enthält Haushaltsdaten, API-Zugangsdaten und einen individuellen Geheimschlüssel. Nicht per öffentlichem Screenshot teilen.
3. Bewohner öffnet GeoCheck, bestätigt den Sicherheitshinweis, scannt den QR-Code, wählt ein Foto/Avatar und meldet das eigene Telegram-Konto an. Standort, Radien, WLAN und Berechtigungen bestätigen.
4. In der App den **Verbindungstest** starten. Der Adapter nimmt die Registrierungsanfrage entgegen, verarbeitet noch keine Statusmeldungen.
5. In der Bewohnerliste im Admin erscheint „Freigabe ausstehend“ und die verkürzte Telegram-ID. Die vollständige ID wird im Freigabedialog oder in den Details angezeigt. Bei bereits geöffneter Bewohnerkarte aktualisiert sich der Registrierungsstatus automatisch; ein manueller Seitenreload ist nicht nötig. In der kompakten Karte wird **Freigeben** im Drei-Punkte-Menü nach Eingang der Anfrage verfügbar. Der Anwesenheitsstatus ist mit dem vorhandenen ioBroker-Statusdatenpunkt verknüpft; Änderungen aus dem eigenen Verwaltungsdialog aktualisieren die Karten anschließend automatisch. ID mit dem Bewohner verifizieren und im Drei-Punkte-Menü seines Eintrags **Freigeben** auswählen.
6. GeoCheck 2.0.1 zeigt die verschlüsselte Empfangsbestätigung an und wartet bis zu fünf Minuten ab Testbeginn. Wenn diese Zeit abläuft, **Erneut testen**. Bei Erfolg Überwachung starten. Für Bewohner mit separatem Telegram-Konto einen eigenen QR-Code generieren.
7. Bei abgelaufenem Code neue Einladung erstellen; bei schon registriertem Bewohner ausdrücklich **Neu registrieren** verwenden.

## Bewohner verwalten
Unter **Bewohner** findest du die kompakte GeoCheck-Ansicht im nativen Admin. Die Karte ist 320 × 280 Pixel groß, mit 48-Pixel-Profilbild und farbigem Anwesenheitsstatus. Auf schmalen Bildschirmen wird umgebrochen. Die Verwaltung befindet sich im Drei-Punkte-Menü jeder Karte; die nativen Schaltflächen und Dialoge übernehmen das ioBroker-Theme.

![Designvorschau kompakte GeoCheck-Bewohnerkarten](docs/screenshots/geocheck-bewohnerkarten.png)

*Maßstabsgetreue Designvorschau mit Beispieldaten, keine Aufnahme einer laufenden ioBroker-Instanz.*

Die Ansicht aktualisiert sich bei Änderungen der vorhandenen Bewohnerobjekte und -datenpunkte automatisch. Ein zusätzlicher Abruf pro Minute bei geöffneter Ansicht dient als Rückfall. Bei Verbindungsverlust werden die Werte als nicht aktuell gekennzeichnet. Die **Standardverwaltung** bleibt als Rückfall für Admin-Versionen verfügbar, welche die neue Komponente nicht laden können.
- **Sperren:** Nachrichten werden abgewiesen, Status UNKNOWN. **Sperre aufheben:** erneute Statusmeldungen erlauben.
- **Widerrufen:** Schlüssel ungültig machen. Eine neue Einrichtung ist erforderlich.
- **Neu registrieren:** alten Schlüssel ungültig machen, neue Einladung ausstellen.
- **Löschen:** Registrierung und eigene Status-Datenpunkte entfernen. Bestehende Aliase/Automationen gegebenenfalls vorher ändern.
- Für Widerruf, Neu-Registrierung und Löschen erscheint ein Bestätigungsdialog.
- Alle Aktionen betreffen die in GeoCheck zugelassenen Nutzer, nicht die Telegram-Konten selbst. Fremde Nutzer können den Bot anschreiben, ihre nicht zutreffend verschlüsselten Nachrichten werden jedoch ignoriert.

## Bewohnerstatus auf einen Blick

Die Karten zeigen Profilbild (falls bereits synchronisiert), Bewohnernamen, Empfang (Online, Offline, noch keine Meldung oder kein Empfang), Registrierungsstatus, Anwesenheitsstatus, Quelle und letzte gültige Meldung in lokaler Browserzeit im deutschen Format. Die Telegram-ID ist in der Karte verkürzt und unter **⋮ → Details / Historie** vollständig sichtbar. Die Zeitachse kann unabhängig je Karte auf 24 oder 48 Stunden eingestellt werden. Die Empfangsanzeige berücksichtigt die letzte akzeptierte Statusmeldung und den konfigurierten Statusablauf. Auch eine frische UNKNOWN-Meldung bedeutet Online. Online ist kein direkter Test der Smartphone- oder Telegram-Verbindung und kein Beleg für Anwesenheit. Die fünf bestehenden Datenpunkte bleiben unverändert.

## Datenpunkte
Je angelegtem Bewohner entstehen fünf schreibgeschützte Datenpunkte:
| Datenpunkt unter `geocheck.0.residents.<Name>` | Inhalt |
|---|---|
| status | HOME / NEARBY / RETURNING / AWAY / UNKNOWN |
| available | true ausschließlich bei HOME; bei UNKNOWN false bedeutet nicht sicher abwesend |
| last_seen | Zeitpunkt der letzten akzeptierten Statusmeldung (UTC ISO) |
| source | GPS / WIFI / BOTH / NONE |
| history | JSON-Statuswechsel der letzten 48 Stunden, mit Baseline und UTC-Zeitstempeln (Unix ms) |

Nach standardmäßig 900 Sekunden ohne akzeptierte Nachricht wird der Status UNKNOWN. GPS und WLAN werden in der App ausgewertet. Für deine bestehenden Aliase wie `alias.0.Bewohner.MaxMustermann.AVAILABLE` und `last_seen` die neuen Datenpunkte als Ziel konfigurieren, statt doppelte Werte zu pflegen. Bei Abwesenheitslogik immer den Textstatus prüfen.

## Profilbild und 48-Stunden-Historie

Das auf dem Smartphone ausgewählte Profilbild wird ab App 2.0.2 automatisch nach erfolgreicher Bewohnerfreigabe synchronisiert. Die App informiert bei der Auswahl über die Übertragung, fordert aber keine zusätzliche Bestätigung an. Ein kleines zugeschnittenes JPEG (maximal 128 × 128 Pixel, maximal 2.100 Bytes; bei komplexen Bildern kleiner) wird verschlüsselt übertragen. Die Originaldatei bzw. ihre Metadaten verlassen das Smartphone nicht. ioBroker zeigt das Bild als Bewohner-Icon; das lokale ioBroker-Kanalobjekt enthält die kleine Bildkopie. Der Schlüssel verbleibt im verschlüsselten Registrierungsbestand. Nach erfolgreicher Quittierung werden unveränderte Bilder nicht erneut gesendet. Beim Widerruf, Löschen oder der Neu-Registrierung wird die bisherige Bildkopie entfernt.

Die Karte zeigt eine farbige, minutengenaue Zeitleiste auf Basis der tatsächlichen Statuswechsel der letzten 24 oder 48 Stunden. Unter **⋮ → Details / Historie** sind die letzten 20 Wechsel sichtbar. In der Standardverwaltung öffnet **Historie** weiterhin die Stundenübersicht. Die Zeitangaben der kompakten Ansicht verwenden die lokale Zeitzone des Browsers.

Die Aufzeichnung beginnt **mit Installation des neuen Adapters**. Frühere, nicht gespeicherte Zeiträume werden als „Keine Daten“ dargestellt. Nur Änderungen des Status (einschließlich UNKNOWN bei Ablauf) werden protokolliert, nicht GPS-Koordinaten oder jeder Heartbeat. Die Historie wird auf 48 Stunden und zusätzlich 2.048 Statuswechsel pro Bewohner begrenzt. Bei extrem vielen Wechseln fehlt die älteste Teilstrecke und wird als nicht aufgezeichnet dargestellt. Beim Neu-Registrieren oder Löschen wird die bisherige Historie entfernt. Die Daten im Historienobjekt sind für ioBroker-Berechtigte sichtbar; keine Historienadapter/SQL-Datenbank nötig.

Beispiel für den Datenpunkt history:

```json
{"version":1,"windowHours":48,"baseline":null,"truncated":false,"changes":[{"ts":1798155894804,"status":"HOME"},{"ts":1798159494804,"status":"AWAY"}]}
```

`baseline` ist der Zustand am Anfang des rollierenden 48-Stunden-Fensters, falls ein älterer Statuswechsel bekannt war; `null` bedeutet kein bekannter Ausgangswert. `truncated` weist auf den Schutz vor extrem häufigen Wechseln hin.

## GeoCheck-Bewohnerkarte in VIS-1 und VIS-2

Der Adapter bringt ein gemeinsames, schreibgeschütztes Widget im Format der nativen ioBroker-Webkomponenten mit. Es benötigt keine zusätzliche Adapterinstanz und keine eigene Verbindung; es verwendet die bereits vorhandene ioBroker-Verbindung.

1. GeoCheck auf 0.1.8 aktualisieren. Falls nötig `iob upload geocheck` ausführen.
2. VIS-Editor neu öffnen. Voraussetzung ist eine VIS-Version mit Unterstützung für ioBroker-Webkomponenten (VIS-1 ab 1.6.1, VIS-2 mit Unterstützung für `common.webComponents`).
3. In der Widget-Auswahl unter **webcomponents / Web components** nach **GeoCheck Bewohnerkarte** suchen.
4. Als Historien-Datenpunkt z. B. `geocheck.0.residents.MaxMustermann.history` auswählen.
5. Zeitraum 24 oder 48 Stunden, optional eigenen Anzeigenamen und Sichtbarkeit der Telegram-ID einstellen.
6. Karte in der VIS platzieren und die Größe anpassen.

Das Widget zeigt Profilbild, Namen, Empfang, Anwesenheit, available, last_seen (lokale Browserzeit), Quelle, Registrierung, optional verkürzte Telegram-ID und farbige Zeitleiste mit exakten Segmenten. Die übrigen Werte des Bewohnereintrags werden aus dem gewählten Historien-Datenpunkt-Pfad abgeleitet. Die Karte liest fünf vorhandene Bewohnerzustände, das Kanalobjekt sowie die bereits vorhandene Instanzanzeige alive. Die Zeitachse wird lokal jede Minute erneuert; dafür fragt das Widget keine Daten beim Server ab. Verwaltungsaktionen wie Sperren, Widerrufen, Löschen und Neu-Registrieren bleiben ausschließlich im Adapter-Admin.

Hinweis: Die Widget-Integration setzt aktuelle VIS-Versionen voraus. Ältere Installationen ohne Webkomponenten-Unterstützung können weiterhin sämtliche GeoCheck-Datenpunkte verwenden. Für die Visualisierung und Bots gelten weiterhin die jeweiligen ioBroker-Zugriffsrechte. Auf öffentlich sichtbaren VIS-Ansichten empfiehlt es sich, die Telegram-ID auszublenden.

## Verbindungsprobleme
- Bot erkannt, aber Empfang gestört: Der Token kann gültig sein, obwohl der Nachrichteneingang nicht funktioniert. Unter Einstellungen den Telegram-Empfang prüfen und bei Problemen ins ioBroker-Log schauen.
- HTTP 409: Einen weiteren Empfänger für denselben Bot oder einen aktiven Webhook ausschließen. Nur der GeoCheck-Adapter darf diesen Bot abfragen.
- HTTP 401/404: Token prüfen. Bei einem bereits offengelegten Token einen neuen bei BotFather erzeugen.
- HTTP 429: GeoCheck wartet automatisch gemäß Telegram-Angabe und versucht es erneut.
- Kein QR-Code: Die Fehlermeldung im Dialog beachten; zuerst die gespeicherten Telegram-API-Daten, Radien und zentralen Koordinaten prüfen. Ein Fehlschlag beim Erzeugen des QR-Codes legt keinen neuen Bewohner an.
- Einladungen und Bewohnerverwaltung setzen eine laufende GeoCheck-Instanz und das ioBroker-Administratorkonto voraus.

## Datenschutz und Grenzen
V2 nutzt je Bewohner einen zufälligen 256-Bit-Schlüssel (AES-GCM) plus Einmal-Einladung und Bindung an die freigegebene numerische Telegram-ID. Der Adapter verwahrt Schlüssel verschlüsselt in seinem Instanzdatenverzeichnis; Backups und der ioBroker-Systemschlüssel sind vertraulich. Telegram sieht Konto-/Bot-Metadaten und verschlüsselte Statusnachrichten, aber keinen Klartextstatus. Die App speichert den Schlüssel mit Android Keystore. Ein QR-Code ist ein Geheimnis. Eine kompromittierte App, ein kompromittierter ioBroker oder ein fotografierter Einladungscode können den Schutz beeinträchtigen. WLAN-SSID und GPS sind keine sicheren Identitätsnachweise.

## Versionshistorie
| Adapter | App | Änderungen |
|---|---|---|
| **0.1.8** | 2.0.0–2.0.3 | Kompakte Bewohnerkarten (320 × 280 Pixel), Live-Status, lokale Zeitangaben, Drei-Punkte-Menü, 24-/48-h-Historie, einheitliche VIS-Karte, native Standardverwaltung als Rückfall. |
| 0.1.7 | 2.0.0–2.0.2 | Automatisches verschlüsseltes Profilbild (App 2.0.2), 48-h-Statushistorie mit eigenem Datenpunkt und vollständige Bewohnerkarte als gemeinsames VIS-1/2-Webwidget. |
| 0.1.6 | 2.0.0–2.0.1 | Größere Bewohnerkarten mit Live-Empfang, Anwesenheit, available, Quelle und letzter Meldung; keine zusätzlichen Datenpunkte. |
| 0.1.5 | 2.0.0–2.0.1 | Live-Registrierungsstatus über vorhandenes Kanalobjekt, Freigabe ohne Neuladen, verschlüsselte Empfangsbestätigung und längere Wartezeit. |
| 0.1.4 | 2.0.0 | Native ioBroker-JSONConfig-Oberfläche, breitenabhängige Eingabefelder, integrierter Geräte-Manager, native Einladungs- und Bestätigungsdialoge. |
| 0.1.3 | 2.0.0 | Neue Bewohnerverwaltung mit automatischer Aktualisierung, direktem QR-Dialog, differenzierter Telegram-Diagnose und schnellerem Stopp. |
| 0.1.2 | 2.0.0 | Verständliche Radiusbezeichnungen und Beispiele der Entfernungszonen in der Adapteroberfläche und Anleitung. |
| 0.1.1 | 2.0.0 | Heimatposition aus ioBroker-Systemeinstellungen, automatisch auch im QR-Code; keine doppelte Eingabe. |
| 0.1.0 | 2.0.0 | Direkte Telegram-Anbindung, Bewohnerverwaltung, persönliche QR-Einladungen, AES-256-GCM, Verbindungsprüfung, Statusablauf und Datenpunkte |

Entwickler: peoples0815. Testbereitstellung; Lizenz für öffentliche Weitergabe noch nicht festgelegt. Keine kommerzielle Nutzungserlaubnis erteilt.
