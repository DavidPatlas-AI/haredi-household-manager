@echo off
echo ========================================
echo Budget Management System Setup
echo ========================================
echo.

echo Installing required packages...
python -m pip install flask==2.3.3 flask-cors==4.0.0 pandas==2.1.1 numpy==1.24.3 openpyxl==3.1.2

echo.
echo Testing imports...
python test_imports.py

echo.
echo Setup completed!
echo.
echo To run the server:
echo python budget_server.py
echo.
pause 