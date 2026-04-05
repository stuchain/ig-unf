#!/bin/bash
# Double-click this file in Finder to install deps and start the app (opens Terminal).

cd "$(dirname "$0")" || exit 1

echo "=========================================="
echo "  ig-unf - Instagram follower triage"
echo "=========================================="
echo ""

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed or not in PATH."
  echo "Install Node.js from https://nodejs.org/ and try again."
  read -r -p "Press Enter to close."
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "[ERROR] npm is not installed or not in PATH."
  read -r -p "Press Enter to close."
  exit 1
fi

if [ ! -f package.json ]; then
  echo "[ERROR] package.json not found."
  echo "Keep this file in the project root folder."
  read -r -p "Press Enter to close."
  exit 1
fi

echo "[STEP] Installing dependencies..."
if ! npm install; then
  echo "[ERROR] Dependency installation failed."
  read -r -p "Press Enter to close."
  exit 1
fi

echo ""
echo "[STEP] Starting app..."
npm run dev
status=$?
if [ "$status" -ne 0 ]; then
  echo "[ERROR] App failed to start (exit $status)."
  read -r -p "Press Enter to close."
  exit "$status"
fi
