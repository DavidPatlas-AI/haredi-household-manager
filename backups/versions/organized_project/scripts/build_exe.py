#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PyInstaller Build Script for Budget Management System
אריזה למערכת ניהול תקציב משפחתי חרדי
"""

import os
import sys
import subprocess
import shutil
from pathlib import Path

def check_pyinstaller():
    """בדיקה אם PyInstaller מותקן"""
    try:
        import PyInstaller
        print("✅ PyInstaller מותקן")
        return True
    except ImportError:
        print("❌ PyInstaller לא מותקן")
        return False

def install_pyinstaller():
    """התקנת PyInstaller"""
    print("📦 מתקין PyInstaller...")
    try:
        subprocess.check_call([sys.executable, "-m", "pip", "install", "pyinstaller"])
        print("✅ PyInstaller הותקן בהצלחה")
        return True
    except subprocess.CalledProcessError as e:
        print(f"❌ שגיאה בהתקנת PyInstaller: {e}")
        return False

def create_spec_file():
    """יצירת קובץ spec ל-PyInstaller"""
    spec_content = '''# -*- mode: python ; coding: utf-8 -*-

block_cipher = None

a = Analysis(
    ['budget_server.py'],
    pathex=[],
    binaries=[],
    datas=[
        ('*.html', '.'),
        ('*.json', '.'),
        ('assets/*', 'assets'),
        ('translations/*', 'translations'),
        ('static/*', 'static'),
        ('templates/*', 'templates'),
    ],
    hiddenimports=[
        'flask',
        'flask_cors',
        'pandas',
        'numpy',
        'openpyxl',
        'werkzeug',
        'jinja2',
        'markupsafe',
        'itsdangerous',
        'click',
        'blinker',
    ],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[],
    win_no_prefer_redirects=False,
    win_private_assemblies=False,
    cipher=block_cipher,
    noarchive=False,
)

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.zipfiles,
    a.datas,
    [],
    name='מערכת_ניהול_תקציב_משפחתי_חרדי',
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,
    upx_exclude=[],
    runtime_tmpdir=None,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
    icon='icon.ico' if os.path.exists('icon.ico') else None,
)
'''
    
    with open('budget_system.spec', 'w', encoding='utf-8') as f:
        f.write(spec_content)
    print("✅ קובץ spec נוצר")

def build_exe():
    """בניית קובץ EXE"""
    print("🔨 מתחיל בניית קובץ EXE...")
    
    # יצירת קובץ spec
    create_spec_file()
    
    # בנייה עם PyInstaller
    try:
        cmd = [
            sys.executable, "-m", "PyInstaller",
            "--onefile",
            "--console",
            "--name=מערכת_ניהול_תקציב_משפחתי_חרדי",
            "--add-data=*.html;.",
            "--add-data=*.json;.",
            "--add-data=assets;assets",
            "--add-data=translations;translations",
            "--add-data=static;static",
            "--add-data=templates;templates",
            "--hidden-import=flask",
            "--hidden-import=flask_cors",
            "--hidden-import=pandas",
            "--hidden-import=numpy",
            "--hidden-import=openpyxl",
            "--hidden-import=werkzeug",
            "--hidden-import=jinja2",
            "--hidden-import=markupsafe",
            "--hidden-import=itsdangerous",
            "--hidden-import=click",
            "--hidden-import=blinker",
            "budget_server.py"
        ]
        
        subprocess.check_call(cmd)
        print("✅ קובץ EXE נוצר בהצלחה!")
        
        # העברה לתיקיית dist
        exe_name = "מערכת_ניהול_תקציב_משפחתי_חרדי.exe"
        if os.path.exists(f"dist/{exe_name}"):
            print(f"📁 הקובץ נמצא ב: dist/{exe_name}")
            return True
        else:
            print("❌ הקובץ לא נמצא בתיקיית dist")
            return False
            
    except subprocess.CalledProcessError as e:
        print(f"❌ שגיאה בבניית קובץ EXE: {e}")
        return False

def create_launcher_script():
    """יצירת סקריפט הפעלה"""
    launcher_content = '''@echo off
chcp 65001 > nul
echo ========================================
echo מערכת ניהול תקציב משפחתי חרדי
echo ========================================
echo.
echo מתחיל את המערכת...
echo.
echo אם יש שגיאה, בדוק:
echo 1. שכל הקבצים נמצאים באותה תיקייה
echo 2. שיש הרשאות כתיבה לתיקייה
echo 3. שדפדפן מותקן במחשב
echo.
echo המערכת תיפתח בדפדפן אוטומטית
echo.
pause
'''
    
    with open('הפעל_מערכת.bat', 'w', encoding='utf-8') as f:
        f.write(launcher_content)
    print("✅ סקריפט הפעלה נוצר")

def create_readme():
    """יצירת קובץ README"""
    readme_content = '''# מערכת ניהול תקציב משפחתי חרדי

## הפעלה
1. לחץ על הקובץ `מערכת_ניהול_תקציב_משפחתי_חרדי.exe`
2. המערכת תיפתח בדפדפן אוטומטית
3. אם הדפדפן לא נפתח, פתח דפדפן וכתובת: http://localhost:5000

## תכונות
- ניהול תקציב משפחתי
- ניהול יועצים עסקיים
- ניהול מטופלים
- תמיכה בקבצי Excel, CSV, Word, WhatsApp
- גיבוי אוטומטי
- ממשק בעברית ויידיש

## קבצים נדרשים
- מערכת_ניהול_תקציב_משפחתי_חרדי.exe
- כל קבצי HTML ו-JSON
- תיקיית assets
- תיקיית translations

## פתרון בעיות
אם המערכת לא עובדת:
1. בדוק שכל הקבצים נמצאים באותה תיקייה
2. הרץ כמנהל מערכת
3. בדוק שהאנטי-וירוס לא חוסם את הקובץ
4. בדוק שיש הרשאות כתיבה לתיקייה

## תמיכה
לשאלות ותמיכה טכנית, פנה למפתח המערכת.
'''
    
    with open('README_EXE.txt', 'w', encoding='utf-8') as f:
        f.write(readme_content)
    print("✅ קובץ README נוצר")

def main():
    """פונקציה ראשית"""
    print("🚀 מתחיל אריזה למערכת ניהול תקציב משפחתי חרדי")
    print("=" * 50)
    
    # בדיקת PyInstaller
    if not check_pyinstaller():
        if not install_pyinstaller():
            print("❌ לא ניתן להתקין PyInstaller")
            return False
    
    # בניית קובץ EXE
    if build_exe():
        # יצירת קבצים נוספים
        create_launcher_script()
        create_readme()
        
        print("\n🎉 האריזה הושלמה בהצלחה!")
        print("📁 הקבצים שנוצרו:")
        print("  - מערכת_ניהול_תקציב_משפחתי_חרדי.exe")
        print("  - הפעל_מערכת.bat")
        print("  - README_EXE.txt")
        print("\n💡 הערה: העתק את כל הקבצים לתיקייה חדשה להפצה")
        return True
    else:
        print("❌ האריזה נכשלה")
        return False

if __name__ == "__main__":
    main() 