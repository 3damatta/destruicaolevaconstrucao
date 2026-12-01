@echo off
title RASTREMEYTAL 4.0 - Servidor YOLO + Dashboard Industrial
chcp 65001 > nul
cd /d "%~dp0"

echo ==============================================================================
echo    RASTREMEYTAL - SISTEMA DE VIDEOMONITORAMENTO YOLO E CONTROLE INDUSTRIAL 4.0
echo    Caldeiraria ^& Rastreabilidade de Pecas Metalicas
echo ==============================================================================
echo.

REM 1) Se o ambiente virtual .venv ja existir, inicia direto!
if exist "%~dp0.venv\Scripts\python.exe" (
    echo [OK] Ambiente Python + Ultralytics YOLO localizado em .venv!
    goto :START_SERVER
)

REM 2) Primeira execucao em outro PC: detecta Python e instala automaticamente!
set "PY_CMD="
where py >nul 2>nul
if %errorlevel%==0 (
    py -3 --version >nul 2>nul
    if %errorlevel%==0 set "PY_CMD=py -3"
)

if "%PY_CMD%"=="" (
    where python >nul 2>nul
    if %errorlevel%==0 (
        python --version >nul 2>nul
        if %errorlevel%==0 set "PY_CMD=python"
    )
)

if "%PY_CMD%"=="" (
    echo [AVISO] Python 3.10+ nao encontrado neste computador!
    echo Para usar a Camera com IA YOLO, instale o Python em https://www.python.org/downloads/
    echo Abrindo a Dashboard em Modo Simulador 4.0 Local...
    start "" "%~dp0index.html"
    pause
    exit /b 0
)

echo [1/3] Primeira execucao detectada! Criando ambiente virtual (.venv)...
%PY_CMD% -m venv "%~dp0.venv"
if not exist "%~dp0.venv\Scripts\python.exe" (
    echo [ERRO] Falha ao criar .venv. Abrindo em modo Simulador...
    start "" "%~dp0index.html"
    pause
    exit /b 1
)

echo [2/3] Instalando PyTorch CPU leve...
"%~dp0.venv\Scripts\python.exe" -m pip install --upgrade pip
"%~dp0.venv\Scripts\python.exe" -m pip install --index-url https://download.pytorch.org/whl/cpu torch torchvision

echo [3/3] Instalando Ultralytics YOLO, OpenCV e Servidor FastAPI...
"%~dp0.venv\Scripts\python.exe" -m pip install -r "%~dp0requirements.txt"

:START_SERVER
echo.
echo [INFO] Iniciando servidor RASTREMEYTAL em http://localhost:8000 ...
start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://localhost:8000'"
"%~dp0.venv\Scripts\python.exe" "%~dp0server.py"
pause
