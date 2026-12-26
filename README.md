# GeoCheck – ioBroker-Adapter V0.2.6

> [!WARNING]
> **Nur für Komfortautomationen – niemals für Alarmanlagen, Zutrittssteuerung oder sicherheitskritische Zwecke.** UNKNOWN bedeutet unklar, nicht abwesend.

GeoCheck verarbeitet die lokal auf dem Smartphone ermittelte Anwesenheit über Telegram. Der Adapter verwaltet die Bewohner, Einladungen und Verschlüsselung, stellt die Datenpunkte für Automationen bereit und zeigt kompakte Bewohnerkarten mit 24-/48-h-Historie. V0.2.6 empfohlen mit der [Android-App V3.0.1](https://github.com/peoples0815/GeoCheck). **Breaking Change: Alte V1-/V2-Registrierungen und persönliche Telegram-Benutzernachrichten werden nicht mehr unterstützt.** Bereits eingerichtete V3-Sendebots bleiben unverändert aktiv.

> [!IMPORTANT]
> Seit V0.2.2 werden alte Registrierungen deaktiviert. Ihr Status wird UNKNOWN, der Datenpunkt available wird false. Bewohner, Datenpunktpfade, bisherige Bilder und die vorhandene 48-Stunden-Historie bleiben erhalten. Vor dem Update einen ioBroker-Backup erstellen. Eine Neu-Registrierung mit V3 ist nur für alte Bewohner erforderlich.

## Voraussetzungen und Installation

- ioBroker, Admin ab 7.8.20, js-controller ab 5, Node.js ab 20.
- Internetzugang zu Telegram; keine öffentliche Portfreigabe, kein MQTT, kein separater Telegram-Adapter.
- Ein Telegram-Empfangsbot. Den Token ausschließlich im GeoCheck-Adapter hinterlegen.
- Installieren bzw. aktualisieren über die [GeoCheck-Adapter-Repository-URL](https://github.com/peoples0815/ioBroker.geocheck) im ioBroker-Admin. Bei einem privaten Repository sind entsprechend berechtigter Zugriff und die bisher verwendete Installationsmethode nötig.
- Vor einer Aktualisierung: ioBroker-Backup einschließlich Instanzdaten. Nicht deinstallieren, damit die verschlüsselten Bewohnerdaten erhalten bleiben. Bei veralteter Admin-Oberfläche `iob upload geocheck` ausführen und Admin neu laden.

## Android-App herunterladen und aktualisieren

Unter **Instanzen → GeoCheck → Android-App** findest du den dauerhaften Download-QR-Code mit GeoCheck-Logo. Mit der normalen Smartphone-Kamera scannen oder **APK herunterladen** wählen. Die Adresse bleibt auch bei neuen Versionen identisch:

https://github.com/peoples0815/GeoCheck/releases/latest/download/GeoCheck.apk

Der Download setzt ein veröffentlichtes, zugängliches GitHub-Release mit der Datei `GeoCheck.apk` voraus. Bei privater Repository ist eine berechtigte GitHub-Anmeldung nötig. Test-APKs aus GitHub Actions sind noch keine veröffentlichten Releases. **Release / Änderungen** zeigt die jeweilige Versionshistorie. Die Versionsanzeige wird erst beim Öffnen des Reiters abgerufen, erfolgreiche Antworten maximal einmal pro Tag pro laufender Adapterinstanz; bei Netzwerkfehlern frühestens nach einer Stunde erneut. Der Download-QR ist auch ohne laufenden Adapter nutzbar und fordert keine zusätzlichen Datenpunkte an.

Beim Update die bestehende App nicht deinstallieren; eine mit demselben Schlüssel signierte, kompatible APK mit höherem Versionscode darüber installieren. Die persönliche Registrierung bleibt bestehen.

Der öffentliche Download-QR enthält ausschließlich den Download-Link. Einladungs- und Bot-Erstellungs-QR werden ebenfalls lokal erzeugt, mit hoher Fehlerkorrektur und einem kleinen GeoCheck-Logo, sofern genügend Platz vorhanden ist. Die persönlichen Einladungen weiterhin nur direkt an den jeweiligen Bewohner geben.

![Öffentlicher GeoCheck-Download-QR](admin/geocheck-download.png)

## Telegram einrichten

1. Als Administrator in [@BotFather](https://t.me/BotFather) mit `/newbot` einmalig Empfangsbot erstellen oder bisherigen GeoCheck-Bot verwenden.
2. Token unter **Instanzen → geocheck.0 → Einstellungen** eintragen. Kein zweiter Adapter darf diesen Bot abfragen.
3. Empfangsbot in der Telegram-App des Administrators öffnen und einmal **Start** drücken. Im privaten Chat mit dem Empfangsbot `/id` senden. Er antwortet mit der eigenen numerischen Telegram-ID (nicht dem @Benutzernamen). Diese ID manuell in den Adaptereinstellungen hinterlegen. Die Abfrage selbst erteilt keine Berechtigung und legt keinen Bewohner an. Falls eine falsche Administrator-ID gespeichert wurde, zunächst das Feld in ioBroker leeren und speichern. Ohne ID steht nur der bisherige QR-/Link-Ablauf zur Verfügung.
4. Heimatposition in den allgemeinen ioBroker-Systemeinstellungen hinterlegen; der Adapter liest diese automatisch.
5. Radien und optional die Heim-WLANs (eine SSID pro Zeile) festlegen.
6. Speichern, Adapter starten, **Gespeicherte Einstellungen testen**. Die offizielle Telegram Bot API aktiviert Bot-zu-Bot-Modus und Bot-Verwaltung.

## Radien

Alle Abstände beziehen sich auf die Heimatposition, sind in ganzen Metern einzutragen und müssen streng aufsteigen. Der Heimradius beträgt mindestens 50 m mit mindestens einem hinterlegten Heim-WLAN, ansonsten mindestens 100 m. Bestehende Werte werden nicht automatisch verändert. Ein QR-Code mit Heimradius unter 100 m benötigt GeoCheck V3.0.1; V3.0.0 bleibt für bereits eingerichtete Bewohner kompatibel. Die App V3.0.1 nutzt an den Radiusgrenzen eine Hysterese statt einer normalen UNKNOWN-Zone. Nahbereich: NEARBY zwischen Heim- und Nahradius; äußerer Radius: RETURNING bei erkannter Annäherung, sonst AWAY. Bei unbrauchbaren oder zu alten Daten bleibt UNKNOWN möglich. Werte für bereits registrierte Geräte müssen in deren App angepasst werden.


## Bewohner hinzufügen und freigeben

1. Tab **Bewohner → Bewohner hinzufügen**. Namen eingeben, z. B. MaxMustermann, und **Sendebot vorbereiten** anklicken. Ein deaktivierter Altbewohner erhält stattdessen **Neue Einladung**.
2. Bei hinterlegter Administrator-ID verschickt GeoCheck automatisch eine Nachricht direkt in den privaten Telegram-Chat des Empfangsbots. Dort die Schaltfläche **Sendebot erstellen – Name** wählen und die Erstellung bestätigen. Den vorgeschlagenen Bot-Benutzernamen unverändert lassen. Der Browser muss nicht geöffnet werden.
3. Der Adapter erkennt den neuen Bot, übernimmt seinen Token und aktiviert die Bot-zu-Bot-Kommunikation. Im offenen ioBroker-Dialog wird der Status alle fünf Sekunden geprüft: Anfrage zugestellt → Bot erkannt / Übernahme läuft → GeoCheck-QR bereit. Nach erfolgreicher Übernahme erhält der Administrator zusätzlich eine Telegram-Nachricht. **GeoCheck-QR anzeigen** anklicken. Wenn die Übernahme fehlschlägt, **Übernahme erneut versuchen** wählen, keinen zweiten Bot erstellen. Bei fehlender Zustellung zuerst Start und Administrator-ID prüfen, dann nach mindestens 30 Sekunden erneut senden oder **Alternative: QR-Code / Link** verwenden.
4. Falls Telegram die automatische Erstellung nicht ermöglicht, bei BotFather einen separaten Sendebot manuell anlegen und über **Sendebot-Token zuordnen** im Bewohner-Menü hinterlegen. Keine gemeinsame Wiederverwendung des Empfangsbot-Tokens.
5. Bewohner scannt den persönlichen QR-Code in GeoCheck V3.0.1. QR-Codes enthalten vertrauliche Zugangs- und Verschlüsselungsdaten, sind 15 Minuten gültig und nicht zur öffentlichen Weitergabe gedacht.
6. Bewohner startet den Verbindungstest. Im Adapter erscheint **Freigabe ausstehend**. Bot-ID kontrollieren, **Freigeben** anklicken und bestätigen.
7. Die verschlüsselte Rückantwort erlaubt das Abschließen der App-Einrichtung. App-Überwachung starten. Keine persönliche Telegram-Anmeldung auf dem Smartphone erforderlich.

> [!IMPORTANT]
> **Im Normalfall nur ein QR-Code:** Die Bot-Erstellung erfolgt im Telegram-Chat des Administrators. Erst der persönliche Einrichtungs-QR wird mit GeoCheck gescannt. Falls die direkte Anfrage nicht möglich ist, den alternativen Erstellungs-QR mit der normalen Smartphone-Kamera des Administrators scannen oder den Link in Telegram öffnen. Beide Codes nicht öffentlich teilen.

Telegram-Funktionen siehe [Bot API](https://core.telegram.org/bots/api). Die direkte Telegram-Schaltfläche verwendet die offizielle Bot API für verwaltete Bots. Die tatsächliche Ladezeit beim Bestätigen hängt weiterhin von Telegram ab. Bitte den neuen Ablauf und die laufende Anwesenheitsübertragung zunächst mit einem Testbewohner in der eigenen Installation prüfen.

## Bewohner verwalten

- **Sperren / Freigeben:** Empfang vorübergehend unterbinden bzw. wieder aktivieren.
- **Neu registrieren:** neue Sendebot-Zuordnung, neue persönliche Verschlüsselungsdaten und neuer QR-Code. Historie, Datenpunktpfad und bisheriges Profilbild bleiben erhalten. Die alte Registrierung wird ungültig.
- **Widerrufen:** bisherige Registrierung und Schlüssel ungültig machen. Bei verwalteten Bots wird nach Möglichkeit auch der Telegram-Token erneuert; bei manuell zugeordneten Bots den Token zusätzlich über BotFather widerrufen.
- **Löschen:** Bewohner und dessen Datenpunkte einschließlich Historie löschen.
- **Standardverwaltung:** native Geräteverwaltung als Rückfall.

## Bewohnerkarten

![GeoCheck Bewohnerkarten](docs/screenshots/geocheck-bewohnerkarten.png)

Die vorhandene Designvorschau zeigt das weiterhin verwendete kompakte Kartendesign aus V0.1.8. In der aktuellen Oberfläche kommen direkte Sendebot-Erstellung im Telegram-Chat, Statusanzeige, Erstellungs-QR als Alternative, Link-Kopierfunktion und der Hinweis auf die notwendige V3-Neuregistrierung bei Alteinträgen hinzu.

## Umstieg bestehender Bewohner

1. IoBroker-Backup einschließlich Instanzdaten erstellen. Adapter V0.2.6 aktualisieren, nicht deinstallieren.
2. Alle alten persönlichen Benutzerregistrierungen werden automatisch deaktiviert. Aktive Alteinträge erscheinen als **V3-Neuregistrierung erforderlich**. Alte Schlüssel und Einladungen werden ungültig. Status UNKNOWN und available false bedeuten unklar, nicht abwesend.
3. Bereits angelegte V3-Sendebots und freigegebene V3-Registrierungen funktionieren weiter. Sie benötigen keine neue Einladung.
4. Bei einem alten Bewohner **Neue Einladung** wählen und die zuvor beschriebene Einrichtung mit Sendebot und persönlichem QR ausführen. GeoCheck V3.0.1 als signiertes APK-Update installieren, QR-Code übernehmen und erneut freigeben.
5. Namen, Historie, Profilbild und Datenpunktpfade bleiben erhalten. Bei einer ausdrücklichen Löschung des Bewohners werden sie dagegen entfernt.

Es besteht keine Abwärtskompatibilität zu V1-/V2-Skripten oder persönlichen Telegram-Benutzersitzungen. Ein Downgrade stellt die entfernten Schlüssel nicht wieder her; dafür wäre ein entsprechendes vorheriges Backup notwendig.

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

1. GeoCheck auf 0.2.6 aktualisieren. Falls nötig `iob upload geocheck` ausführen.
2. VIS-Editor neu öffnen. Voraussetzung ist eine VIS-Version mit Unterstützung für ioBroker-Webkomponenten (VIS-1 ab 1.6.1, VIS-2 mit Unterstützung für `common.webComponents`).
3. In der Widget-Auswahl unter **webcomponents / Web components** nach **GeoCheck Bewohnerkarte** suchen.
4. Als Historien-Datenpunkt z. B. `geocheck.0.residents.MaxMustermann.history` auswählen.
5. Zeitraum 24 oder 48 Stunden, optional eigenen Anzeigenamen und Sichtbarkeit der Telegram-ID einstellen.
6. Karte in der VIS platzieren und die Größe anpassen.

Das Widget zeigt Profilbild, Namen, Empfang, Anwesenheit, available, last_seen (lokale Browserzeit), Quelle, Registrierung, optional verkürzte Telegram-ID und farbige Zeitleiste mit exakten Segmenten. Die übrigen Werte des Bewohnereintrags werden aus dem gewählten Historien-Datenpunkt-Pfad abgeleitet. Die Karte liest fünf vorhandene Bewohnerzustände, das Kanalobjekt sowie die bereits vorhandene Instanzanzeige alive. Die Zeitachse wird lokal jede Minute erneuert; dafür fragt das Widget keine Daten beim Server ab. Verwaltungsaktionen wie Sperren, Widerrufen, Löschen und Neu-Registrieren bleiben ausschließlich im Adapter-Admin.

Hinweis: Die Widget-Integration setzt aktuelle VIS-Versionen voraus. Ältere Installationen ohne Webkomponenten-Unterstützung können weiterhin sämtliche GeoCheck-Datenpunkte verwenden. Für die Visualisierung und Bots gelten weiterhin die jeweiligen ioBroker-Zugriffsrechte. Auf öffentlich sichtbaren VIS-Ansichten empfiehlt es sich, die Telegram-ID auszublenden.


## Verbindungsprobleme

- 409: anderer Adapter oder Webhook fragt den Bot ab. Nur GeoCheck darf ihn empfangen.
- Alter Dialog statt Bot-Erstellungs-QR: Adapterversion kontrollieren, bei Bedarf `iob upload geocheck` ausführen und Admin im Browser mit Strg+F5 neu laden.
- Telegram lädt lange oder öffnet den Browser: Link kopieren, in Telegram bei Gespeicherte Nachrichten öffnen. Bei der Bestätigung den Status im Adapter prüfen. Bereits erkannte Bots nicht erneut erstellen.
- Bot-Erstellung ausstehend: vorgeschlagenen Namen beibehalten, Telegram-ID des Administrators kontrollieren. Alternativ separaten Token manuell zuordnen.
- **V3-Neuregistrierung erforderlich:** alte persönliche Telegram-Registrierung wurde deaktiviert. Neue Einladung für GeoCheck V3 erstellen.
- QR-Code abgelaufen: neu registrieren.
- Keine App-Rückantwort: beide Bots müssen Bot-zu-Bot aktiviert haben; Freigabe, Bot-ID und Internet prüfen. Alte V2-QR-Codes sind nicht mit der V3-App kompatibel.
- Keine aktuellen Meldungen: App-Standortberechtigung, Akku-Einstellungen, Hintergrunddienst und WLAN prüfen; nach dem konfigurierten Statusablauf wird UNKNOWN gesetzt.

## Datenschutz

Individuelle AES-256-GCM-Schlüssel, registrierte Bot-IDs und Zeitstempelprüfung. Die verschlüsselten Bewohnerdaten werden in den Instanzdaten gespeichert. Telegram sieht Metadaten; ioBroker speichert berechtigten Nutzern zugängliche Statuswechsel und kleine Profilbilder. QR-Einladungen nur direkt an die zugehörigen Bewohner weitergeben. Der Adapter ignoriert unregistrierte oder nicht authentifizierbare Chats. Personen müssen über die Auswertung informiert sein.

## Versionshistorie
| Adapter | App | Änderungen |
|---|---|---|
| **0.2.6** | **3.0.1 (3.0.0 für bestehende V3-Registrierungen)** | Permanenter APK-Download-QR mit Logo, eigener Android-App-Reiter, zwischengespeicherte GitHub-Release-Information, lokale gebrandete Einladungs-QR-Codes. |
| 0.2.5 | 3.0.1 (3.0.0 für bestehende V3-Registrierungen) | Ganze Meter, Mindestheimradius 50 m mit Heim-WLAN / 100 m ohne, Prüfung im Admin und für QR-Einladungen. |
| 0.2.4 | 3.0.0 ausschließlich V3 | Korrektur der Telegram-Dienstanzeige, getrennte Datenbank- und Telegram-Verbindungszustände, Debug-Empfangsdiagnose und eigene Telegram-ID per /id. |
| 0.2.3 | 3.0.0 ausschließlich V3 | Direkte Telegram-Erstellungsanfrage, Fortschrittsanzeige, Bereitschaftsmeldung, QR-Alternative und erneute Übernahme ohne neuen Bot. |
| 0.2.2 | 3.0.0 ausschließlich V3 | Breaking Change: alte Benutzerregistrierungen gesperrt, alte Schlüssel verworfen, Datenpunkte und Historie erhalten; bereits registrierte V3-Sendebots unverändert. |
| 0.2.1 | 3.0.0 | QR-Code für Bot-Erstellung, direkter Telegram-Link, Kopierfunktion auch auf lokalem HTTP, Statusprüfung im Dialog. |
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

Ältere Versionen in der Tabelle sind nur zur Dokumentation der bisherigen Entwicklung aufgeführt; sie sind für die aktuelle Anbindung nicht freigegeben.

Entwickler: peoples0815. Testbereitstellung; Lizenz für öffentliche Weitergabe noch nicht festgelegt. Keine kommerzielle Nutzungserlaubnis erteilt.
