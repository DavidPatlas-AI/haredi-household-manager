@echo off
chcp 65001 >nul
echo ========================================
echo תיקון כל הבעיות אחרי ארגון הפרויקט
echo ========================================
echo.

echo 1️⃣ בדיקת Python...
python --version
if %errorlevel% neq 0 (
    echo ❌ Python לא נמצא! אנא התקן Python
    pause
    exit /b 1
)
echo ✅ Python נמצא

echo.
echo 2️⃣ התקנת חבילות נדרשות...
python -m pip install flask>=2.3.0 flask-cors>=4.0.0 pandas>=2.2.0 numpy>=1.26.0 openpyxl>=3.1.0

echo.
echo 3️⃣ בדיקת ייבוא חבילות...
python test_imports.py

echo.
echo 4️⃣ יצירת קבצי תצורה...
if not exist ".vscode" mkdir ".vscode"

echo.
echo 5️⃣ הפעלת המערכת...
echo 🌐 המערכת תיפתח ב: http://localhost:5000
echo 💡 לחץ Ctrl+C לעצירה
echo.
python budget_system_simple.py

pause 