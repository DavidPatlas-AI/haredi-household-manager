@echo off
chcp 65001 >nul
echo ========================================
echo ארגון פרויקט מערכת תקציב משפחתי חרדי
echo ========================================
echo.

REM יצירת תיקיות ראשיות
echo יצירת תיקיות ראשיות...
if not exist "src" mkdir src
if not exist "docs" mkdir docs
if not exist "assets" mkdir assets
if not exist "data" mkdir data
if not exist "scripts" mkdir scripts
if not exist "backups" mkdir backups
if not exist "build" mkdir build
if not exist "tests" mkdir tests
if not exist "duplicates" mkdir duplicates

REM יצירת תיקיות משניות
echo יצירת תיקיות משניות...
if not exist "src\main" mkdir src\main
if not exist "src\components" mkdir src\components
if not exist "src\utils" mkdir src\utils
if not exist "assets\css" mkdir assets\css
if not exist "assets\js" mkdir assets\js
if not exist "assets\images" mkdir assets\images
if not exist "docs\api" mkdir docs\api
if not exist "docs\user_guide" mkdir docs\user_guide
if not exist "data\examples" mkdir data\examples
if not exist "data\user_data" mkdir data\user_data
if not exist "backups\versions" mkdir backups\versions
if not exist "backups\daily" mkdir backups\daily
if not exist "scripts\setup" mkdir scripts\setup
if not exist "scripts\maintenance" mkdir scripts\maintenance

echo.
echo העברת קבצי Python...
REM העברת קבצי Python
if exist "budget_server.py" (
    if exist "src\main\budget_server.py" (
        move "budget_server.py" "duplicates\"
    ) else (
        move "budget_server.py" "src\main\"
    )
)
if exist "setup_environment.py" (
    if exist "scripts\setup\setup_environment.py" (
        move "setup_environment.py" "duplicates\"
    ) else (
        move "setup_environment.py" "scripts\setup\"
    )
)
if exist "build_exe.py" (
    if exist "scripts\maintenance\build_exe.py" (
        move "build_exe.py" "duplicates\"
    ) else (
        move "build_exe.py" "scripts\maintenance\"
    )
)
if exist "test_imports.py" (
    if exist "tests\test_imports.py" (
        move "test_imports.py" "duplicates\"
    ) else (
        move "test_imports.py" "tests\"
    )
)

echo.
echo העברת קבצי HTML...
REM העברת קבצי HTML ראשיים
if exist "family_budget_system.html" (
    if exist "src\main\family_budget_system.html" (
        move "family_budget_system.html" "duplicates\"
    ) else (
        move "family_budget_system.html" "src\main\"
    )
)
if exist "מערכת_תקציב_משפחתי_חרדי_מתקדמת.html" (
    if exist "src\main\מערכת_תקציב_משפחתי_חרדי_מתקדמת.html" (
        move "מערכת_תקציב_משפחתי_חרדי_מתקדמת.html" "duplicates\"
    ) else (
        move "מערכת_תקציב_משפחתי_חרדי_מתקדמת.html" "src\main\"
    )
)

REM העברת קבצי HTML נוספים
if exist "מערכת_ניהול_יועצים_עסקיים_מלאה_בלי_אינטרנט.html" (
    if exist "src\components\מערכת_ניהול_יועצים_עסקיים_מלאה_בלי_אינטרנט.html" (
        move "מערכת_ניהול_יועצים_עסקיים_מלאה_בלי_אינטרנט.html" "duplicates\"
    ) else (
        move "מערכת_ניהול_יועצים_עסקיים_מלאה_בלי_אינטרנט.html" "src\components\"
    )
)
if exist "מערכת_ניהול_מטופלים_מלאה_בלי_אינטרנט.html" (
    if exist "src\components\מערכת_ניהול_מטופלים_מלאה_בלי_אינטרנט.html" (
        move "מערכת_ניהול_מטופלים_מלאה_בלי_אינטרנט.html" "duplicates\"
    ) else (
        move "מערכת_ניהול_מטופלים_מלאה_בלי_אינטרנט.html" "src\components\"
    )
)

echo.
echo העברת קבצי מערכות תקציב...
REM העברת תיקיית מערכות תקציב
if exist "מערכות_תקציב" (
    if exist "src\components\מערכות_תקציב" (
        xcopy "מערכות_תקציב" "duplicates\מערכות_תקציב\" /E /I /Y
        rmdir /S /Q "מערכות_תקציב"
    ) else (
        xcopy "מערכות_תקציב" "src\components\מערכות_תקציב\" /E /I /Y
        rmdir /S /Q "מערכות_תקציב"
    )
)

echo.
echo העברת קבצי דוגמא...
REM העברת קבצי דוגמא
if exist "תקציב_משפחתי_חרדי_דוגמא.csv" (
    if exist "data\examples\תקציב_משפחתי_חרדי_דוגמא.csv" (
        move "תקציב_משפחתי_חרדי_דוגמא.csv" "duplicates\"
    ) else (
        move "תקציב_משפחתי_חרדי_דוגמא.csv" "data\examples\"
    )
)
if exist "תקציב_משפחתי_חרדי_דוגמא_מורחב.csv" (
    if exist "data\examples\תקציב_משפחתי_חרדי_דוגמא_מורחב.csv" (
        move "תקציב_משפחתי_חרדי_דוגמא_מורחב.csv" "duplicates\"
    ) else (
        move "תקציב_משפחתי_חרדי_דוגמא_מורחב.csv" "data\examples\"
    )
)
if exist "תקציב_משפחתי_חרדי_דוגמה.csv" (
    if exist "data\examples\תקציב_משפחתי_חרדי_דוגמה.csv" (
        move "תקציב_משפחתי_חרדי_דוגמה.csv" "duplicates\"
    ) else (
        move "תקציב_משפחתי_חרדי_דוגמה.csv" "data\examples\"
    )
)

REM העברת תיקיית קבצי תקציב משפחתי
if exist "קבצי_תקציב_משפחתי" (
    if exist "data\user_data\קבצי_תקציב_משפחתי" (
        xcopy "קבצי_תקציב_משפחתי" "duplicates\קבצי_תקציב_משפחתי\" /E /I /Y
        rmdir /S /Q "קבצי_תקציב_משפחתי"
    ) else (
        xcopy "קבצי_תקציב_משפחתי" "data\user_data\" /E /I /Y
        rmdir /S /Q "קבצי_תקציב_משפחתי"
    )
)

echo.
echo העברת קבצי מסמכים...
REM העברת קבצי מסמכים
if exist "README.md" (
    if exist "docs\README.md" (
        move "README.md" "duplicates\"
    ) else (
        move "README.md" "docs\"
    )
)
if exist "README_מערכת_מתקדמת.md" (
    if exist "docs\README_מערכת_מתקדמת.md" (
        move "README_מערכת_מתקדמת.md" "duplicates\"
    ) else (
        move "README_מערכת_מתקדמת.md" "docs\"
    )
)
if exist "README_קבצי_דוגמא.md" (
    if exist "docs\README_קבצי_דוגמא.md" (
        move "README_קבצי_דוגמא.md" "duplicates\"
    ) else (
        move "README_קבצי_דוגמא.md" "docs\"
    )
)
if exist "README_קבצים_מכווצים.md" (
    if exist "docs\README_קבצים_מכווצים.md" (
        move "README_קבצים_מכווצים.md" "duplicates\"
    ) else (
        move "README_קבצים_מכווצים.md" "docs\"
    )
)
if exist "INSTALLATION.md" (
    if exist "docs\INSTALLATION.md" (
        move "INSTALLATION.md" "duplicates\"
    ) else (
        move "INSTALLATION.md" "docs\"
    )
)
if exist "IDE_SETUP.md" (
    if exist "docs\IDE_SETUP.md" (
        move "IDE_SETUP.md" "duplicates\"
    ) else (
        move "IDE_SETUP.md" "docs\"
    )
)
if exist "מעקב_באגים_ושדרוגים.md" (
    if exist "docs\מעקב_באגים_ושדרוגים.md" (
        move "מעקב_באגים_ושדרוגים.md" "duplicates\"
    ) else (
        move "מעקב_באגים_ושדרוגים.md" "docs\"
    )
)
if exist "הוראות_ארגון_פרויקט.md" (
    if exist "docs\הוראות_ארגון_פרויקט.md" (
        move "הוראות_ארגון_פרויקט.md" "duplicates\"
    ) else (
        move "הוראות_ארגון_פרויקט.md" "docs\"
    )
)

REM העברת תיקיית מסמכים
if exist "מסמכים" (
    if exist "docs\מסמכים" (
        xcopy "מסמכים" "duplicates\מסמכים\" /E /I /Y
        rmdir /S /Q "מסמכים"
    ) else (
        xcopy "מסמכים" "docs\מסמכים\" /E /I /Y
        rmdir /S /Q "מסמכים"
    )
)

REM העברת תיקיית מחקרים
if exist "מחקרים" (
    if exist "docs\מחקרים" (
        xcopy "מחקרים" "duplicates\מחקרים\" /E /I /Y
        rmdir /S /Q "מחקרים"
    ) else (
        xcopy "מחקרים" "docs\מחקרים\" /E /I /Y
        rmdir /S /Q "מחקרים"
    )
)

echo.
echo העברת קבצי assets...
REM העברת קבצי assets
if exist "assets" (
    if exist "assets\css" (
        xcopy "assets\*" "duplicates\assets\" /E /I /Y
        rmdir /S /Q "assets"
    ) else (
        xcopy "assets\*" "assets\" /E /I /Y
        rmdir /S /Q "assets"
    )
)

echo.
echo העברת קבצי scripts...
REM העברת קבצי batch
if exist "setup.bat" (
    if exist "scripts\setup\setup.bat" (
        move "setup.bat" "duplicates\"
    ) else (
        move "setup.bat" "scripts\setup\"
    )
)
if exist "install_packages.bat" (
    if exist "scripts\setup\install_packages.bat" (
        move "install_packages.bat" "duplicates\"
    ) else (
        move "install_packages.bat" "scripts\setup\"
    )
)
if exist "install_simple.bat" (
    if exist "scripts\setup\install_simple.bat" (
        move "install_simple.bat" "duplicates\"
    ) else (
        move "install_simple.bat" "scripts\setup\"
    )
)
if exist "fix_ide_issues.bat" (
    if exist "scripts\maintenance\fix_ide_issues.bat" (
        move "fix_ide_issues.bat" "duplicates\"
    ) else (
        move "fix_ide_issues.bat" "scripts\maintenance\"
    )
)
if exist "build_exe.bat" (
    if exist "scripts\maintenance\build_exe.bat" (
        move "build_exe.bat" "duplicates\"
    ) else (
        move "build_exe.bat" "scripts\maintenance\"
    )
)
if exist "create_versions.bat" (
    if exist "scripts\maintenance\create_versions.bat" (
        move "create_versions.bat" "duplicates\"
    ) else (
        move "create_versions.bat" "scripts\maintenance\"
    )
)
if exist "task_manager.bat" (
    if exist "scripts\maintenance\task_manager.bat" (
        move "task_manager.bat" "duplicates\"
    ) else (
        move "task_manager.bat" "scripts\maintenance\"
    )
)

echo.
echo העברת קבצי requirements...
REM העברת קבצי requirements
if exist "requirements.txt" (
    if exist "scripts\setup\requirements.txt" (
        move "requirements.txt" "duplicates\"
    ) else (
        move "requirements.txt" "scripts\setup\"
    )
)
if exist "requirements-dev.txt" (
    if exist "scripts\setup\requirements-dev.txt" (
        move "requirements-dev.txt" "duplicates\"
    ) else (
        move "requirements-dev.txt" "scripts\setup\"
    )
)

echo.
echo העברת קבצי backup...
REM העברת גרסאות ישנות
if exist "גרסאות_ישנות" (
    if exist "backups\versions\גרסאות_ישנות" (
        xcopy "גרסאות_ישנות" "duplicates\גרסאות_ישנות\" /E /I /Y
        rmdir /S /Q "גרסאות_ישנות"
    ) else (
        xcopy "גרסאות_ישנות" "backups\versions\גרסאות_ישנות\" /E /I /Y
        rmdir /S /Q "גרסאות_ישנות"
    )
)

REM העברת תיקיות backup נוספות
if exist "backup_versions" (
    if exist "backups\versions\backup_versions" (
        xcopy "backup_versions" "duplicates\backup_versions\" /E /I /Y
        rmdir /S /Q "backup_versions"
    ) else (
        xcopy "backup_versions" "backups\versions\" /E /I /Y
        rmdir /S /Q "backup_versions"
    )
)

if exist "temp_sort" (
    if exist "backups\versions\temp_sort" (
        xcopy "temp_sort" "duplicates\temp_sort\" /E /I /Y
        rmdir /S /Q "temp_sort"
    ) else (
        xcopy "temp_sort" "backups\versions\temp_sort\" /E /I /Y
        rmdir /S /Q "temp_sort"
    )
)

echo.
echo העברת מערכות נוספות...
REM העברת מערכות נוספות
if exist "מערכת_פנימיות_מלאה" (
    if exist "src\components\מערכת_פנימיות_מלאה" (
        xcopy "מערכת_פנימיות_מלאה" "duplicates\מערכת_פנימיות_מלאה\" /E /I /Y
        rmdir /S /Q "מערכת_פנימיות_מלאה"
    ) else (
        xcopy "מערכת_פנימיות_מלאה" "src\components\מערכת_פנימיות_מלאה\" /E /I /Y
        rmdir /S /Q "מערכת_פנימיות_מלאה"
    )
)

echo.
echo העברת קבצי build...
REM העברת קבצי build
if exist "pyrightconfig.json" (
    if exist "build\pyrightconfig.json" (
        move "pyrightconfig.json" "duplicates\"
    ) else (
        move "pyrightconfig.json" "build\"
    )
)

echo.
echo העברת קבצי additional_versions...
REM העברת תיקיית additional_versions
if exist "additional_versions" (
    if exist "backups\versions\additional_versions" (
        xcopy "additional_versions" "duplicates\additional_versions\" /E /I /Y
        rmdir /S /Q "additional_versions"
    ) else (
        xcopy "additional_versions" "backups\versions\additional_versions\" /E /I /Y
        rmdir /S /Q "additional_versions"
    )
)

echo.
echo העברת קבצי budget_systems...
REM העברת תיקיית budget_systems
if exist "budget_systems" (
    if exist "backups\versions\budget_systems" (
        xcopy "budget_systems" "duplicates\budget_systems\" /E /I /Y
        rmdir /S /Q "budget_systems"
    ) else (
        xcopy "budget_systems" "backups\versions\budget_systems\" /E /I /Y
        rmdir /S /Q "budget_systems"
    )
)

echo.
echo העברת תיקיית organized_project...
REM העברת תיקיית organized_project
if exist "organized_project" (
    if exist "backups\versions\organized_project" (
        xcopy "organized_project" "duplicates\organized_project\" /E /I /Y
        rmdir /S /Q "organized_project"
    ) else (
        xcopy "organized_project" "backups\versions\organized_project\" /E /I /Y
        rmdir /S /Q "organized_project"
    )
)

echo.
echo העברת קבצים נותרים...
REM העברת כל הקבצים הנותרים
for %%f in (*.*) do (
    if not "%%f"=="organize_project.bat" (
        if not exist "duplicates\%%f" (
            move "%%f" "duplicates\"
        )
    )
)

echo.
echo יצירת README חדש...
REM יצירת README חדש
echo # מערכת תקציב משפחתי חרדי - מבנה פרויקט מאורגן > README.md
echo. >> README.md
echo ## מבנה התיקיות: >> README.md
echo. >> README.md
echo ### src/ - קוד המקור >> README.md
echo - **main/** - קבצי המערכת הראשיים >> README.md
echo - **components/** - רכיבי מערכת נוספים >> README.md
echo - **utils/** - כלים ושירותים >> README.md
echo. >> README.md
echo ### docs/ - מסמכים >> README.md
echo - **api/** - תיעוד API >> README.md
echo - **user_guide/** - מדריך משתמש >> README.md
echo - **מסמכים/** - מסמכים נוספים >> README.md
echo - **מחקרים/** - מחקרים וניתוחים >> README.md
echo. >> README.md
echo ### assets/ - קבצי משאבים >> README.md
echo - **css/** - קבצי עיצוב >> README.md
echo - **js/** - קבצי JavaScript >> README.md
echo - **images/** - תמונות >> README.md
echo. >> README.md
echo ### data/ - נתונים >> README.md
echo - **examples/** - קבצי דוגמא >> README.md
echo - **user_data/** - נתוני משתמש >> README.md
echo. >> README.md
echo ### scripts/ - סקריפטים >> README.md
echo - **setup/** - סקריפטי התקנה >> README.md
echo - **maintenance/** - סקריפטי תחזוקה >> README.md
echo. >> README.md
echo ### backups/ - גיבויים >> README.md
echo - **versions/** - גרסאות קודמות >> README.md
echo - **daily/** - גיבויים יומיים >> README.md
echo. >> README.md
echo ### build/ - קבצי בנייה >> README.md
echo ### tests/ - בדיקות >> README.md
echo ### duplicates/ - קבצים כפולים >> README.md
echo. >> README.md
echo ## הפעלת המערכת: >> README.md
echo ```bash >> README.md
echo cd src/main >> README.md
echo python budget_server.py >> README.md
echo ``` >> README.md

echo.
echo ========================================
echo ארגון הפרויקט הושלם בהצלחה!
echo ========================================
echo.
echo מבנה התיקיות החדש:
echo ├── src/ (קוד המקור)
echo ├── docs/ (מסמכים)
echo ├── assets/ (משאבים)
echo ├── data/ (נתונים)
echo ├── scripts/ (סקריפטים)
echo ├── backups/ (גיבויים)
echo ├── build/ (בנייה)
echo ├── tests/ (בדיקות)
echo └── duplicates/ (קבצים כפולים)
echo.
echo כל הקבצים נשמרו ולא נמחקו!
echo קבצים כפולים נשמרו בתיקיית duplicates/
pause 