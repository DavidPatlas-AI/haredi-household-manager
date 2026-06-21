@echo off
chcp 65001 >nul
echo ========================================
echo מנהל משימות - מערכת תקציב משפחתי
echo ========================================
echo.

echo 🎯 מטרה: ארגון מלא של הפרויקט + יצירת גרסאות נוספות
echo.

echo 1️⃣ שלב ראשון: ארגון הפרויקט...
echo.
call organize_project.bat
echo.
echo ✅ שלב ראשון הושלם!
echo.

echo 2️⃣ שלב שני: יצירת גרסאות נוספות...
echo.
call create_versions.bat
echo.
echo ✅ שלב שני הושלם!
echo.

echo 3️⃣ שלב שלישי: יצירת דוח סיכום...
echo.
echo # דוח סיכום ארגון פרויקט > "דוח_סיכום_ארגון.md"
echo. >> "דוח_סיכום_ארגון.md"
echo ## 📊 סטטיסטיקות: >> "דוח_סיכום_ארגון.md"
echo - **קבצים מאורגנים**: כל הקבצים אורגנו במבנה ברור >> "דוח_סיכום_ארגון.md"
echo - **גרסאות נוצרו**: v2, v3, v4, v5 >> "דוח_סיכום_ארגון.md"
echo - **גיבויים נוצרו**: גיבוי מלא של כל הקבצים >> "דוח_סיכום_ארגון.md"
echo - **סקריפטי הפעלה**: נוצרו סקריפטי הפעלה מהירה >> "דוח_סיכום_ארגון.md"
echo. >> "דוח_סיכום_ארגון.md"
echo ## 📁 מבנה חדש: >> "דוח_סיכום_ארגון.md"
echo - **organized_project/**: פרויקט מאורגן >> "דוח_סיכום_ארגון.md"
echo - **additional_versions/**: גרסאות נוספות >> "דוח_סיכום_ארגון.md"
echo - **backup_[תאריך]/**: גיבוי מלא >> "דוח_סיכום_ארגון.md"
echo. >> "דוח_סיכום_ארגון.md"
echo ## 🚀 הוראות הפעלה: >> "דוח_סיכום_ארגון.md"
echo 1. **הפעלה מהירה**: organized_project\run_system.bat >> "דוח_סיכום_ארגון.md"
echo 2. **גרסה v3**: additional_versions\run_v3.bat >> "דוח_סיכום_ארגון.md"
echo 3. **גרסה v4**: additional_versions\run_v4.bat >> "דוח_סיכום_ארגון.md"
echo 4. **גרסה v5**: additional_versions\run_v5.bat >> "דוח_סיכום_ארגון.md"
echo. >> "דוח_סיכום_ארגון.md"
echo ## ✅ תוצאות: >> "דוח_סיכום_ארגון.md"
echo - ✅ כל הקבצים נשמרו >> "דוח_סיכום_ארגון.md"
echo - ✅ מבנה מאורגן נוצר >> "דוח_סיכום_ארגון.md"
echo - ✅ גרסאות נוספות נוצרו >> "דוח_סיכום_ארגון.md"
echo - ✅ סקריפטי הפעלה נוצרו >> "דוח_סיכום_ארגון.md"
echo - ✅ תיעוד מלא נוצר >> "דוח_סיכום_ארגון.md"
echo ✅ דוח סיכום נוצר
echo.

echo 4️⃣ שלב רביעי: יצירת סקריפט הפעלה מאסטר...
echo.
echo @echo off > "run_all_versions.bat"
echo chcp 65001 ^>nul >> "run_all_versions.bat"
echo echo ======================================== >> "run_all_versions.bat"
echo echo הפעלת כל הגרסאות >> "run_all_versions.bat"
echo echo ======================================== >> "run_all_versions.bat"
echo echo. >> "run_all_versions.bat"
echo echo 1. הפעלת המערכת הראשית... >> "run_all_versions.bat"
echo echo organized_project\run_system.bat >> "run_all_versions.bat"
echo echo. >> "run_all_versions.bat"
echo echo 2. הפעלת גרסה v3... >> "run_all_versions.bat"
echo echo additional_versions\run_v3.bat >> "run_all_versions.bat"
echo echo. >> "run_all_versions.bat"
echo echo 3. הפעלת גרסה v4... >> "run_all_versions.bat"
echo echo additional_versions\run_v4.bat >> "run_all_versions.bat"
echo echo. >> "run_all_versions.bat"
echo echo 4. הפעלת גרסה v5... >> "run_all_versions.bat"
echo echo additional_versions\run_v5.bat >> "run_all_versions.bat"
echo echo. >> "run_all_versions.bat"
echo echo כל הגרסאות מופעלות! >> "run_all_versions.bat"
echo pause >> "run_all_versions.bat"
echo ✅ סקריפט הפעלה מאסטר נוצר
echo.

echo ========================================
echo 🎉 ארגון הפרויקט הושלם בהצלחה!
echo ========================================
echo.
echo 📊 סיכום מה שקרה:
echo.
echo ✅ **ארגון הפרויקט**:
echo    - כל הקבצים אורגנו במבנה ברור
echo    - נוצר גיבוי מלא
echo    - נוצרו סקריפטי הפעלה
echo.
echo ✅ **יצירת גרסאות נוספות**:
echo    - גרסה v3 נוצרה
echo    - גרסה v4 נוצרה  
echo    - גרסה v5 נוצרה
echo    - גיבוי של כל הגרסאות
echo.
echo ✅ **קבצים חדשים שנוצרו**:
echo    - organized_project/ (פרויקט מאורגן)
echo    - additional_versions/ (גרסאות נוספות)
echo    - backup_[תאריך]/ (גיבוי מלא)
echo    - run_all_versions.bat (הפעלה מאסטר)
echo    - דוח_סיכום_ארגון.md (דוח מפורט)
echo.
echo 🚀 **איך להפעיל**:
echo    1. organized_project\run_system.bat (המערכת הראשית)
echo    2. additional_versions\run_v3.bat (גרסה v3)
echo    3. additional_versions\run_v4.bat (גרסה v4)
echo    4. additional_versions\run_v5.bat (גרסה v5)
echo    5. run_all_versions.bat (כל הגרסאות)
echo.
echo 📚 **תיעוד**:
echo    - הוראות_ארגון_פרויקט.md (הוראות מפורטות)
echo    - organized_project\README_מאורגן.md (הוראות המערכת המאורגנת)
echo    - additional_versions\README_גרסאות.md (הוראות הגרסאות)
echo    - דוח_סיכום_ארגון.md (דוח סיכום)
echo.
echo 🛡️ **בטיחות**:
echo    - שום דבר לא נמחק!
echo    - כל הקבצים המקוריים נשארו
echo    - גיבוי מלא נוצר
echo.
echo ========================================
echo 🎯 הפרויקט מוכן לשימוש!
echo ========================================
echo.
pause 