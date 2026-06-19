@echo off
echo.
echo  ============================================================
echo   PR Review Bot - Windows Startup
echo  ============================================================
echo.

REM Check Python is available
python --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Python not found. Install Python 3.11+ and add to PATH.
    pause
    exit /b 1
)

REM Install dependencies if needed
if not exist ".venv" (
    echo Creating virtual environment...
    python -m venv .venv
)

echo Activating virtual environment...
call .venv\Scripts\activate.bat

echo Installing dependencies...
pip install -r requirements.txt --quiet

echo.
echo Starting PR Review Bot on http://localhost:8000
echo.
echo  Open a second terminal and run:
echo    ngrok http 8000
echo.
echo  Then set your GitHub webhook URL to:
echo    https://<your-ngrok-url>/webhook/pr
echo.

python main.py

pause
