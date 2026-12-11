@echo off
cd /d "%~dp0"
if not exist ".deps\PIL\__init__.py" (
  python -m pip install --target .deps -r requirements.txt
  if errorlevel 1 goto :failed
)
python server.py
pause
exit /b
:failed
echo Image dependency installation failed. Please check the network and retry.
pause
