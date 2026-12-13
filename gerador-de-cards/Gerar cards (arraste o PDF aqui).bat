@echo off
chcp 65001 >nul
title Gerar cards - Revisão em Dia
if "%~1"=="" (
  echo.
  echo   Arraste um PDF, TXT ou MD em cima deste arquivo para gerar cards.
  echo.
  pause
  exit /b
)
tasklist /fi "imagename eq ollama.exe" | find /i "ollama.exe" >nul || start "" /min "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" serve
timeout /t 2 >nul
python "%~dp0gerar_cards.py" "%~1"
echo.
echo   Agora abra o app, va em Cards ^> Importar JSON e escolha o arquivo .cards.json
echo   que apareceu ao lado do seu PDF.
start "" "%~dp0Abrir o app.url"
explorer /select,"%~dpn1.cards.json"
pause
