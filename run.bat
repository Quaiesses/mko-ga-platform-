@echo off
setlocal EnableExtensions
cd /d "%~dp0"

if not exist ".env" (
  echo [.env] not found - copying from .env.example
  copy /Y ".env.example" ".env" >nul
)

where py >nul 2>&1
if errorlevel 1 (
  echo Python launcher "py" not found. Install Python 3.11+.
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo npm not found. Install Node.js 20+.
  pause
  exit /b 1
)

if not exist "backend\.venv\Scripts\python.exe" (
  echo Creating backend virtualenv...
  py -3 -m venv backend\.venv
  if errorlevel 1 (
    echo Failed to create venv.
    pause
    exit /b 1
  )
)

echo Installing / updating backend dependencies...
backend\.venv\Scripts\python -m pip install -q -r backend\requirements.txt
if errorlevel 1 (
  echo pip install failed.
  pause
  exit /b 1
)

if not exist "frontend\node_modules" (
  echo Installing frontend dependencies...
  pushd frontend
  call npm install
  if errorlevel 1 (
    popd
    echo npm install failed.
    pause
    exit /b 1
  )
  popd
)

echo Ensuring admin account...
backend\.venv\Scripts\python backend\scripts\ensure_admin.py
if errorlevel 1 (
  echo Warning: ensure_admin failed - you can create the admin later.
)

echo.
echo Starting API  http://127.0.0.1:8000
echo Starting UI   http://localhost:3000
echo Close this window or press Ctrl+C in the API window to stop.
echo.

start "MKO API" cmd /k "cd /d "%~dp0backend" && set PYTHONPATH=%~dp0backend&& .venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"
start "MKO UI"  cmd /k "cd /d "%~dp0frontend" && npm run dev"

timeout /t 3 /nobreak >nul
start "" "http://localhost:3000"
endlocal
