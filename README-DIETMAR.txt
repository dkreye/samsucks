SamSUCKS auf Samsung Q60T (GQ43Q60TGUXZG, 2020, Tizen 5.5)
============================================================

Plex-Client für den Fernseher (ersetzt nur die Plex-App am TV;
Plex-Server und -Konto bleiben gleich).
Quelle: https://github.com/rfaile313/samsucks

Ordner:   ~/samsucks   (Windows: \\wsl.localhost\Ubuntu\home\dietmar\samsucks)
TV:       192.168.178.65   (Port 26101)
PC:       192.168.178.133  (Windows-WLAN-IP)


NEU INSTALLIEREN (z. B. nach Firmware-Update)
---------------------------------------------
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


WAS deploy55.sh ANPASST
-----------------------
- required_version in config.xml von 6.5 auf 5.5
- bündelt alle ES-Module mit esbuild zu js/bundle.js (Tizen 5.5
  kann Module unter file:// nicht laden), Ziel chrome69
- setzt die Passwörter in ~/tizen-studio-data/profile/profiles.xml
  auf Klartext (die .pwd-Dateien kann die Tizen-CLI unter WSL
  nicht lesen)


VORAUSSETZUNGEN (außerhalb dieses Ordners)
------------------------------------------
~/tizen-studio            Tizen-Tools (neu: ./scripts/setup.sh)
~/tizen-studio-data       Zertifikat + Profil "samsucks"
~/esbuild                 wird von deploy55.sh bei Bedarf geladen
C:\Users\User\.wslconfig  [wsl2]
                          networkingMode=mirrored


SICHERN
-------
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
