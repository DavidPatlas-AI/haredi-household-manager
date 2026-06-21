@echo off 
set backup_dir=backup_%date:~-4,4%_%date:~-10,2%_%date:~-7,2%_%time:~0,2%_%time:~3,2% 
mkdir "%backup_dir%" 
xcopy /E /I /Y main_system "%backup_dir%\main_system\" 
echo גיבוי נוצר: %backup_dir% 
