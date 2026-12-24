@echo off
chcp 65001 >nul
title Willay Editor - Crear enlace Plus
cd /d "%~dp0"
node codigo.mjs
echo.
pause
