@echo off
echo Installing packages individually to avoid compilation issues...
echo.

echo Installing numpy first...
python -m pip install numpy>=1.26.0

echo.
echo Installing pandas...
python -m pip install pandas>=2.2.0

echo.
echo Installing flask...
python -m pip install flask==3.0.0

echo.
echo Installing flask-cors...
python -m pip install flask-cors==4.0.0

echo.
echo Installing openpyxl...
python -m pip install openpyxl==3.1.2

echo.
echo Testing imports...
python test_imports.py

pause 