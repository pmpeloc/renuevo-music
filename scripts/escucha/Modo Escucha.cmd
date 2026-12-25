@echo off
title Modo Escucha - Renuevo Music
cd /d "%~dp0..\.."
set /p V=<.nvmrc
set V=%V:v=%
for /d %%D in ("%LOCALAPPDATA%\nvm\v%V%*") do set "NODE=%%D"
if defined NODE set "PATH=%NODE%;%PATH%"
node --no-warnings --env-file=.env.local scripts\escucha\escuchar.mjs
pause
