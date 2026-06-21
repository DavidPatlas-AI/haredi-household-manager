@echo off
echo Installing required packages...
python -m pip install -r requirements.txt
echo.
echo Testing imports...
python test_imports.py
pause 