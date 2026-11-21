#!/usr/bin/env bash
# CLI build Android untuk POS Kasir.
# Pemakaian: npm run build:android -- <target> [argumen tambahan]
# Contoh:    npm run build:android -- apk --environment preview
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

EAS="npx eas-cli@latest"

usage() {
  cat <<'EOF'
Build Android — POS Kasir

  npm run build:android -- <target> [argumen tambahan...]

Target:
  debug    Build + install debug APK di perangkat/emulator lokal, lalu jalankan Metro.
           Butuh Android SDK + JDK (npx expo run:android).
  apk      Build cloud EAS profil "preview" → APK siap install (internal distribution).
  aab      Build cloud EAS profil "production" → AAB untuk Play Store.
  local    Build APK lewat EAS secara lokal (tanpa upload ke server Expo).
  release  Prebuild android/ (jika belum ada) lalu ./gradlew assembleRelease.
           APK release lokal, ditandatangani debug keystore — bukan untuk Play Store.
  doctor   Cek prasyarat: Node, JDK, Android SDK, env EXPO_PUBLIC_API_BASE_URL.

Contoh:
  npm run build:android -- debug
  npm run build:android -- apk
  npm run build:android -- aab --environment production
  npm run build:android -- local --profile preview
  npm run build:android -- release

Semua argumen setelah target diteruskan apa adanya ke perintah di baliknya.
EOF
}

die() {
  printf '\nerror: %s\n' "$1" >&2
  exit 1
}

# Baca EXPO_PUBLIC_API_BASE_URL dari environment, lalu .env.local, lalu .env.
read_api_base_url() {
  if [[ -n "${EXPO_PUBLIC_API_BASE_URL:-}" ]]; then
    printf '%s' "$EXPO_PUBLIC_API_BASE_URL"
    return
  fi
  local file value
  for file in .env.local .env; do
    [[ -f $file ]] || continue
    value=$(grep -E '^[[:space:]]*EXPO_PUBLIC_API_BASE_URL=' "$file" | tail -1 | cut -d= -f2-)
    if [[ -n $value ]]; then
      value="${value%\"}"; value="${value#\"}"
      value="${value%\'}"; value="${value#\'}"
      printf '%s' "$value"
      return
    fi
  done
}

require_api_base_url() {
  local url
  url=$(read_api_base_url)
  [[ -n $url ]] || die 'EXPO_PUBLIC_API_BASE_URL kosong. Isi di .env.local (lihat .env.example); app.config.ts akan gagal tanpanya.'
  printf '%s' "$url"
}

cmd_debug() {
  local url
  url=$(require_api_base_url)
  printf 'API base URL (lokal): %s\n' "$url"
  if [[ $url =~ ^http://(localhost|127\.0\.0\.1) ]]; then
    printf 'catatan: di emulator Android pakai 10.0.2.2, di perangkat fisik pakai IP LAN mesin ini.\n'
  fi
  exec npx expo run:android "$@"
}

check_cloud_env() {
  local url=$1 profile=$2
  # .env* lokal tidak ikut terkirim ke build server (di-gitignore), jadi nilai di
  # cloud berasal dari EAS environment variables.
  if [[ $profile == production && ! $url =~ ^https:// ]]; then
    printf '\nperingatan: app.config.ts menolak build production yang bukan https.\n'
    printf '  nilai lokal sekarang: %s\n' "$url"
    printf '  set nilai cloud: npx eas-cli@latest env:set --name EXPO_PUBLIC_API_BASE_URL \\\n'
    printf '    --value https://pos.example.com/api --environment production --visibility plaintext\n'
  fi
  if [[ $url =~ ^https?://(localhost|127\.0\.0\.1|10\.0\.2\.2) ]]; then
    printf '\nperingatan: %s hanya bisa dihubungi dari mesin lokal, bukan dari HP.\n' "$url"
    printf '  untuk build cloud pakai URL publik atau IP LAN.\n'
  fi
}

eas_build() {
  local profile=$1
  shift
  local url
  if [[ ${1:-} == --local ]]; then
    url=$(require_api_base_url)
    check_cloud_env "$url" "$profile"
  elif url=$(read_api_base_url) && [[ -n $url ]]; then
    check_cloud_env "$url" "$profile"
  fi
  printf '\nEAS build → profil %s\n' "$profile"
  exec $EAS build --platform android --profile "$profile" "$@"
}

cmd_release() {
  local url
  url=$(require_api_base_url)
  printf 'API base URL: %s\n' "$url"

  if [[ ! -f android/gradlew ]]; then
    printf 'android/ belum ada → npx expo prebuild --platform android\n'
    npx expo prebuild --platform android --no-install
  fi

  ( cd android && ./gradlew assembleRelease "$@" )

  local apk
  apk=$(find android/app/build/outputs/apk/release -name '*.apk' 2>/dev/null | sort | head -1)
  if [[ -n $apk ]]; then
    printf '\nAPK release: %s\n' "$apk"
    printf 'catatan: release lokal ini memakai debug keystore dari template Expo;\n'
    printf 'untuk Play Store tetap pakai: npm run build:android -- aab\n'
  else
    printf '\nAPK tidak ditemukan di android/app/build/outputs/apk/release.\n'
    return 1
  fi
}

cmd_doctor() {
  local failed=0
  printf 'Node       : %s\n' "$(node -v 2>/dev/null || echo 'tidak ada')"
  [[ -d node_modules ]] || { printf 'node_modules : belum ada → jalankan npm install\n'; failed=1; }

  if command -v java >/dev/null 2>&1; then
    printf 'JDK        : %s\n' "$(java -version 2>&1 | head -1)"
  else
    printf 'JDK        : tidak ada (wajib untuk "debug" lokal)\n'; failed=1
  fi

  printf 'ANDROID_HOME: %s\n' "${ANDROID_HOME:-${ANDROID_SDK_ROOT:-(kosong)}}"
  command -v adb >/dev/null 2>&1 && printf 'adb        : %s\n' "$(command -v adb)" \
    || printf 'adb        : tidak ada di PATH (wajib untuk "debug" lokal)\n'

  local url
  url=$(read_api_base_url)
  if [[ -n $url ]]; then
    printf 'API base   : %s\n' "$url"
    [[ $url == */api ]] || printf '             ↳ harus berakhir dengan /api\n'
  else
    printf 'API base   : kosong → isi EXPO_PUBLIC_API_BASE_URL di .env.local\n'; failed=1
  fi

  [[ $failed -eq 0 ]] || printf '\nAda prasyarat yang belum siap (lihat tanda di atas).\n'
  return 0
}

target=${1:-help}
[[ $# -gt 0 ]] && shift

case "$target" in
  debug)  cmd_debug "$@" ;;
  apk)    eas_build preview "$@" ;;
  aab)    eas_build production "$@" ;;
  local)  eas_build preview --local "$@" ;;
  release) cmd_release "$@" ;;
  doctor) cmd_doctor ;;
  help|-h|--help) usage ;;
  *) usage; die "target tidak dikenal: $target" ;;
esac
