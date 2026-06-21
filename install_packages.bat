@echo off
chcp 65001 >nul
echo ========================================
echo התקנת חבילות Python נדרשות
echo ========================================
echo.

echo התקנת Flask...
python -m pip install flask>=2.3.0

echo.
echo התקנת Flask-CORS...
python -m pip install flask-cors>=4.0.0

echo.
echo התקנת Pandas...
python -m pip install pandas>=2.2.0

echo.
echo התקנת NumPy...
python -m pip install numpy>=1.26.0

echo.
echo התקנת OpenPyXL...
python -m pip install openpyxl>=3.1.0

echo.
echo ========================================
echo ✅ כל החבילות הותקנו בהצלחה!
echo ========================================
pause 