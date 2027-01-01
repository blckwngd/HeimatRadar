#!/usr/bin/env bash
# Ajna + HeimatRadar — Installation auf einem frischen Linux-Server (Debian/Ubuntu).
# Ajna ist das Fundament (Datenbank, Konten, Rechte), HeimatRadar die Anwendung
# darauf. Flohmärkte werden danach im Browser angelegt.
#
#   curl -fsSL https://raw.githubusercontent.com/blckwngd/HeimatRadar/main/install.sh | sudo bash
#
# Was passiert:
#   1. Node.js 22, Caddy (Webserver mit automatischem HTTPS), git, unzip
#   2. Systemnutzer „heimatradar“, Code nach /opt/heimatradar (+ Ajna nach /opt/heimatradar/ajna)
#   3. PocketBase (Datenbank + API, eine einzige Datei) herunterladen
#   4. Einrichtungsassistent (tools/installer.mjs): fragt Domain, Verwaltungs-
#      Adresse, Google-Key, Mailversand — und richtet dann Dienste, HTTPS und
#      Zugangsdaten ein.
#
# Noch einmal ausführen ist ungefährlich: Vorhandenes wird aktualisiert, die
# Einrichtung zeigt die bisherigen Werte als Vorgabe.
#
# Umgebungsvariablen (für Tests und unbeaufsichtigte Installationen):
#   HR_QUELLE       Git-URL oder lokaler Pfad des HeimatRadar-Repos
#   HR_ZWEIG        Branch (Vorgabe: main)
#   AJNA_QUELLE     Git-URL oder lokaler Pfad des Ajna-Repos
#   HR_OHNE_AJNA=1  Ajna-Web-Client nicht installieren (nur HeimatRadar)
#   HR_ANTWORTEN    JSON-Datei mit Antworten → keine Rückfragen (siehe installer.mjs)
set -euo pipefail

ROOT=/opt/heimatradar
HR_QUELLE="${HR_QUELLE:-https://github.com/blckwngd/HeimatRadar.git}"
HR_ZWEIG="${HR_ZWEIG:-main}"
AJNA_QUELLE="${AJNA_QUELLE:-https://github.com/blckwngd/Ajna.git}"
POCKETBASE_VERSION="${POCKETBASE_VERSION:-0.36.4}"
NODE_MAJOR=22

rot()   { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; }
gruen() { printf '\033[32m✓ %s\033[0m\n' "$*"; }
titel() { printf '\n\033[36m\033[1m── %s ──\033[0m\n' "$*"; }

[ "$(id -u)" -eq 0 ] || { rot "Bitte als root ausführen: curl … | sudo bash"; exit 1; }
if ! command -v apt-get >/dev/null; then rot "Dieser Installer unterstützt Debian und Ubuntu (apt)."; exit 1; fi
if ! command -v systemctl >/dev/null; then rot "systemd wird gebraucht (Dienste, Autostart)."; exit 1; fi

titel "1/4 Grundpakete"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q --no-install-recommends ca-certificates curl gnupg git unzip debian-keyring debian-archive-keyring apt-transport-https sudo >/dev/null
gruen "git, curl, unzip"

if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt "$NODE_MAJOR" ]; then
  # NodeSource: aktuelles Node.js für Debian/Ubuntu.
  mkdir -p /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" > /etc/apt/sources.list.d/nodesource.list
  apt-get update -q
  apt-get install -y -q nodejs >/dev/null
fi
gruen "Node.js $(node --version)"

if ! command -v caddy >/dev/null; then
  # Caddy aus dem offiziellen Paket-Repository (caddyserver.com/docs/install).
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -q
  apt-get install -y -q caddy >/dev/null
fi
gruen "Caddy $(caddy version | cut -d' ' -f1)"

titel "2/4 Nutzer und Code"
# Kein --create-home: Das Home IST das Repo, und git clone will einen leeren
# Ordner (die Skeleton-Dateien .bashrc/.profile hätten ihn schon gefüllt).
if ! id heimatradar >/dev/null 2>&1; then
  useradd --system --no-create-home --home-dir "$ROOT" --shell /usr/sbin/nologin heimatradar
fi
mkdir -p "$ROOT"; chown heimatradar:heimatradar "$ROOT"; chmod 755 "$ROOT"
# root fragt die Repos des Dienstnutzers ab (Versionsanzeige, heimatradar
# update) — git verweigert das sonst („dubious ownership“).
for repo in "$ROOT" "$ROOT/ajna"; do
  git config --system --get-all safe.directory 2>/dev/null | grep -qx "$repo" || git config --system --add safe.directory "$repo"
done
# npm-Cache außerhalb des Repos, sonst läge ~/.npm mitten im Arbeitsverzeichnis.
export npm_config_cache=/var/cache/heimatradar/npm
mkdir -p "$npm_config_cache"; chown -R heimatradar:heimatradar /var/cache/heimatradar
klonen() {  # $1 = Quelle, $2 = Ziel, $3 = Branch (leer = Vorgabe des Repos)
  if [ -d "$2/.git" ]; then
    sudo -u heimatradar git -C "$2" fetch -q origin
    sudo -u heimatradar git -C "$2" checkout -q "${3:-$(git -C "$2" rev-parse --abbrev-ref HEAD)}"
    sudo -u heimatradar git -C "$2" pull -q --ff-only
  elif [ -d "$2" ] && [ -n "$(ls -A "$2")" ]; then
    rot "$2 ist nicht leer, enthält aber kein Git-Repo. Bitte leeren oder umbenennen, dann erneut starten."
    exit 1
  else
    git clone -q ${3:+--branch "$3"} "$1" "$2"
    chown -R heimatradar:heimatradar "$2"
  fi
}
klonen "$HR_QUELLE" "$ROOT" "$HR_ZWEIG"
gruen "HeimatRadar → $ROOT ($(git -C "$ROOT" rev-parse --short HEAD))"
if [ "${HR_OHNE_AJNA:-0}" != "1" ]; then
  klonen "$AJNA_QUELLE" "$ROOT/ajna" ""
  gruen "Ajna → $ROOT/ajna ($(git -C "$ROOT/ajna" rev-parse --short HEAD))"
fi

titel "3/4 PocketBase und Abhängigkeiten"
ARCH=$(dpkg --print-architecture)   # amd64 | arm64
case "$ARCH" in amd64|arm64) ;; *) rot "Unbekannte Architektur: $ARCH"; exit 1 ;; esac
PB="$ROOT/pocketbase/pocketbase"
if [ ! -x "$PB" ] || ! "$PB" --version 2>/dev/null | grep -q "$POCKETBASE_VERSION"; then
  tmp=$(mktemp -d)
  curl -fsSL -o "$tmp/pb.zip" "https://github.com/pocketbase/pocketbase/releases/download/v${POCKETBASE_VERSION}/pocketbase_${POCKETBASE_VERSION}_linux_${ARCH}.zip"
  unzip -q -o "$tmp/pb.zip" pocketbase -d "$ROOT/pocketbase"
  rm -rf "$tmp"
  chown heimatradar:heimatradar "$PB"; chmod 755 "$PB"
fi
gruen "PocketBase $("$PB" --version | awk '{print $3}')"
sudo -u heimatradar -H env npm_config_cache="$npm_config_cache" bash -c "cd '$ROOT/agents' && npm ci --omit=dev --no-audit --no-fund --loglevel=error"
gruen "Agent-Abhängigkeiten"
if [ -d "$ROOT/ajna/.git" ]; then
  echo "  (Ajna-Abhängigkeiten — das dauert ein paar Minuten)"
  sudo -u heimatradar -H env npm_config_cache="$npm_config_cache" bash -c "cd '$ROOT/ajna' && npm ci --no-audit --no-fund --loglevel=error"
  gruen "Ajna-Abhängigkeiten"
fi

titel "4/4 Einrichtung"
# Der Assistent liest von der Konsole — auch wenn dieses Skript aus einer
# Pipe (curl … | bash) kommt. Ohne Konsole (Tests, Automatisierung) müssen die
# Antworten aus HR_ANTWORTEN kommen.
if [ -n "${HR_ANTWORTEN:-}" ]; then
  HR_OHNE_AJNA="${HR_OHNE_AJNA:-0}" node "$ROOT/tools/installer.mjs" --antworten "$HR_ANTWORTEN"
elif [ -e /dev/tty ] && ( : < /dev/tty ) 2>/dev/null; then
  HR_OHNE_AJNA="${HR_OHNE_AJNA:-0}" node "$ROOT/tools/installer.mjs" < /dev/tty
else
  rot "Keine Konsole für Rückfragen. Entweder in einer Sitzung ausführen oder HR_ANTWORTEN setzen."
  exit 1
fi
