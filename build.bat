@echo off
cd /d "%~dp0"
if not exist dist mkdir dist
npx --yes esbuild js/main.js --bundle --format=iife --alias:three=./js/vendor/three.module.js --outfile=dist/game.bundle.js
