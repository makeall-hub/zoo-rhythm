@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ZOO RHYTHM 를 시작합니다...
where node >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8080
  node server.cjs
  goto :eof
)
where python >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8080
  python -m http.server 8080 --bind 127.0.0.1
  goto :eof
)
echo [오류] Node.js 또는 Python 이 필요합니다. https://nodejs.org 에서 Node.js(LTS)를 설치해 주세요.
pause
