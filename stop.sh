#!/data/data/com.termux/files/usr/bin/bash
# stop.sh — menghentikan server Warung POS. Jalankan: bash stop.sh

set -uo pipefail
cd "$(dirname "$0")"

env_value() {
  local key="$1"
  grep -E "^${key}=" .env 2>/dev/null | tail -n1 | cut -d= -f2- \
    | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' \
          -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/" || true
}

PORT_CHECK="${PORT:-$(env_value PORT)}"
PORT_CHECK="${PORT_CHECK:-8080}"

# Hanya proses server di folder ini yang dihentikan.
mapfile -t PIDS < <(pgrep -f "node.*--env-file=\.env server\.mjs" 2>/dev/null || true)
if [ "${#PIDS[@]}" -eq 0 ]; then
  mapfile -t PIDS < <(pgrep -f "node server\.mjs" 2>/dev/null || true)
fi

if [ "${#PIDS[@]}" -eq 0 ]; then
  echo "Tidak ada server Warung POS yang berjalan."
  exit 0
fi

echo "Menghentikan server (PID ${PIDS[*]})…"
kill "${PIDS[@]}" 2>/dev/null || true

for _ in 1 2 3 4 5 6 7 8; do
  sleep 0.4
  if ! pgrep -f "server\.mjs" >/dev/null 2>&1; then
    echo "Server berhenti. Data sudah disimpan."
    exit 0
  fi
done

echo "Server belum berhenti, menghentikan paksa…"
pkill -9 -f "server\.mjs" 2>/dev/null || true
sleep 0.5
echo "Selesai. Port ${PORT_CHECK} bebas kembali."
