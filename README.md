# GeoCheck – ioBroker-Adapter V0.2.1

> [!WARNING]
> **Nur für Komfortautomationen – niemals für Alarmanlagen, Zutrittssteuerung oder sicherheitskritische Zwecke.** UNKNOWN bedeutet unklar, nicht abwesend.

GeoCheck verarbeitet die lokal auf dem Smartphone ermittelte Anwesenheit über Telegram. Der Adapter verwaltet die Bewohner, Einladungen und Verschlüsselung, stellt die Datenpunkte für Automationen bereit und zeigt kompakte Bewohnerkarten mit 24-/48-h-Historie. V0.2.1 benötigt für neue Einladungen die [Android-App V3.0.0](https://github.com/peoples0815/GeoCheck). Alte bereits registrierte V2-Geräte können bis zur individuellen Umstellung weiter genutzt werden.

## Voraussetzungen und Installation

- ioBroker, Admin ab 7.8.20, js-controller ab 5, Node.js ab 20.
- Internetzugang zu Telegram; keine öffentliche Portfreigabe, kein MQTT, kein separater Telegram-Adapter.
- Ein Telegram-Empfangsbot. Den Token ausschließlich im GeoCheck-Adapter hinterlegen.
- Installieren bzw. aktualisieren über die GitHub-URL des eigenen Repositorys im ioBroker-Admin. Bei privater Repository sind entsprechend berechtigter Zugriff und die bisher verwendete Installationsmethode nötig.
- Vor einer Aktualisierung: ioBroker-Backup einschließlich Instanzdaten. Nicht deinstallieren, damit die verschlüsselten Bewohnerdaten erhalten bleiben. Bei veralteter Admin-Oberfläche `iob upload geocheck` ausführen und Admin neu laden.

## Telegram einrichten

1. Als Administrator in [@BotFather](https://t.me/BotFather) mit `/newbot` einmalig Empfangsbot erstellen oder bisherigen GeoCheck-Bot verwenden.
2. Token unter **Instanzen → geocheck.0 → Einstellungen** eintragen. Kein zweiter Adapter darf diesen Bot abfragen.
3. Optional Telegram-ID des Administrators hinterlegen, um die Übernahme automatisch erzeugter Bots zusätzlich an dieses Telegram-Konto zu binden.
4. Heimatposition in den allgemeinen ioBroker-Systemeinstellungen hinterlegen; der Adapter liest diese automatisch.
5. Radien und optional die Heim-WLANs (eine SSID pro Zeile) festlegen.
6. Speichern, Adapter starten, **Gespeicherte Einstellungen testen**. Die offizielle Telegram Bot API aktiviert Bot-zu-Bot-Modus und Bot-Verwaltung.

## Radien

Alle Abstände beziehen sich auf die Heimatposition. Heimradius (z. B. 150 m): HOME. Nahbereich (z. B. 1000 m): NEARBY zwischen Heim- und Nahradius. Äußerer Radius (z. B. 10000 m): RETURNING bei erkannter Annäherung, sonst AWAY; außerhalb AWAY. Gestörte oder zu alte Daten ergeben UNKNOWN. Die Radien müssen aufsteigen.

## Bewohner hinzufügen und freigeben

1. Tab **Bewohner → Bewohner hinzufügen**. Namen eingeben, z. B. MaxMustermann.
2. **Sendebot erstellen**: Der Adapter zeigt einen QR-Code für den Erstellungslink. Mit der normalen Smartphone-Kamera des Administrators scannen, in Telegram öffnen und bestätigen. Nicht mit GeoCheck scannen. Alternativ „Telegram öffnen“ oder „Link kopieren“ verwenden und den Link in Telegram unter Gespeicherte Nachrichten öffnen. Vorgeschlagenen Botnamen nicht ändern.
3. Sobald die Erstellungsmeldung eingetroffen ist, übernimmt der Adapter den Bot-Token und aktiviert den Bot-zu-Bot-Modus. Der Dialog prüft während der Erstellung alle fünf Sekunden den Status. Sobald der Sendebot erkannt wird, **GeoCheck-QR anzeigen** anklicken. Auch über die Bewohnerkarte ist dieser persönliche zweite QR-Code verfügbar.
4. Falls Telegram die automatische Erstellung nicht ermöglicht, bei BotFather einen separaten Sendebot manuell anlegen und über **Token manuell zuordnen** im Bewohner-Menü hinterlegen. Keine gemeinsame Wiederverwendung des Empfangsbot-Tokens.
5. Bewohner scannt den persönlichen QR-Code in GeoCheck V3.0.0. QR-Codes enthalten vertrauliche Zugangs- und Verschlüsselungsdaten, sind 15 Minuten gültig und nicht zur öffentlichen Weitergabe gedacht.
6. Bewohner startet den Verbindungstest. Im Adapter erscheint **Freigabe ausstehend**. Bot-ID kontrollieren, **Freigeben** anklicken und bestätigen.
7. Die verschlüsselte Rückantwort erlaubt das Abschließen der App-Einrichtung. App-Überwachung starten. Keine persönliche Telegram-Anmeldung auf dem Smartphone erforderlich.

Telegram-Funktionen siehe [Bot API](https://core.telegram.org/bots/api). Der neue Ablauf ist zunächst in der eigenen Installation mit einem einzelnen Testbewohner zu prüfen.

## Bewohner verwalten

- **Sperren / Freigeben:** Empfang vorübergehend unterbinden bzw. wieder aktivieren.
- **Neu registrieren:** neue Sendebot-Zuordnung, neue persönliche Verschlüsselungsdaten und neuer QR-Code. Historie, Datenpunktpfad und bisheriges Profilbild bleiben erhalten. Die alte Registrierung wird ungültig.
- **Widerrufen:** bisherige Registrierung und Schlüssel ungültig machen. Bei verwalteten Bots wird nach Möglichkeit auch der Telegram-Token erneuert; bei manuell zugeordneten Bots den Token zusätzlich über BotFather widerrufen.
- **Löschen:** Bewohner und dessen Datenpunkte einschließlich Historie löschen.
- **Standardverwaltung:** native Geräteverwaltung als Rückfall.

## Bewohnerkarten

![GeoCheck Bewohnerkarten](docs/screenshots/geocheck-bewohnerkarten.png)

Die Abbildung zeigt das weiterhin verwendete kompakte Kartendesign der V0.1.8. V0.2.0 ergänzt die Sendebot-Erstellung und Token-Zuordnung.

## Umstieg bestehender Bewohner

Adapter zuerst aktualisieren. Vorhandene V2-Bewohner können weiterhin mit ihrer bestehenden Registrierung senden, bis sie einzeln auf V3 umgestellt werden. Nach einem erfolgreichen Testbewohner bei jedem bestehenden Bewohner **Neu registrieren** verwenden, neuen Sendebot erstellen, APK als signiertes Update installieren, QR-Code übernehmen und erneut freigeben. Namen, Historie und Datenpunktpfade bleiben erhalten. Nicht vorab alle Bewohner neu registrieren.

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

Das auf dem Smartphone ausgewählte Profilbild wird ab App 2.0.2 automatisch nach erfolgreicher Bewohnerfreigabe synchronisiert. Die App informiert bei der Auswahl über die Übertragung, fordert aber keine zusätzliche Bestätigung an. Ein kleines zugeschnittenes JPEG (maximal 128 × 128 Pixel, maximal 2.100 Bytes; bei komplexen Bildern kleiner) wird verschlüsselt übertragen. Die Originaldatei bzw. ihre Metadaten verlassen das Smartphone nicht. ioBroker zeigt das Bild als Bewohner-Icon; das lokale ioBroker-Kanalobjekt enthält die kleine Bildkopie. Der Schlüssel verbleibt im verschlüsselten Registrierungsbestand. Nach erfolgreicher Quittierung werden unveränderte Bilder nicht erneut gesendet. Beim Widerruf oder Löschen wird die bisherige Bildkopie entfernt; bei einem V3-Umstieg bleibt sie zunächst erhalten.

Die Karte zeigt eine farbige, minutengenaue Zeitleiste auf Basis der tatsächlichen Statuswechsel der letzten 24 oder 48 Stunden. Unter **⋮ → Details / Historie** sind die letzten 20 Wechsel sichtbar. In der Standardverwaltung öffnet **Historie** weiterhin die Stundenübersicht. Die Zeitangaben der kompakten Ansicht verwenden die lokale Zeitzone des Browsers.

Die Aufzeichnung beginnt **mit Installation des neuen Adapters**. Frühere, nicht gespeicherte Zeiträume werden als „Keine Daten“ dargestellt. Nur Änderungen des Status (einschließlich UNKNOWN bei Ablauf) werden protokolliert, nicht GPS-Koordinaten oder jeder Heartbeat. Die Historie wird auf 48 Stunden und zusätzlich 2.048 Statuswechsel pro Bewohner begrenzt. Bei extrem vielen Wechseln fehlt die älteste Teilstrecke und wird als nicht aufgezeichnet dargestellt. Beim Neu-Registrieren bleibt die bisherige Historie erhalten; beim Löschen wird sie entfernt. Die Daten im Historienobjekt sind für ioBroker-Berechtigte sichtbar; keine Historienadapter/SQL-Datenbank nötig.

Beispiel für den Datenpunkt history:

```json
{"version":1,"windowHours":48,"baseline":null,"truncated":false,"changes":[{"ts":1798155894804,"status":"HOME"},{"ts":1798159494804,"status":"AWAY"}]}
```

`baseline` ist der Zustand am Anfang des rollierenden 48-Stunden-Fensters, falls ein älterer Statuswechsel bekannt war; `null` bedeutet kein bekannter Ausgangswert. `truncated` weist auf den Schutz vor extrem häufigen Wechseln hin.

## GeoCheck-Bewohnerkarte in VIS-1 und VIS-2

Der Adapter bringt ein gemeinsames, schreibgeschütztes Widget im Format der nativen ioBroker-Webkomponenten mit. Es benötigt keine zusätzliche Adapterinstanz und keine eigene Verbindung; es verwendet die bereits vorhandene ioBroker-Verbindung.

1. GeoCheck auf 0.2.1 aktualisieren. Falls nötig `iob upload geocheck` ausführen.
2. VIS-Editor neu öffnen. Voraussetzung ist eine VIS-Version mit Unterstützung für ioBroker-Webkomponenten (VIS-1 ab 1.6.1, VIS-2 mit Unterstützung für `common.webComponents`).
3. In der Widget-Auswahl unter **webcomponents / Web components** nach **GeoCheck Bewohnerkarte** suchen.
4. Als Historien-Datenpunkt z. B. `geocheck.0.residents.MaxMustermann.history` auswählen.
5. Zeitraum 24 oder 48 Stunden, optional eigenen Anzeigenamen und Sichtbarkeit der Telegram-ID einstellen.
6. Karte in der VIS platzieren und die Größe anpassen.

Das Widget zeigt Profilbild, Namen, Empfang, Anwesenheit, available, last_seen (lokale Browserzeit), Quelle, Registrierung, optional verkürzte Telegram-ID und farbige Zeitleiste mit exakten Segmenten. Die übrigen Werte des Bewohnereintrags werden aus dem gewählten Historien-Datenpunkt-Pfad abgeleitet. Die Karte liest fünf vorhandene Bewohnerzustände, das Kanalobjekt sowie die bereits vorhandene Instanzanzeige alive. Die Zeitachse wird lokal jede Minute erneuert; dafür fragt das Widget keine Daten beim Server ab. Verwaltungsaktionen wie Sperren, Widerrufen, Löschen und Neu-Registrieren bleiben ausschließlich im Adapter-Admin.

Hinweis: Die Widget-Integration setzt aktuelle VIS-Versionen voraus. Ältere Installationen ohne Webkomponenten-Unterstützung können weiterhin sämtliche GeoCheck-Datenpunkte verwenden. Für die Visualisierung und Bots gelten weiterhin die jeweiligen ioBroker-Zugriffsrechte. Auf öffentlich sichtbaren VIS-Ansichten empfiehlt es sich, die Telegram-ID auszublenden.


## Verbindungsprobleme

- 409: anderer Adapter oder Webhook fragt den Bot ab. Nur GeoCheck darf ihn empfangen.
- Bot-Erstellung ausstehend: Link bestätigen, vorgeschlagenen Namen beibehalten, Telegram-ID des Administrators kontrollieren. Alternativ separaten Token manuell zuordnen.
- QR-Code abgelaufen: neu registrieren.
- Keine App-Rückantwort: beide Bots müssen Bot-zu-Bot aktiviert haben; Freigabe, Bot-ID und Internet prüfen. Alte V2-QR-Codes sind nicht mit der V3-App kompatibel.
- Keine aktuellen Meldungen: App-Standortberechtigung, Akku-Einstellungen, Hintergrunddienst und WLAN prüfen; nach dem konfigurierten Statusablauf wird UNKNOWN gesetzt.

## Datenschutz

Individuelle AES-256-GCM-Schlüssel, registrierte Bot-IDs und Zeitstempelprüfung. Die verschlüsselten Bewohnerdaten werden in den Instanzdaten gespeichert. Telegram sieht Metadaten; ioBroker speichert berechtigten Nutzern zugängliche Statuswechsel und kleine Profilbilder. QR-Einladungen nur direkt an die zugehörigen Bewohner weitergeben. Der Adapter ignoriert unregistrierte oder nicht authentifizierbare Chats. Personen müssen über die Auswertung informiert sein.

## Versionshistorie
| Adapter | App | Änderungen |
|---|---|---|
| **0.2.1** | **3.0.0** | QR-Code für Bot-Erstellung, direkter Telegram-Link, Kopierfunktion auch auf lokalem HTTP, Statusprüfung im Dialog. |
| 0.2.0 | 3.0.0 | Bot-zu-Bot, verwaltete oder manuell zugeordnete Sendebots, persönliche V3-QR-Einrichtung ohne Benutzeranmeldung, bisherige Bewohnerhistorie beim Umstieg erhalten. |
| 0.1.8 | 2.0.0–2.0.5 | Kompakte Bewohnerkarten (320 × 280 Pixel), Live-Status, lokale Zeitangaben, Drei-Punkte-Menü, 24-/48-h-Historie, einheitliche VIS-Karte, native Standardverwaltung als Rückfall. |
| 0.1.7 | 2.0.0–2.0.2 | Automatisches verschlüsseltes Profilbild (App 2.0.2), 48-h-Statushistorie mit eigenem Datenpunkt und vollständige Bewohnerkarte als gemeinsames VIS-1/2-Webwidget. |
| 0.1.6 | 2.0.0–2.0.1 | Größere Bewohnerkarten mit Live-Empfang, Anwesenheit, available, Quelle und letzter Meldung; keine zusätzlichen Datenpunkte. |
| 0.1.5 | 2.0.0–2.0.1 | Live-Registrierungsstatus über vorhandenes Kanalobjekt, Freigabe ohne Neuladen, verschlüsselte Empfangsbestätigung und längere Wartezeit. |
| 0.1.4 | 2.0.0 | Native ioBroker-JSONConfig-Oberfläche, breitenabhängige Eingabefelder, integrierter Geräte-Manager, native Einladungs- und Bestätigungsdialoge. |
| 0.1.3 | 2.0.0 | Neue Bewohnerverwaltung mit automatischer Aktualisierung, direktem QR-Dialog, differenzierter Telegram-Diagnose und schnellerem Stopp. |
| 0.1.2 | 2.0.0 | Verständliche Radiusbezeichnungen und Beispiele der Entfernungszonen in der Adapteroberfläche und Anleitung. |
| 0.1.1 | 2.0.0 | Heimatposition aus ioBroker-Systemeinstellungen, automatisch auch im QR-Code; keine doppelte Eingabe. |
| 0.1.0 | 2.0.0 | Direkte Telegram-Anbindung, Bewohnerverwaltung, persönliche QR-Einladungen, AES-256-GCM, Verbindungsprüfung, Statusablauf und Datenpunkte |

Entwickler: peoples0815. Testbereitstellung; Lizenz für öffentliche Weitergabe noch nicht festgelegt. Keine kommerzielle Nutzungserlaubnis erteilt.
