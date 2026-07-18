@echo off
echo Iniciando servidor local para a Lx Shop...
start http://localhost:8000
python -m http.server 8000
