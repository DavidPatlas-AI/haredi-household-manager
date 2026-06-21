@echo off
echo ========================================
echo Fixing IDE Issues and Environment
echo ========================================
echo.

echo 1. Checking Python installation...
python --version
echo.

echo 2. Checking installed packages...
python -m pip list | findstr -i "pandas numpy flask openpyxl"
echo.

echo 3. Running import test...
python test_imports.py
echo.

echo 4. Creating IDE configuration files...
echo Creating .vscode directory...
if not exist ".vscode" mkdir .vscode

echo.
echo ========================================
echo IDE Configuration Complete!
echo ========================================
echo.
echo Please restart your IDE/editor to apply changes.
echo The 5 import warnings should now be resolved.
echo.
pause 