@echo off
chcp 65001 >nul
echo ========================================
echo יצירת גרסאות נוספות למערכת
echo ========================================
echo.

echo 1. יצירת תיקיית גרסאות נוספות...
if not exist "additional_versions" mkdir "additional_versions"
if not exist "additional_versions\v3" mkdir "additional_versions\v3"
if not exist "additional_versions\v4" mkdir "additional_versions\v4"
if not exist "additional_versions\v5" mkdir "additional_versions\v5"
if not exist "additional_versions\backup_versions" mkdir "additional_versions\backup_versions"
echo ✅ תיקיות גרסאות נוצרו
echo.

echo 2. יצירת גרסה v3...
copy "budget_server.py" "additional_versions\v3\budget_server_v3.py"
copy "family_budget_system.html" "additional_versions\v3\family_budget_system_v3.html"
copy "מערכת_תקציב_משפחתי_חרדי_מתקדמת.html" "additional_versions\v3\מערכת_תקציב_משפחתי_חרדי_מתקדמת_v3.html"
echo ✅ גרסה v3 נוצרה
echo.

echo 3. יצירת גרסה v4...
copy "budget_server.py" "additional_versions\v4\budget_server_v4.py"
copy "family_budget_system.html" "additional_versions\v4\family_budget_system_v4.html"
copy "מערכת_תקציב_משפחתי_חרדי_מתקדמת.html" "additional_versions\v4\מערכת_תקציב_משפחתי_חרדי_מתקדמת_v4.html"
echo ✅ גרסה v4 נוצרה
echo.

echo 4. יצירת גרסה v5...
copy "budget_server.py" "additional_versions\v5\budget_server_v5.py"
copy "family_budget_system.html" "additional_versions\v5\family_budget_system_v5.html"
copy "מערכת_תקציב_משפחתי_חרדי_מתקדמת.html" "additional_versions\v5\מערכת_תקציב_משפחתי_חרדי_מתקדמת_v5.html"
echo ✅ גרסה v5 נוצרה
echo.

echo 5. יצירת גיבוי של כל הגרסאות...
xcopy /E /I /Y "budget_systems\*" "additional_versions\backup_versions\budget_systems_backup\"
xcopy /E /I /Y "גרסאות_ישנות\*" "additional_versions\backup_versions\old_versions_backup\"
xcopy /E /I /Y "temp_sort\*" "additional_versions\backup_versions\temp_versions_backup\"
xcopy /E /I /Y "מערכות_תקציב\*" "additional_versions\backup_versions\current_versions_backup\"
echo ✅ גיבוי גרסאות נוצר
echo.

echo 6. יצירת קובץ README לגרסאות...
echo # גרסאות נוספות למערכת תקציב משפחתי > "additional_versions\README_גרסאות.md"
echo. >> "additional_versions\README_גרסאות.md"
echo ## מבנה הגרסאות: >> "additional_versions\README_גרסאות.md"
echo - **v3/**: גרסה 3 של המערכת >> "additional_versions\README_גרסאות.md"
echo - **v4/**: גרסה 4 של המערכת >> "additional_versions\README_גרסאות.md"
echo - **v5/**: גרסה 5 של המערכת >> "additional_versions\README_גרסאות.md"
echo - **backup_versions/**: גיבוי של כל הגרסאות הקיימות >> "additional_versions\README_גרסאות.md"
echo. >> "additional_versions\README_גרסאות.md"
echo ## הוראות שימוש: >> "additional_versions\README_גרסאות.md"
echo 1. בחר את הגרסה הרצויה >> "additional_versions\README_גרסאות.md"
echo 2. העתק את הקבצים לתיקייה הראשית >> "additional_versions\README_גרסאות.md"
echo 3. הרץ את המערכת >> "additional_versions\README_גרסאות.md"
echo ✅ קובץ README לגרסאות נוצר
echo.

echo 7. יצירת סקריפט הפעלה לכל גרסה...
echo @echo off > "additional_versions\run_v3.bat"
echo cd v3 >> "additional_versions\run_v3.bat"
echo python budget_server_v3.py >> "additional_versions\run_v3.bat"
echo pause >> "additional_versions\run_v3.bat"

echo @echo off > "additional_versions\run_v4.bat"
echo cd v4 >> "additional_versions\run_v4.bat"
echo python budget_server_v4.py >> "additional_versions\run_v4.bat"
echo pause >> "additional_versions\run_v4.bat"

echo @echo off > "additional_versions\run_v5.bat"
echo cd v5 >> "additional_versions\run_v5.bat"
echo python budget_server_v5.py >> "additional_versions\run_v5.bat"
echo pause >> "additional_versions\run_v5.bat"
echo ✅ סקריפטי הפעלה נוצרו
echo.

echo ========================================
echo ✅ יצירת גרסאות נוספות הושלמה!
echo ========================================
echo.
echo 📁 הגרסאות החדשות נמצאות ב: additional_versions
echo 🚀 להפעלת גרסה v3: additional_versions\run_v3.bat
echo 🚀 להפעלת גרסה v4: additional_versions\run_v4.bat
echo 🚀 להפעלת גרסה v5: additional_versions\run_v5.bat
echo 📚 לקריאת הוראות: additional_versions\README_גרסאות.md
echo.
echo כל הגרסאות נשמרו - שום דבר לא נמחק!
echo.
pause 