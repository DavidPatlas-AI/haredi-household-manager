@echo off
chcp 65001 > nul
echo ========================================
echo בניית קובץ EXE למערכת ניהול תקציב
echo ========================================
echo.

echo 🔍 בודק Python...
python --version
if %errorlevel% neq 0 (
    echo ❌ Python לא נמצא במערכת
    echo אנא התקן Python מ: https://python.org
    pause
    exit /b 1
)

echo.
echo 📦 מתקין PyInstaller...
python -m pip install pyinstaller
if %errorlevel% neq 0 (
    echo ❌ שגיאה בהתקנת PyInstaller
    pause
    exit /b 1
)

echo.
echo 🔨 מתחיל בניית קובץ EXE...
python build_exe.py
if %errorlevel% neq 0 (
    echo ❌ שגיאה בבניית קובץ EXE
    pause
    exit /b 1
)

echo.
echo ✅ הבנייה הושלמה בהצלחה!
echo 📁 הקובץ נמצא בתיקיית dist
echo.
echo 💡 הערה: העתק את כל הקבצים לתיקייה חדשה להפצה
echo.
pause 