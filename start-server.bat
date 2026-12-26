@echo off
cd /d "%~dp0"
echo Buka http://localhost:8080 di browser (Ctrl+C untuk berhenti)
where python >nul 2>nul && (python -m http.server 8080) || (npx --yes http-server -p 8080 -c-1)
