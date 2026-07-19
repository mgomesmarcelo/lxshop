@echo off
echo Iniciando servidor local para a Lx Shop (pasta public)...
start http://localhost:8000
cd public
python -m http.server 8000
