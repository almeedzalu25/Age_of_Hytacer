#!/usr/bin/env bash
# Membangun dist/game.bundle.js dari js/main.js (skrip biasa, bisa dibuka via file://)
cd "$(dirname "$0")" && mkdir -p dist && npx --yes esbuild js/main.js --bundle --format=iife --alias:three=./js/vendor/three.module.js --outfile=dist/game.bundle.js
