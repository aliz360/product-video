#!/usr/bin/env bash
# The Z360 demo workspace (a Daytona sandbox with made-up data). Needs SANDBOX_ID and the daytona CLI.
#   sandbox.sh up                 start it and its services (app, queue, scripted Zeke)
#   sandbox.sh links <videoDir>   signed links for the hidden browser (url-8080.txt, url-7361.txt; 4 h)
#   sandbox.sh seed <file.php>    run a demo-data file with Tinker inside it (prints the file's *_OK line)
#   sandbox.sh sx                 run shell commands from stdin inside it
#   sandbox.sh down               stop it (always, when recording is done)
# Never point this at someone else's sandbox. Fictional data only.
set -uo pipefail
: "${SANDBOX_ID:?set SANDBOX_ID: your own demo sandbox (ask your lead if you have none)}"
[ -d "$HOME/.config/z360/hv-bin" ] && export PATH="$HOME/.config/z360/hv-bin:$PATH"
DV=$(command -v daytona-v0 || command -v daytona)
quiet() { grep -vE '^(WARN|Pseudo-terminal)|level=warn|Upgrade using|nightwatch'; }
sx() { { cat; echo; echo exit; } | daytona ssh "$SANDBOX_ID" 2>&1 | quiet; }
case "${1:-}" in
  up)
    "$DV" start "$SANDBOX_ID" 2>&1 | quiet | tail -2; sleep 10
    sx <<'C' | tail -8
docker info >/dev/null 2>&1 || { rm -f /var/run/docker.pid; setsid dockerd > /var/log/dockerd.log 2>&1 < /dev/null & }
for i in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 2; done
cd /root/Z360 && docker compose -p z360 up -d --wait pgsql valkey minio reverb app queue proxy 2>&1 | tail -3; docker start mock-aegra >/dev/null 2>&1
[ -f /root/rec/prepare.sh ] && bash /root/rec/prepare.sh --no-build 2>&1 | tail -3
echo "gateway: $(grep -c 'mock-aegra' /root/Z360/.env) mock line(s)"; docker ps --format '{{.Names}} {{.Status}}' | head -12
C
    ;;
  links)
    D="${2:?videoDir}"; for p in 8080 7361; do "$DV" preview-url "$SANDBOX_ID" -p $p --expires 14400 2>/dev/null | grep -oE 'https://[^ ]+' | head -1 > "$D/url-$p.txt"; [ -s "$D/url-$p.txt" ] && echo "link $p ok" || echo "link $p FAILED"; done ;;
  seed)
    F="${2:?file.php}"; B="gv-$$-$(basename "$F")"
    { echo "mkdir -p /root/Z360/storage/app/tk && cat > /root/Z360/storage/app/tk/$B <<'PHPEOF'"; echo '<?php'; sed '1{/^<?php/d;}' "$F"; echo; echo "PHPEOF"
      echo "cd /root/Z360 && docker compose -p z360 exec -T app php artisan tinker storage/app/tk/$B < /dev/null 2>&1 | grep -v 'Restricted Mode'; rm -f storage/app/tk/$B"; } | sx ;;
  sx) sx ;;
  down) "$DV" stop "$SANDBOX_ID" 2>&1 | quiet | tail -1 ;;
  *) sed -n 2,8p "$0"; exit 2 ;;
esac
