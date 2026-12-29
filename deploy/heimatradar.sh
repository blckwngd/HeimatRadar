#!/usr/bin/env bash
# heimatradar — Betriebsbefehle für eine Server-Installation.
# Wird vom Installer nach /usr/local/bin/heimatradar gelegt.
#
#   heimatradar status        Dienste und Erreichbarkeit
#   heimatradar logs [dienst] Protokoll (pocketbase | agent | ajna-api | caddy), live
#   heimatradar update        neue Version holen, bauen, Dienste neu starten
#   heimatradar neustart      alle Dienste neu starten
#   heimatradar setup         Einrichtung erneut durchlaufen (Domain, Mail, …)
#   heimatradar zugangsdaten  Superuser-Zugang anzeigen (nur root)
set -euo pipefail

ROOT="${HR_ROOT:-/opt/heimatradar}"
export npm_config_cache=/var/cache/heimatradar/npm
DIENSTE=(heimatradar-pocketbase heimatradar-agent)
[ -f /etc/systemd/system/heimatradar-ajna-api.service ] && DIENSTE+=(heimatradar-ajna-api)

als_root() { if [ "$(id -u)" -ne 0 ]; then echo "Bitte als root ausführen (sudo heimatradar $*)." >&2; exit 1; fi; }

status() {
  for d in "${DIENSTE[@]}" caddy; do
    printf '  %-26s %s\n' "$d" "$(systemctl is-active "$d" 2>/dev/null || true)"
  done
  printf '  %-26s %s\n' "PocketBase /api/health" "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8090/api/health || echo '-')"
  [ -f "$ROOT/.installer.json" ] && node -e '
    const a = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
    console.log("  Website:                   " + a.publicUrl)
    if (a.ajnaUrl) console.log("  Ajna-Client (Verwaltung):  " + a.ajnaUrl)
    console.log("  Flohmärkte anlegen:        " + a.publicUrl + "/flohmaerkte.html")
    console.log("  Verwaltung (PocketBase):   " + a.publicUrl + "/_/")
  ' "$ROOT/.installer.json"
}

logs() {
  local d="${1:-}"
  case "$d" in
    ""|alle)     journalctl -f -u heimatradar-pocketbase -u heimatradar-agent -u heimatradar-ajna-api -u caddy ;;
    pocketbase|agent|ajna-api) journalctl -f -u "heimatradar-$d" ;;
    caddy)       journalctl -f -u caddy ;;
    *)           echo "Unbekannter Dienst: $d (pocketbase | agent | ajna-api | caddy)" >&2; exit 1 ;;
  esac
}

update() {
  als_root update
  echo "▶ HeimatRadar aktualisieren …"
  local vorher nachher
  vorher=$(git -C "$ROOT" rev-parse HEAD)
  sudo -u heimatradar git -C "$ROOT" pull --ff-only
  nachher=$(git -C "$ROOT" rev-parse HEAD)
  if ! git -C "$ROOT" diff --quiet "$vorher" "$nachher" -- agents/package.json agents/package-lock.json; then
    echo "▶ Abhängigkeiten des Agenten geändert → npm ci …"
    sudo -u heimatradar bash -c "cd '$ROOT/agents' && npm ci --omit=dev"
  fi
  echo "▶ Seiten erzeugen …"
  sudo -u heimatradar node "$ROOT/tools/build-pages.mjs"
  if [ -d "$ROOT/ajna/.git" ]; then
    echo "▶ Ajna aktualisieren …"
    local av an
    av=$(git -C "$ROOT/ajna" rev-parse HEAD)
    sudo -u heimatradar git -C "$ROOT/ajna" pull --ff-only
    an=$(git -C "$ROOT/ajna" rev-parse HEAD)
    if [ "$av" != "$an" ]; then
      if ! git -C "$ROOT/ajna" diff --quiet "$av" "$an" -- package.json package-lock.json; then
        sudo -u heimatradar bash -c "cd '$ROOT/ajna' && npm ci"
      fi
      echo "▶ Ajna-Client bauen …"
      sudo -u heimatradar bash -c "cd '$ROOT/ajna' && npm run build"
    fi
    # Hooks/Schema kommen aus dem HeimatRadar-Repo (tools/sync-ajna-lib.mjs),
    # nicht aus dem Ajna-Klon — der liefert nur Client und Backend.
  fi
  echo "▶ Dienste neu starten (PocketBase spielt neue Migrationen beim Start ein) …"
  systemctl restart "${DIENSTE[@]}"
  systemctl reload caddy || systemctl restart caddy
  warte_auf_pocketbase
  echo "✓ Update fertig."
  status
}

warte_auf_pocketbase() {
  for _ in $(seq 1 30); do
    curl -s -o /dev/null http://127.0.0.1:8090/api/health && return 0
    sleep 0.5
  done
  return 1
}

case "${1:-status}" in
  status)       status ;;
  logs)         logs "${2:-}" ;;
  update)       update ;;
  neustart)     als_root neustart; systemctl restart "${DIENSTE[@]}"; systemctl reload caddy; warte_auf_pocketbase; status ;;
  setup)        als_root setup; exec node "$ROOT/tools/installer.mjs" --erneut < /dev/tty ;;
  zugangsdaten) als_root zugangsdaten; cat /root/heimatradar-zugangsdaten.txt ;;
  -h|--help|hilfe) sed -n '2,11p' "$0" ;;
  *)            echo "Unbekannter Befehl: $1" >&2; sed -n '4,11p' "$0" >&2; exit 1 ;;
esac
