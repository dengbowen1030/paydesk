@echo off
setlocal EnableExtensions DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
set "ENV_DIR=.local\launcher\venv"
set "PY=%ENV_DIR%\Scripts\python.exe"
if exist "%PY%" (
    "%PY%" -I -c "import pip, sys; sys.exit(sys.version_info < (3, 12))" >nul 2>&1
    if not errorlevel 1 goto run
)

echo Preparing PayDesk's local Python environment...
py -3.12 -V >nul 2>&1
if not errorlevel 1 (
    py -3.12 -I -m venv "%ENV_DIR%"
) else if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" (
    "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" -I -m venv "%ENV_DIR%"
) else (
    python -I -c "import sys; sys.exit(sys.version_info < (3, 12))" >nul 2>&1
    if errorlevel 1 goto bad_python
    python -I -m venv "%ENV_DIR%"
)
if errorlevel 1 goto bad_python

:run
"%PY%" -I -X utf8 scripts\start_local.py %*
if errorlevel 1 goto failed
popd
exit /b 0

:bad_python
echo Install Python 3.12 and Node.js 22 or 24 LTS with npm.
echo To repair a broken environment remove only .local\launcher\venv and retry. Keep the data folder.
:failed
echo PayDesk could not start. Check the message above.
if "%~1"=="" pause
popd
exit /b 1
