@echo off
setlocal

if "%PROJ%"=="" set "PROJ=%USERPROFILE%\tizen-studio-data\projects\RootifyTv"
if "%TIZEN%"=="" set "TIZEN=%USERPROFILE%\tizen-studio\tools\ide\bin\tizen.bat"
if "%SDB%"=="" set "SDB=%USERPROFILE%\tizen-studio\tools\sdb.exe"
if "%~1"=="" (
    if "%TV_IP%"=="" set "TV_IP=192.168.31.160"
) else (
    set "TV_IP=%~1"
)
if "%TV_NAME%"=="" set "TV_NAME=UA43N5300"

echo.
echo [1/6] Cleaning old WGT packages...
del /q "%PROJ%\.buildResult\*.wgt" 2>nul

echo.
echo [2/6] Building Tizen web project...
call "%TIZEN%" build-web -- "%PROJ%"
if errorlevel 1 goto :error

echo.
if "%CERT_PROFILE%"=="" (
    echo [3/6] Packaging WGT using active Tizen certificate profile...
    call "%TIZEN%" package -t wgt -- "%PROJ%\.buildResult"
) else (
    echo [3/6] Packaging WGT using profile "%CERT_PROFILE%"...
    call "%TIZEN%" package -t wgt -s "%CERT_PROFILE%" -- "%PROJ%\.buildResult"
)
if errorlevel 1 goto :error

echo.
echo [4/6] Copying package...
set "SRC=%PROJ%\.buildResult\Rootify Tv.wgt"
set "DST=%PROJ%\.buildResult\RootifyTv.wgt"
if not exist "%SRC%" (
    echo ERROR: Package not found: "%SRC%"
    goto :error
)
copy /y "%SRC%" "%DST%" >nul
if errorlevel 1 goto :error

echo.
echo [5/6] Connecting to TV at %TV_IP%...
"%SDB%" connect %TV_IP%
if errorlevel 1 (
    echo WARNING: SDB connect returned an error. Continuing to install...
)

echo.
echo [6/6] Pushing and installing Rootify Tv...
"%SDB%" push "%DST%" /home/owner/share/tmp/sdk_tools/tmp/RootifyTv.wgt
if errorlevel 1 goto :error

"%SDB%" shell 0 vd_appinstall RootifyTV1.RootifyTV /home/owner/share/tmp/sdk_tools/tmp/RootifyTv.wgt
if errorlevel 1 goto :error

echo.
echo Launching Rootify Tv on %TV_NAME%...
call "%TIZEN%" run -p RootifyTV1.RootifyTV -t %TV_NAME%
if errorlevel 1 goto :error

echo.
echo SUCCESS: Build, package, install and launch commands completed.
pause
exit /b 0

:error
echo.
echo ERROR: A command failed. Check the output above.
pause
exit /b 1
