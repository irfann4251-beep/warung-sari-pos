#!/data/data/com.termux/files/usr/bin/bash
# start.sh — menjalankan Warung POS memakai konfigurasi dari berkas .env
# Pemakaian:  bash start.sh       (latar depan, Ctrl+C untuk berhenti)
#             bash start.sh lan   (izinkan HP lain di Wi-Fi yang sama)

set -euo pipefail
cd "$(dirname "$0")"

# --- 1. Pastikan Node.js tersedia ------------------------------------------
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js belum terpasang."
  echo "Jalankan: pkg install nodejs-lts"
  exit 1
fi

# --- 2. Siapkan .env -------------------------------------------------------
if [ ! -f .env ]; then
  if [ -f .env.example ]; then
    cp .env.example .env
    echo "Berkas .env belum ada, sudah dibuat dari .env.example."
    echo "Buka .env lalu isi ELEVENLABS_API_KEY bila ingin suara ElevenLabs."
    echo
  else
    echo "Berkas .env tidak ditemukan. Buat dulu (lihat README)."
    exit 1
  fi
fi

# --- 3. Mode LAN (opsional) ------------------------------------------------
if [ "${1:-}" = "lan" ]; then
  export HOST=0.0.0.0
  echo "Mode LAN aktif: bisa dibuka dari HP lain di Wi-Fi yang sama."
fi

# --- 4. Baca nilai dari .env (untuk pengecekan & ringkasan) ----------------
env_value() {
  # Ambil nilai KEY=... tanpa tanda kutip. Kosong bila tidak ada.
  local key="$1"
  grep -E "^${key}=" .env 2>/dev/null | tail -n1 | cut -d= -f2- \
    | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//' \
          -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/" || true
}

PORT_CHECK="${PORT:-$(env_value PORT)}"
PORT_CHECK="${PORT_CHECK:-8080}"

# --- 5. Jangan jalankan dua server sekaligus -------------------------------
if command -v curl >/dev/null 2>&1; then
  # Selalu cek lewat loopback: HOST=0.0.0.0 tetap bisa dijangkau di 127.0.0.1.
  PROBE="http://127.0.0.1:${PORT_CHECK}/api/info"
  if curl -s -o /dev/null --max-time 1 "$PROBE" 2>/dev/null; then
    echo "Server sudah berjalan di http://127.0.0.1:${PORT_CHECK}"
    echo "Hentikan dulu dengan bash stop.sh, atau tekan Ctrl+C di terminal yang menjalankannya."
    exit 0
  fi
fi

# --- 6. Ringkasan lalu jalankan --------------------------------------------
if [ -n "$(env_value ELEVENLABS_API_KEY)" ] && [ "$(env_value TTS_PROVIDER)" != "browser" ]; then
  echo "Suara   : ElevenLabs"
else
  echo "Suara   : suara Indonesia bawaan HP (TTS_PROVIDER=browser)"
fi
if [ -n "$(env_value GEMINI_API_KEY)" ]; then
  echo "AI      : Gemini"
else
  echo "AI      : pemahaman lokal (tanpa API)"
fi
echo

exec node --env-file=.env server.mjs
