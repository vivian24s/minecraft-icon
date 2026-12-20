@echo off
setlocal
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 18 or later is required.
  if "%~1"=="" pause
  exit /b 1
)

set "EXPORT_ICONS_MODE=%~1"
set "EXPORT_ICONS_VERSION_FOLDER=%~2"
set "EXPORT_ICONS_OUTPUT_ROOT=%~3"
set "EXPORT_ICONS_EXTRA=%~4"
node "%~dp0src\export-icons.js" --from-batch
set "export_exit=%errorlevel%"
if "%~1"=="" pause
exit /b %export_exit%
