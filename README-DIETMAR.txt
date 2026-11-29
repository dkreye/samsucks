SamSUCKS auf Samsung Q60T (GQ43Q60TGUXZG, 2020, Tizen 5.5)
============================================================

Plex-Client für den Fernseher (ersetzt nur die Plex-App am TV;
Plex-Server und -Konto bleiben gleich).
Quelle: https://github.com/rfaile313/samsucks

Ordner:   ~/samsucks   (Windows: \\wsl.localhost\Ubuntu\home\dietmar\samsucks)
TV:       192.168.178.65   (Port 26101)
PC:       192.168.178.133  (Windows-WLAN-IP)


INSTALLATION
------------

Auch neu installieren, z. B. nach einem Firmware-Update.

1. Am TV Developer Mode prüfen/einschalten:
   Home -> Apps -> auf der Fernbedienung 1 2 3 4 5 eingeben
   -> Developer mode: On, Host-IP 192.168.178.133 -> OK
   -> TV neu starten (Power gedrückt halten).

2. In WSL:
     cd ~/samsucks
     ./scripts/deploy55.sh

   Passwortabfrage: Passwort steht in .env (TIZEN_CERT_PASSWORD)
   und wird vom Skript angezeigt.
   "Save author password" immer mit N beantworten!

NICHT scripts/deploy.sh verwenden – das Original setzt Tizen 6.5
voraus und läuft unter WSL nicht durch.

Konfiguration in .env (Vorlage: .env.example):
  TV_IP                 IP des Fernsehers
  TV_SDB_PORT           Port, Vorgabe 26101
  TIZEN_CERT_PASSWORD   Passwort des Zertifikats
Den Plex-Server meldet man in der App an (Code auf plex.tv/link).

Voraussetzungen (außerhalb dieses Ordners):
  ~/tizen-studio            Tizen-Tools (neu: ./scripts/setup.sh)
  ~/tizen-studio-data       Zertifikat + Profil "samsucks"
  ~/esbuild                 wird von deploy55.sh bei Bedarf geladen
  C:\Users\User\.wslconfig  [wsl2]
                            networkingMode=mirrored

Wichtige Dateien:
  .env
  ~/tizen-studio-data/keystore/author/samsucks.p12

Updates installiert der TV nur mit demselben Zertifikat. Bei einem
neuen Zertifikat die App vorher am TV deinstallieren.


FEHLERSUCHE
-----------

- Paketieren schlägt fehl ("An error has occurred"):
    grep ERROR ~/tizen-studio-data/cli/logs/cli.log | tail -2
  "Invalid password" -> wurde "Save author password" mit Y beantwortet?
  deploy55.sh einfach erneut ausführen.
- TV nicht erreichbar:
    ~/tizen-studio/tools/sdb connect 192.168.178.65
  Developer Mode an? TV neu gestartet? WSL im Mirrored-Modus?
    wslinfo --networking-mode   -> mirrored
    hostname -I                 -> 192.168.178.133
- install failed[118, -19]: required_version zu hoch oder Zertifikat.

Was deploy55.sh anpasst:
- required_version in config.xml von 6.5 auf 5.5
- bündelt alle ES-Module mit esbuild zu js/bundle.js (Tizen 5.5
  kann Module unter file:// nicht laden), Ziel chrome69
- setzt die Passwörter in ~/tizen-studio-data/profile/profiles.xml
  auf Klartext (die .pwd-Dateien kann die Tizen-CLI unter WSL
  nicht lesen)


ANPASSUNGEN IM FORK
-------------------

Start und Benutzer
- Bei jedem Start "Who's watching?": Auswahl des Plex-Home-Benutzers,
  PIN-Eingabe bei geschützten Benutzern (Pfeiltasten oder Ziffern).
  Ohne Home-Benutzer entfällt die Auswahl.
- Settings: "User" -> Switch (Benutzer wechseln), "Plex account" ->
  Sign out (Konto abmelden).

Startseite
- Menüleiste: Search vorne, Start auf Home; "Filme" und "Serien" als
  erste Bibliotheken; Eintrag "Playlists", wenn es welche gibt.
- Fanart im Kopfbereich mit weichen Rändern (auch auf dem Q60T).
- Edition in der Infozeile (fett).

Bibliothek
- Die smarten Sammlungen stehen als eigener Block vor den Einträgen
  (A–Z, Kopfzeile "N smart collections · M movies").
- Sammlungen öffnen ein Raster ihres Inhalts in Sammlungsreihenfolge;
  ▶ spielt ab dem gewählten Eintrag, auf der Kachel ab Anfang.
  Kachel/Infozeile zeigen "N items" statt Jahr.

Detailseite
- Cover rechts oben (bei Folgen das der Serie).
- Abgeschnittene Zusammenfassung: ▲ von den Knöpfen, OK zeigt sie
  ganz als Overlay (▲▼ blättern, OK/Zurück schließt).
- Titelmelodie (Plex-Theme) beim ersten Öffnen, leise, blendet beim
  Verlassen aus; Lautstärke unter Settings -> "Theme music"
  (Off / 15 / 30 / 50 / 75 / 100 %).
- Reihen unter den Knöpfen, in dieser Reihenfolge:
  1. Editions: alle Fassungen des Films (Standard zuerst).
  2. Cast (mit Rolle) und Crew (Regie, Drehbuch, Produktion; eine
     Kachel pro Person). OK öffnet die Titel der Person aus allen
     Film- und Serienbibliotheken, neueste zuerst.
  3. Je manuelle Sammlung eine Reihe, Überschrift "Titel <Bibliothek>".
     Sortierung: eigene Größe, dann Größe der gleichnamigen Sammlungen
     anderer Bibliotheken, dann längerer Name, dann alphabetisch.
     Dahinter jeweils die gleichnamigen Sammlungen der anderen
     Bibliotheken (alphabetisch nach Bibliothek). Ausgeblendet wird
     eine Sammlung, die nur den Film selbst oder genau seine
     Editionen enthält.

Playlists
- Raster aller Video-Playlists, je Playlist ein Raster ihrer Einträge.
  ▶ spielt die Playlist ab dem gewählten Eintrag; "Up next" geht zum
  nächsten Eintrag, egal ob Film oder Folge.

Sonstiges
- Film-Kacheln zeigen die Edition unter dem Titel.
- Eigenes App-Icon (my-icon.png), Deployment für Tizen 5.5
  (scripts/deploy55.sh, siehe oben).
