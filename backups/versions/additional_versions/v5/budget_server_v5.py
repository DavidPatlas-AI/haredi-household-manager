# Import required packages with error handling
try:
    from flask import Flask, jsonify, send_from_directory, request, render_template_string, send_file # type: ignore
    from flask_cors import CORS # type: ignore
    import pandas as pd # type: ignore
    import numpy as np # type: ignore
except ImportError as e:
    print("❌ Error importing required packages:")
    print(f"   {e}")
    print("\n📦 Please install required packages:")
    print("   pip install flask flask-cors pandas numpy openpyxl")
    print("\n🔧 Or run the setup script:")
    print("   python setup_environment.py")
    sys.exit(1)

import os
import glob
import json
import sys
from datetime import datetime
import tempfile
import shutil

app = Flask(__name__)
CORS(app)

# Configuration
SCAN_DIRECTORY = "./קבצי_תקציב_משפחתי"
ANALYSIS_DIRECTORY = "./ניתוח_נתונים"
ASSETS_DIRECTORY = "./assets"

# יצירת תיקיות אם לא קיימות
os.makedirs(SCAN_DIRECTORY, exist_ok=True)
os.makedirs(ANALYSIS_DIRECTORY, exist_ok=True)
os.makedirs(ASSETS_DIRECTORY, exist_ok=True)

@app.route('/')
def home():
    """דף הבית - מערכת ניהול תקציב משפחתי חרדי"""
    return render_template_string("""
    <!DOCTYPE html>
    <html lang="he" dir="rtl">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>מערכת ניהול תקציב משפחתי חרדי</title>
        <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.1.3/dist/css/bootstrap.min.css" rel="stylesheet">
        <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet">
        <script src="/assets/js/chart.min.js"></script>
        <script src="/assets/js/papaparse.min.js"></script>
        <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; }
            .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; }
            .card { border-radius: 15px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1); }
            .btn-primary { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border: none; }
            .stats-card { background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); color: white; }
        </style>
    </head>
    <body>
        <div class="header py-4">
            <div class="container">
                <div class="row align-items-center">
                    <div class="col-md-8">
                        <h1 class="text-center mb-0" id="mainTitle">
                            <i class="fas fa-coins me-2"></i>
                            מערכת ניהול תקציב משפחתי חרדי
                        </h1>
                        <p class="text-center mb-0 mt-2" id="mainSubtitle">ניהול חכם של הכנסות והוצאות המשפחה</p>
                    </div>
                    <div class="col-md-4 text-end">
                        <div class="btn-group" role="group">
                            <button type="button" class="btn btn-outline-light btn-sm" onclick="changeLanguage('he')" id="btnHe">עברית</button>
                            <button type="button" class="btn btn-outline-light btn-sm" onclick="changeLanguage('yi')" id="btnYi">יידיש</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="container mt-4">
            <!-- סטטיסטיקות מהירות -->
            <div class="row mb-4">
                <div class="col-md-3">
                    <div class="card stats-card text-center">
                        <div class="card-body">
                            <i class="fas fa-file-csv fa-2x mb-2"></i>
                            <h5 id="totalFiles">0</h5>
                            <p class="mb-0">קבצי תקציב</p>
                        </div>
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="card stats-card text-center">
                        <div class="card-body">
                            <i class="fas fa-chart-line fa-2x mb-2"></i>
                            <h5 id="totalRows">0</h5>
                            <p class="mb-0">רשומות נתונים</p>
                        </div>
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="card stats-card text-center">
                        <div class="card-body">
                            <i class="fas fa-shekel-sign fa-2x mb-2"></i>
                            <h5 id="totalIncome">₪0</h5>
                            <p class="mb-0">סה"כ הכנסות</p>
                        </div>
                    </div>
                </div>
                <div class="col-md-3">
                    <div class="card stats-card text-center">
                        <div class="card-body">
                            <i class="fas fa-receipt fa-2x mb-2"></i>
                            <h5 id="totalExpenses">₪0</h5>
                            <p class="mb-0">סה"כ הוצאות</p>
                        </div>
                    </div>
                </div>
            </div>

            <!-- כפתורי פעולה -->
            <div class="row mb-4">
                <div class="col-md-6">
                    <div class="card">
                        <div class="card-header">
                            <h5><i class="fas fa-upload me-2"></i>העלאת קבצים</h5>
                        </div>
                        <div class="card-body">
                            <button class="btn btn-primary w-100 mb-2" onclick="scanFiles()" 
                                    data-bs-toggle="tooltip" data-bs-placement="top" 
                                    title="סרוק את תיקיית קבצי התקציב לזיהוי קבצי CSV ו-Excel">
                                <i class="fas fa-search me-2"></i>סרוק קבצי תקציב
                            </button>
                            <button class="btn btn-success w-100 mb-2" onclick="showUploadForm()"
                                    data-bs-toggle="tooltip" data-bs-placement="top" 
                                    title="הוסף רשומה חדשה לקובץ התקציב הקיים או צור קובץ חדש">
                                <i class="fas fa-plus me-2"></i>הוסף רשומה חדשה
                            </button>
                            <button class="btn btn-info w-100" onclick="showNedreiImport()"
                                    data-bs-toggle="tooltip" data-bs-placement="top" 
                                    title="ייבוא קבצים מנדרים פלוס">
                                <i class="fas fa-upload me-2"></i>ייבוא מנדרים פלוס
                            </button>
                            <div class="mt-2">
                                <small class="text-muted">
                                    <i class="fas fa-info-circle me-1"></i>
                                    הכנס את קבצי ה-CSV/Excel שלך לתיקייה "קבצי_תקציב_משפחתי"
                                </small>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="card">
                        <div class="card-header">
                            <h5><i class="fas fa-chart-pie me-2"></i>ניתוח נתונים</h5>
                        </div>
                        <div class="card-body">
                            <button class="btn btn-info w-100 mb-2" onclick="analyzeData()"
                                    data-bs-toggle="tooltip" data-bs-placement="top" 
                                    title="צפה בניתוח מתקדם של נתוני התקציב עם גרפים וסטטיסטיקות">
                                <i class="fas fa-chart-bar me-2"></i>ניתוח מתקדם
                            </button>
                            <button class="btn btn-warning w-100 mb-2" onclick="exportReport()"
                                    data-bs-toggle="tooltip" data-bs-placement="top" 
                                    title="ייצא דוח מפורט של התקציב בפורמט Excel או PDF">
                                <i class="fas fa-download me-2"></i>ייצא דוח
                            </button>
                            <button class="btn btn-success w-100" onclick="generateCharityReport()"
                                    data-bs-toggle="tooltip" data-bs-placement="top" 
                                    title="צור דוח צדקה למס הכנסה">
                                <i class="fas fa-hand-holding-heart me-2"></i>דוח צדקה למס הכנסה
                            </button>
                            <div class="mt-2">
                                <small class="text-muted">
                                    <i class="fas fa-lightbulb me-1"></i>
                                    הגרפים מתעדכנים אוטומטית כל 30 שניות
                                </small>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- דשבורד דינמי -->
            <div class="row mb-4">
                <div class="col-md-6">
                    <div class="card">
                        <div class="card-header">
                            <h5><i class="fas fa-chart-pie me-2"></i>הוצאות לפי קטגוריה</h5>
                        </div>
                        <div class="card-body">
                            <canvas id="categoryChart" width="400" height="300"></canvas>
                        </div>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="card">
                        <div class="card-header">
                            <h5><i class="fas fa-chart-line me-2"></i>הכנסות והוצאות חודשיות</h5>
                        </div>
                        <div class="card-body">
                            <canvas id="monthlyChart" width="400" height="300"></canvas>
                        </div>
                    </div>
                </div>
            </div>

            <!-- תצוגה יומית/חודשית -->
            <div class="row mb-4">
                <div class="col-md-12">
                    <div class="card">
                        <div class="card-header">
                            <div class="row align-items-center">
                                <div class="col-md-6">
                                    <h5><i class="fas fa-calendar me-2"></i>תצוגה יומית/חודשית</h5>
                                </div>
                                <div class="col-md-6 text-end">
                                    <div class="btn-group me-2" role="group">
                                        <button type="button" class="btn btn-outline-primary btn-sm" onclick="changeView('daily')" id="btnDaily">יומי</button>
                                        <button type="button" class="btn btn-outline-primary btn-sm" onclick="changeView('monthly')" id="btnMonthly">חודשי</button>
                                    </div>
                                    <div class="btn-group" role="group">
                                        <button type="button" class="btn btn-outline-success btn-sm" onclick="toggleAutoRefresh()" id="btnAutoRefresh">
                                            <i class="fas fa-sync-alt"></i> רענון אוטומטי
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="card-body">
                            <div id="viewContent">
                                <div class="text-center">
                                    <p class="text-muted">טוען נתונים...</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- ייבוא מנדרים פלוס -->
            <div class="card mt-4" id="nedreiImportCard" style="display: none;">
                <div class="card-header">
                    <h5><i class="fas fa-upload me-2"></i>ייבוא מנדרים פלוס</h5>
                    <small class="text-muted">העלה קובץ Excel או CSV מנדרים פלוס</small>
                </div>
                <div class="card-body">
                    <form id="nedreiImportForm" enctype="multipart/form-data">
                        <div class="row">
                            <div class="col-md-8">
                                <label class="form-label">בחר קובץ מנדרים פלוס</label>
                                <input type="file" class="form-control" id="nedreiFile" name="file" 
                                       accept=".xlsx,.xls,.csv" required>
                                <small class="text-muted">תמיכה בקבצי Excel (.xlsx, .xls) ו-CSV</small>
                            </div>
                            <div class="col-md-4">
                                <label class="form-label">&nbsp;</label>
                                <button type="submit" class="btn btn-primary w-100">
                                    <i class="fas fa-upload me-2"></i>ייבא קובץ
                                </button>
                            </div>
                        </div>
                    </form>
                    <div id="nedreiImportResult" class="mt-3" style="display: none;"></div>
                </div>
            </div>

            <!-- רשימת קבצים -->
            <div class="card">
                <div class="card-header">
                    <h5><i class="fas fa-list me-2"></i>קבצי תקציב זמינים</h5>
                </div>
                <div class="card-body">
                    <div id="filesList" class="row">
                        <div class="col-12 text-center">
                            <p class="text-muted">טוען קבצים...</p>
                        </div>
                    </div>
                </div>
            </div>

            <!-- הוספת רשומה חדשה -->
            <div class="card mt-4" id="addRecordCard" style="display: none;">
                <div class="card-header">
                    <h5><i class="fas fa-plus me-2"></i>הוסף רשומה חדשה</h5>
                    <small class="text-muted">מלא את הפרטים להכנסה או הוצאה חדשה</small>
                </div>
                <div class="card-body">
                    <form id="addRecordForm">
                        <div class="row">
                            <div class="col-md-3">
                                <label class="form-label">תאריך</label>
                                <input type="date" class="form-control" id="recordDate" required>
                            </div>
                            <div class="col-md-3">
                                <label class="form-label">סוג</label>
                                <select class="form-control" id="recordType" required>
                                    <option value="income">הכנסה</option>
                                    <option value="expense">הוצאה</option>
                                </select>
                            </div>
                            <div class="col-md-3">
                                <label class="form-label">סכום</label>
                                <input type="number" class="form-control" id="recordAmount" step="0.01" required>
                            </div>
                            <div class="col-md-3">
                                <label class="form-label">קטגוריה</label>
                                <select class="form-control" id="recordCategory" required>
                                    <option value="">בחר קטגוריה</option>
                                    <optgroup label="הכנסות">
                                        <option value="משכורת">משכורת</option>
                                        <option value="בונוס">בונוס</option>
                                        <option value="שעות נוספות">שעות נוספות</option>
                                        <option value="הכנסה משכירות">הכנסה משכירות</option>
                                        <option value="הכנסה מהשקעות">הכנסה מהשקעות</option>
                                        <option value="הכנסות אחרות">הכנסות אחרות</option>
                                    </optgroup>
                                    <optgroup label="הוצאות - חינוך">
                                        <option value="מעון">מעון</option>
                                        <option value="תלמוד תורה">תלמוד תורה</option>
                                        <option value="ישיבה">ישיבה</option>
                                        <option value="בית ספר">בית ספר</option>
                                        <option value="ספרים">ספרים</option>
                                        <option value="ציוד לימודים">ציוד לימודים</option>
                                    </optgroup>
                                    <optgroup label="הוצאות - בית">
                                        <option value="חשמל">חשמל</option>
                                        <option value="גז">גז</option>
                                        <option value="מים">מים</option>
                                        <option value="ארנונה">ארנונה</option>
                                        <option value="ביטוח בית">ביטוח בית</option>
                                        <option value="תחזוקה">תחזוקה</option>
                                    </optgroup>
                                    <optgroup label="הוצאות - מזון">
                                        <option value="מזון">מזון</option>
                                        <option value="בשר">בשר</option>
                                        <option value="חלב">חלב</option>
                                        <option value="ירקות">ירקות</option>
                                        <option value="פירות">פירות</option>
                                        <option value="מזון מוכן">מזון מוכן</option>
                                    </optgroup>
                                    <optgroup label="הוצאות - דת">
                                        <option value="צדקה">צדקה</option>
                                        <option value="בית כנסת">בית כנסת</option>
                                        <option value="קופת צדקה">קופת צדקה</option>
                                        <option value="ספרי קודש">ספרי קודש</option>
                                        <option value="תפילין">תפילין</option>
                                        <option value="מזוזות">מזוזות</option>
                                    </optgroup>
                                    <optgroup label="הוצאות - בריאות">
                                        <option value="ביטוח בריאות">ביטוח בריאות</option>
                                        <option value="תרופות">תרופות</option>
                                        <option value="רופא">רופא</option>
                                        <option value="רופא שיניים">רופא שיניים</option>
                                        <option value="אופטומטריסט">אופטומטריסט</option>
                                    </optgroup>
                                    <optgroup label="הוצאות - תחבורה">
                                        <option value="דלק">דלק</option>
                                        <option value="ביטוח רכב">ביטוח רכב</option>
                                        <option value="חניה">חניה</option>
                                        <option value="תחבורה ציבורית">תחבורה ציבורית</option>
                                        <option value="תחזוקת רכב">תחזוקת רכב</option>
                                    </optgroup>
                                    <optgroup label="הוצאות אחרות">
                                        <option value="ביגוד">ביגוד</option>
                                        <option value="בידור">בידור</option>
                                        <option value="טלפון">טלפון</option>
                                        <option value="אינטרנט">אינטרנט</option>
                                        <option value="ביטוח חיים">ביטוח חיים</option>
                                        <option value="הוצאות אחרות">הוצאות אחרות</option>
                                    </optgroup>
                                </select>
                            </div>
                        </div>
                        <div class="row mt-3">
                            <div class="col-md-9">
                                <label class="form-label">תיאור</label>
                                <input type="text" class="form-control" id="recordDescription">
                            </div>
                            <div class="col-md-3">
                                <label class="form-label">&nbsp;</label>
                                <button type="submit" class="btn btn-success w-100">
                                    <i class="fas fa-save me-2"></i>שמור
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        </div>

        <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.1.3/dist/js/bootstrap.bundle.min.js"></script>
        <script>
            // משתנים גלובליים
            let currentLanguage = 'he';
            let translations = {};
            
            // משתנה לרענון אוטומטי
            let autoRefreshInterval = null;

            // טעינה ראשונית
            document.addEventListener('DOMContentLoaded', function() {
                loadTranslations('he');
                scanFiles();
                
                // התחלת רענון אוטומטי
                startAutoRefresh();
                
                // אתחול tooltips
                var tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
                var tooltipList = tooltipTriggerList.map(function (tooltipTriggerEl) {
                    return new bootstrap.Tooltip(tooltipTriggerEl);
                });
            });

            // התחלת רענון אוטומטי
            function startAutoRefresh() {
                if (autoRefreshInterval) {
                    clearInterval(autoRefreshInterval);
                }
                autoRefreshInterval = setInterval(async function() {
                    console.log('רענון אוטומטי של נתונים...');
                    await loadDashboardData();
                }, 30000); // רענון כל 30 שניות
            }

            // עצירת רענון אוטומטי
            function stopAutoRefresh() {
                if (autoRefreshInterval) {
                    clearInterval(autoRefreshInterval);
                    autoRefreshInterval = null;
                }
            }

            // החלפת מצב רענון אוטומטי
            function toggleAutoRefresh() {
                const btn = document.getElementById('btnAutoRefresh');
                if (autoRefreshInterval) {
                    stopAutoRefresh();
                    btn.innerHTML = '<i class="fas fa-sync-alt"></i> רענון אוטומטי';
                    btn.classList.remove('btn-success');
                    btn.classList.add('btn-outline-success');
                } else {
                    startAutoRefresh();
                    btn.innerHTML = '<i class="fas fa-stop"></i> עצור רענון';
                    btn.classList.remove('btn-outline-success');
                    btn.classList.add('btn-success');
                }
            }
            
            // טעינת תרגומים
            async function loadTranslations(lang) {
                try {
                    const response = await fetch(`/translations/${lang}`);
                    const data = await response.json();
                    if (data.error) {
                        console.error('Translation error:', data.error);
                        return;
                    }
                    translations = data;
                    currentLanguage = lang;
                    updateUI();
                } catch (error) {
                    console.error('Error loading translations:', error);
                }
            }
            
            // החלפת שפה
            async function changeLanguage(lang) {
                await loadTranslations(lang);
                updateLanguageButtons(lang);
            }
            
            // עדכון כפתורי שפה
            function updateLanguageButtons(activeLang) {
                document.getElementById('btnHe').classList.toggle('active', activeLang === 'he');
                document.getElementById('btnYi').classList.toggle('active', activeLang === 'yi');
            }
            
            // עדכון ממשק
            function updateUI() {
                if (!translations) return;
                
                // כותרות ראשיות
                document.getElementById('mainTitle').innerHTML = `<i class="fas fa-coins me-2"></i>${translations.title || ''}`;
                document.getElementById('mainSubtitle').textContent = translations.subtitle || '';
                
                // כפתורים
                const buttons = document.querySelectorAll('[data-translate]');
                buttons.forEach(btn => {
                    const key = btn.getAttribute('data-translate');
                    if (translations[key]) {
                        btn.textContent = translations[key];
                    }
                });
                
                // תוויות
                const labels = document.querySelectorAll('[data-translate-label]');
                labels.forEach(label => {
                    const key = label.getAttribute('data-translate-label');
                    if (translations[key]) {
                        label.textContent = translations[key];
                    }
                });
            }

            // סריקת קבצים
            async function scanFiles() {
                try {
                    const response = await fetch('/scan-files');
                    const data = await response.json();
                    
                    if (data.success) {
                        displayFiles(data.files);
                        // טעינת נתוני דשבורד דינמיים
                        await loadDashboardData();
                    } else {
                        alert('שגיאה בסריקת קבצים: ' + data.error);
                    }
                } catch (error) {
                    console.error('שגיאה:', error);
                    alert('שגיאה בחיבור לשרת');
                }
            }

            // משתנים גלובליים לגרפים
            let categoryChart = null;
            let monthlyChart = null;
            let currentView = 'monthly';
            let dashboardData = null;

            // עדכון סטטיסטיקות
            function updateStats(data) {
                document.getElementById('totalFiles').textContent = data.total_files;
                document.getElementById('totalRows').textContent = data.total_records || 0;
                document.getElementById('totalIncome').textContent = '₪' + (data.total_income || 0).toLocaleString();
                document.getElementById('totalExpenses').textContent = '₪' + (data.total_expenses || 0).toLocaleString();
            }

            // טעינת נתוני דשבורד
            async function loadDashboardData() {
                try {
                    const response = await fetch('/dashboard-data');
                    const data = await response.json();
                    
                    if (data.success) {
                        dashboardData = data;
                        updateStats(data.stats);
                        updateCharts(data.charts);
                        updateViewContent();
                    } else {
                        console.error('שגיאה בטעינת נתוני דשבורד:', data.error);
                    }
                } catch (error) {
                    console.error('שגיאה בטעינת נתוני דשבורד:', error);
                }
            }

            // עדכון גרפים
            function updateCharts(chartsData) {
                updateCategoryChart(chartsData.categories);
                updateMonthlyChart(chartsData.monthly);
            }

            // גרף קטגוריות
            function updateCategoryChart(categoryData) {
                const ctx = document.getElementById('categoryChart').getContext('2d');
                
                if (categoryChart) {
                    categoryChart.destroy();
                }
                
                if (categoryData.labels.length === 0) {
                    ctx.font = '16px Arial';
                    ctx.fillStyle = '#666';
                    ctx.textAlign = 'center';
                    ctx.fillText('אין נתונים להצגה', 200, 150);
                    return;
                }
                
                categoryChart = new Chart(ctx, {
                    type: 'doughnut',
                    data: {
                        labels: categoryData.labels,
                        datasets: [{
                            data: categoryData.values,
                            backgroundColor: [
                                '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0',
                                '#9966FF', '#FF9F40', '#FF6384', '#C9CBCF',
                                '#4BC0C0', '#FF6384'
                            ],
                            borderWidth: 2,
                            borderColor: '#fff'
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: {
                                position: 'bottom',
                                labels: {
                                    font: {
                                        size: 12
                                    }
                                }
                            },
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        const label = context.label || '';
                                        const value = context.parsed;
                                        const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                        const percentage = ((value / total) * 100).toFixed(1);
                                        return `${label}: ₪${value.toLocaleString()} (${percentage}%)`;
                                    }
                                }
                            }
                        }
                    }
                });
            }

            // גרף חודשי
            function updateMonthlyChart(monthlyData) {
                const ctx = document.getElementById('monthlyChart').getContext('2d');
                
                if (monthlyChart) {
                    monthlyChart.destroy();
                }
                
                if (monthlyData.labels.length === 0) {
                    ctx.font = '16px Arial';
                    ctx.fillStyle = '#666';
                    ctx.textAlign = 'center';
                    ctx.fillText('אין נתונים להצגה', 200, 150);
                    return;
                }
                
                monthlyChart = new Chart(ctx, {
                    type: 'line',
                    data: {
                        labels: monthlyData.labels,
                        datasets: [
                            {
                                label: 'הכנסות',
                                data: monthlyData.income,
                                borderColor: '#36A2EB',
                                backgroundColor: 'rgba(54, 162, 235, 0.1)',
                                borderWidth: 3,
                                fill: true,
                                tension: 0.4
                            },
                            {
                                label: 'הוצאות',
                                data: monthlyData.expenses,
                                borderColor: '#FF6384',
                                backgroundColor: 'rgba(255, 99, 132, 0.1)',
                                borderWidth: 3,
                                fill: true,
                                tension: 0.4
                            }
                        ]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                            legend: {
                                position: 'top'
                            },
                            tooltip: {
                                callbacks: {
                                    label: function(context) {
                                        return `${context.dataset.label}: ₪${context.parsed.y.toLocaleString()}`;
                                    }
                                }
                            }
                        },
                        scales: {
                            y: {
                                beginAtZero: true,
                                ticks: {
                                    callback: function(value) {
                                        return '₪' + value.toLocaleString();
                                    }
                                }
                            }
                        }
                    }
                });
            }

            // החלפת תצוגה (יומי/חודשי)
            function changeView(view) {
                currentView = view;
                updateViewButtons();
                updateViewContent();
            }

            // עדכון כפתורי תצוגה
            function updateViewButtons() {
                document.getElementById('btnDaily').classList.toggle('active', currentView === 'daily');
                document.getElementById('btnMonthly').classList.toggle('active', currentView === 'monthly');
            }

            // עדכון תוכן התצוגה
            function updateViewContent() {
                if (!dashboardData) return;
                
                const container = document.getElementById('viewContent');
                let html = '';
                
                if (currentView === 'monthly') {
                    html = generateMonthlyView();
                } else {
                    html = generateDailyView();
                }
                
                container.innerHTML = html;
            }

            // יצירת תצוגה חודשית
            function generateMonthlyView() {
                if (!dashboardData.charts.monthly.labels.length) {
                    return '<div class="text-center"><p class="text-muted">אין נתונים חודשיים להצגה</p></div>';
                }
                
                let html = '<div class="table-responsive"><table class="table table-striped">';
                html += '<thead><tr><th>חודש</th><th>הכנסות</th><th>הוצאות</th><th>יתרה</th></tr></thead><tbody>';
                
                const monthly = dashboardData.charts.monthly;
                for (let i = 0; i < monthly.labels.length; i++) {
                    const month = monthly.labels[i];
                    const income = monthly.income[i];
                    const expenses = monthly.expenses[i];
                    const balance = income - expenses;
                    const balanceClass = balance >= 0 ? 'text-success' : 'text-danger';
                    
                    html += `<tr>
                        <td>${month}</td>
                        <td class="text-success">₪${income.toLocaleString()}</td>
                        <td class="text-danger">₪${expenses.toLocaleString()}</td>
                        <td class="${balanceClass}">₪${balance.toLocaleString()}</td>
                    </tr>`;
                }
                
                html += '</tbody></table></div>';
                return html;
            }

            // יצירת תצוגה יומית
            function generateDailyView() {
                if (!dashboardData) {
                    return '<div class="text-center"><p class="text-muted">אין נתונים להצגה</p></div>';
                }
                
                // יצירת נתונים יומיים מהנתונים הקיימים
                const dailyData = {};
                
                // כאן נוכל להוסיף לוגיקה לניתוח נתונים יומיים
                // כרגע נציג תצוגה פשוטה
                
                let html = '<div class="row">';
                html += '<div class="col-md-6">';
                html += '<div class="card bg-light">';
                html += '<div class="card-body text-center">';
                html += '<h6>היום</h6>';
                html += '<h4 class="text-primary">₪' + (dashboardData.stats.total_income || 0).toLocaleString() + '</h4>';
                html += '<small class="text-muted">הכנסות</small>';
                html += '</div></div></div>';
                
                html += '<div class="col-md-6">';
                html += '<div class="card bg-light">';
                html += '<div class="card-body text-center">';
                html += '<h6>היום</h6>';
                html += '<h4 class="text-danger">₪' + (dashboardData.stats.total_expenses || 0).toLocaleString() + '</h4>';
                html += '<small class="text-muted">הוצאות</small>';
                html += '</div></div></div>';
                html += '</div>';
                
                html += '<div class="mt-3">';
                html += '<h6>סטטיסטיקות מהירות:</h6>';
                html += '<div class="row">';
                html += '<div class="col-md-4"><div class="text-center"><h5>' + (dashboardData.stats.total_records || 0) + '</h5><small>רשומות</small></div></div>';
                html += '<div class="col-md-4"><div class="text-center"><h5>' + (dashboardData.stats.total_files || 0) + '</h5><small>קבצים</small></div></div>';
                html += '<div class="col-md-4"><div class="text-center"><h5 class="' + ((dashboardData.stats.balance || 0) >= 0 ? 'text-success' : 'text-danger') + '">₪' + (dashboardData.stats.balance || 0).toLocaleString() + '</h5><small>יתרה</small></div></div>';
                html += '</div></div>';
                
                return html;
            }

            // הצגת קבצים
            function displayFiles(files) {
                const container = document.getElementById('filesList');
                
                if (files.length === 0) {
                    container.innerHTML = '<div class="col-12 text-center"><p class="text-muted">לא נמצאו קבצי תקציב</p></div>';
                    return;
                }

                let html = '';
                files.forEach(file => {
                    html += `
                        <div class="col-md-6 col-lg-4 mb-3">
                            <div class="card h-100">
                                <div class="card-body">
                                    <h6 class="card-title">
                                        <i class="fas fa-${file.type === 'csv' ? 'file-csv' : 'file-excel'} me-2"></i>
                                        ${file.name}
                                    </h6>
                                    <p class="card-text">
                                        <small class="text-muted">
                                            גודל: ${file.size_mb} MB<br>
                                            שורות: ${file.rows}<br>
                                            תאריך: ${file.date}
                                        </small>
                                    </p>
                                    <div class="btn-group w-100">
                                        <button class="btn btn-sm btn-outline-primary" onclick="analyzeFile('${file.name}')">
                                            <i class="fas fa-chart-bar"></i> ניתוח
                                        </button>
                                        <button class="btn btn-sm btn-outline-success" onclick="downloadFile('${file.name}')">
                                            <i class="fas fa-download"></i> הורדה
                                        </button>
                                        <button class="btn btn-sm btn-outline-info" onclick="saveToNedrei('${file.name}')">
                                            <i class="fas fa-save"></i> לנדרים פלוס
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    `;
                });
                
                container.innerHTML = html;
            }

            // ניתוח קובץ
            async function analyzeFile(filename) {
                try {
                    const response = await fetch(`/analyze/${filename}`);
                    const data = await response.json();
                    
                    if (data.success) {
                        alert(`ניתוח קובץ ${filename}:\nשורות: ${data.analysis.total_rows}\nעמודות: ${data.analysis.total_columns}`);
                    } else {
                        alert('שגיאה בניתוח הקובץ: ' + data.error);
                    }
                } catch (error) {
                    console.error('שגיאה:', error);
                    alert('שגיאה בניתוח הקובץ');
                }
            }

            // הורדת קובץ
            function downloadFile(filename) {
                window.open(`/download/${filename}`, '_blank');
            }

            // שמירה לנדרים פלוס
            async function saveToNedrei(filename) {
                try {
                    const response = await fetch('/save-to-nedrei', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ filename: filename })
                    });

                    const data = await response.json();
                    
                    if (data.success) {
                        alert(`הקובץ ${filename} נשמר בהצלחה בתיקיית נדרים פלוס!`);
                    } else {
                        alert('שגיאה בשמירה לנדרים פלוס: ' + data.error);
                    }
                } catch (error) {
                    console.error('שגיאה:', error);
                    alert('שגיאה בשמירה לנדרים פלוס');
                }
            }

            // הצגת טופס הוספה
            function showUploadForm() {
                document.getElementById('addRecordCard').style.display = 'block';
                document.getElementById('nedreiImportCard').style.display = 'none';
            }

            // הצגת טופס ייבוא נדרים פלוס
            function showNedreiImport() {
                document.getElementById('nedreiImportCard').style.display = 'block';
                document.getElementById('addRecordCard').style.display = 'none';
            }

            // ניתוח נתונים
            function analyzeData() {
                alert('פונקציונליות ניתוח מתקדם תתווסף בקרוב');
            }

            // ייצוא דוח
            function exportReport() {
                alert('פונקציונליות ייצוא דוח תתווסף בקרוב');
            }

            // יצירת דוח צדקה
            async function generateCharityReport() {
                try {
                    const response = await fetch('/charity-report', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        }
                    });

                    const data = await response.json();
                    
                    if (data.success) {
                        alert(`דוח צדקה נוצר בהצלחה!\n\nסה"כ צדקה: ₪${data.total_charity.toLocaleString()}\nמספר רשומות: ${data.records_count}\nקובץ: ${data.report_file}`);
                        
                        // הורדת הקובץ
                        window.open(`/download/${data.report_file}`, '_blank');
                    } else {
                        alert('שגיאה ביצירת דוח צדקה: ' + data.error);
                    }
                } catch (error) {
                    console.error('שגיאה:', error);
                    alert('שגיאה ביצירת דוח צדקה');
                }
            }

            // הוספת רשומה
            document.getElementById('addRecordForm').addEventListener('submit', async function(e) {
                e.preventDefault();
                
                const formData = {
                    date: document.getElementById('recordDate').value,
                    type: document.getElementById('recordType').value,
                    amount: parseFloat(document.getElementById('recordAmount').value),
                    category: document.getElementById('recordCategory').value,
                    description: document.getElementById('recordDescription').value
                };

                try {
                    const response = await fetch('/add-record', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(formData)
                    });

                    const data = await response.json();
                    
                    if (data.success) {
                        alert('הרשומה נוספה בהצלחה!');
                        document.getElementById('addRecordForm').reset();
                        // רענון הנתונים והדשבורד
                        await loadDashboardData();
                        scanFiles();
                    } else {
                        alert('שגיאה בהוספת הרשומה: ' + data.error);
                    }
                } catch (error) {
                    console.error('שגיאה:', error);
                    alert('שגיאה בהוספת הרשומה');
                }
            });

            // טיפול בייבוא נדרים פלוס
            document.getElementById('nedreiImportForm').addEventListener('submit', async function(e) {
                e.preventDefault();
                
                const formData = new FormData();
                const fileInput = document.getElementById('nedreiFile');
                
                if (fileInput.files.length === 0) {
                    alert('אנא בחר קובץ לייבוא');
                    return;
                }
                
                formData.append('file', fileInput.files[0]);
                
                try {
                    const response = await fetch('/nedrei-plus-import', {
                        method: 'POST',
                        body: formData
                    });

                    const data = await response.json();
                    const resultDiv = document.getElementById('nedreiImportResult');
                    
                    if (data.success) {
                        resultDiv.innerHTML = `
                            <div class="alert alert-success">
                                <h6><i class="fas fa-check-circle me-2"></i>ייבוא הצליח!</h6>
                                <p>${data.message}</p>
                                <ul>
                                    <li>קובץ מקורי: ${data.original_file}</li>
                                    <li>קובץ ממופה: ${data.mapped_file}</li>
                                    <li>שורות שיובאו: ${data.rows_imported}</li>
                                </ul>
                            </div>
                        `;
                        
                        // רענון הנתונים
                        await loadDashboardData();
                        scanFiles();
                    } else {
                        resultDiv.innerHTML = `
                            <div class="alert alert-danger">
                                <h6><i class="fas fa-exclamation-triangle me-2"></i>שגיאה בייבוא</h6>
                                <p>${data.error}</p>
                            </div>
                        `;
                    }
                    
                    resultDiv.style.display = 'block';
                    
                } catch (error) {
                    console.error('שגיאה:', error);
                    alert('שגיאה בייבוא הקובץ');
                }
            });
        </script>
    </body>
    </html>
    """)

@app.route('/scan-files')
def scan_files():
    """סריקת התיקייה המכוונת עבור קבצי CSV ו-Excel"""
    try:
        # יצירת תיקייה אם לא קיימת
        os.makedirs(SCAN_DIRECTORY, exist_ok=True)
        
        # חיפוש קבצי CSV ו-Excel
        csv_files = glob.glob(os.path.join(SCAN_DIRECTORY, "*.csv"))
        excel_files = glob.glob(os.path.join(SCAN_DIRECTORY, "*.xlsx"))
        excel_files.extend(glob.glob(os.path.join(SCAN_DIRECTORY, "*.xls")))
        
        all_files = []
        
        # הוספת קבצי CSV
        for file_path in csv_files:
            file_name = os.path.basename(file_path)
            file_size = os.path.getsize(file_path)
            file_date = datetime.fromtimestamp(os.path.getctime(file_path))
            
            all_files.append({
                "name": file_name,
                "path": file_path,
                "type": "csv",
                "size": file_size,
                "size_mb": round(file_size / (1024 * 1024), 2),
                "date": file_date.strftime("%Y-%m-%d %H:%M"),
                "rows": get_file_rows(file_path)
            })
        
        # הוספת קבצי Excel
        for file_path in excel_files:
            file_name = os.path.basename(file_path)
            file_size = os.path.getsize(file_path)
            file_date = datetime.fromtimestamp(os.path.getctime(file_path))
            
            all_files.append({
                "name": file_name,
                "path": file_path,
                "type": "excel",
                "size": file_size,
                "size_mb": round(file_size / (1024 * 1024), 2),
                "date": file_date.strftime("%Y-%m-%d %H:%M"),
                "rows": get_file_rows(file_path)
            })
        
        return jsonify({
            "success": True,
            "directory": SCAN_DIRECTORY,
            "files": all_files,
            "total_files": len(all_files),
            "csv_count": len(csv_files),
            "excel_count": len(excel_files)
        })
        
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e),
            "directory": SCAN_DIRECTORY
        }), 500

def get_file_rows(file_path):
    """קבלת מספר השורות בקובץ"""
    try:
        if file_path.endswith('.csv'):
            df = pd.read_csv(file_path, encoding='utf-8')
        else:
            df = pd.read_excel(file_path)
        return len(df)
    except:
        return 0

def map_column_headers(df):
    """מיפוי כותרות עמודות בעברית/יידיש לאנגלית"""
    column_mapping = {
        # עברית
        'תאריך': 'date',
        'סוג': 'type',
        'סכום': 'amount',
        'קטגוריה': 'category',
        'תיאור': 'description',
        'הכנסה': 'income',
        'הוצאה': 'expense',
        'משכורת': 'salary',
        'בונוס': 'bonus',
        'שעות נוספות': 'overtime',
        'הכנסה משכירות': 'rental_income',
        'הכנסה מהשקעות': 'investment_income',
        'הכנסות אחרות': 'other_income',
        'מזון': 'food',
        'חשבונות': 'utilities',
        'תחבורה': 'transport',
        'חינוך': 'education',
        'בריאות': 'health',
        'בידור': 'entertainment',
        'ביגוד': 'clothing',
        'צדקה': 'charity',
        'בית כנסת': 'synagogue',
        'ישיבה': 'yeshiva',
        'בית ספר': 'school',
        'גן ילדים': 'kindergarten',
        'חשמל': 'electricity',
        'מים': 'water',
        'גז': 'gas',
        'טלפון': 'phone',
        'אינטרנט': 'internet',
        'ביטוח': 'insurance',
        'מסים': 'taxes',
        'הוצאות אחרות': 'other_expenses',
        
        # יידיש
        'דאַטע': 'date',
        'טיפּ': 'type',
        'סומע': 'amount',
        'קאַטעגאָריע': 'category',
        'באַשרייבונג': 'description',
        'אייננאם': 'income',
        'אויסגאבע': 'expense',
        'געהאַלט': 'salary',
        'בונוס': 'bonus',
        'איבערשטונדן': 'overtime',
        'אייננאם פון רענט': 'rental_income',
        'אייננאם פון ינוועסטמענץ': 'investment_income',
        'אנדערע אאמען': 'other_income',
        'עסנוואַרג': 'food',
        'בילס': 'utilities',
        'טראַנספּאָרט': 'transport',
        'חינוך': 'education',
        'געזונטהייט': 'health',
        'אונטערהאַלטונג': 'entertainment',
        'קליידונג': 'clothing',
        'צדקה': 'charity',
        'שול': 'synagogue',
        'ישיבה': 'yeshiva',
        'קינדערגאָרטן': 'kindergarten',
        'עלעקטריק': 'electricity',
        'וואַסער': 'water',
        'גאַז': 'gas',
        'טעלעפאָן': 'phone',
        'אינטערנעט': 'internet',
        'אינשוראַנס': 'insurance',
        'שטייערן': 'taxes',
        'אנדערע אויסגאבעס': 'other_expenses'
    }
    
    # מיפוי כותרות
    mapped_columns = {}
    for col in df.columns:
        if col in column_mapping:
            mapped_columns[col] = column_mapping[col]
        else:
            mapped_columns[col] = col  # שמירה על הכותרת המקורית
    
    return mapped_columns

@app.route('/analyze/<filename>')
def analyze_file(filename):
    """ניתוח מתקדם של קובץ נתונים"""
    try:
        file_path = os.path.join(SCAN_DIRECTORY, filename)
        
        if not os.path.exists(file_path):
            return jsonify({"error": "קובץ לא נמצא"}), 404
        
        # קריאת הקובץ
        if filename.endswith('.csv'):
            df = pd.read_csv(file_path, encoding='utf-8')
        else:
            df = pd.read_excel(file_path)
        
        # מיפוי כותרות עמודות
        column_mapping = map_column_headers(df)
        
        # ניתוח בסיסי
        analysis = {
            "filename": filename,
            "total_rows": len(df),
            "total_columns": len(df.columns),
            "original_columns": list(df.columns),
            "mapped_columns": column_mapping,
            "missing_data": df.isnull().sum().to_dict(),
            "data_types": {str(k): str(v) for k, v in df.dtypes.to_dict().items()}  # תיקון JSON serializable
        }
        
        # ניתוח כמותי אם יש עמודות מספריות
        numeric_columns = df.select_dtypes(include=[np.number]).columns
        if len(numeric_columns) > 0:
            analysis["numeric_analysis"] = {
                "columns": list(numeric_columns),
                "summary": df[numeric_columns].describe().to_dict()
            }
        
        # ניתוח קטגורי אם יש עמודות טקסט
        categorical_columns = df.select_dtypes(include=['object']).columns
        if len(categorical_columns) > 0:
            analysis["categorical_analysis"] = {}
            for col in categorical_columns[:5]:  # רק 5 הראשונות
                analysis["categorical_analysis"][col] = {
                    "unique_values": df[col].nunique(),
                    "top_values": df[col].value_counts().head(5).to_dict()
                }
        
        return jsonify({
            "success": True,
            "analysis": analysis
        })
        
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

@app.route('/add-record', methods=['POST'])
def add_record():
    """הוספת רשומה חדשה לקובץ תקציב"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({"success": False, "error": "אין נתונים"}), 400
        
        # יצירת רשומה חדשה
        new_record = {
            'תאריך': data.get('date', ''),
            'סוג': data.get('type', ''),
            'סכום': data.get('amount', 0),
            'קטגוריה': data.get('category', ''),
            'תיאור': data.get('description', '')
        }
        
        # חיפוש קובץ תקציב פעיל
        budget_file = find_active_budget_file()
        
        if budget_file:
            # הוספה לקובץ קיים
            df = pd.read_csv(budget_file, encoding='utf-8')
            df = pd.concat([df, pd.DataFrame([new_record])], ignore_index=True)
            df.to_csv(budget_file, index=False, encoding='utf-8')
        else:
            # יצירת קובץ חדש
            df = pd.DataFrame([new_record])
            budget_file = os.path.join(SCAN_DIRECTORY, f"תקציב_משפחתי_{datetime.now().strftime('%Y%m%d')}.csv")
            df.to_csv(budget_file, index=False, encoding='utf-8')
        
        return jsonify({
            "success": True,
            "message": "הרשומה נוספה בהצלחה",
            "file": os.path.basename(budget_file)
        })
        
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

def find_active_budget_file():
    """חיפוש קובץ תקציב פעיל"""
    csv_files = glob.glob(os.path.join(SCAN_DIRECTORY, "*.csv"))
    if csv_files:
        # מחזיר את הקובץ האחרון שנוצר
        return max(csv_files, key=os.path.getctime)
    return None

@app.route('/delete-record/<int:record_id>', methods=['DELETE'])
def delete_record(record_id):
    """מחיקת רשומה מקובץ תקציב"""
    try:
        budget_file = find_active_budget_file()
        
        if not budget_file:
            return jsonify({"success": False, "error": "לא נמצא קובץ תקציב"}), 404
        
        df = pd.read_csv(budget_file, encoding='utf-8')
        
        if record_id >= len(df):
            return jsonify({"success": False, "error": "מזהה רשומה לא תקין"}), 400
        
        # מחיקת הרשומה
        df = df.drop(record_id)
        df.to_csv(budget_file, index=False, encoding='utf-8')
        
        return jsonify({
            "success": True,
            "message": "הרשומה נמחקה בהצלחה"
        })
        
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

@app.route('/download/<filename>')
def download_file(filename):
    """הורדת קובץ ספציפי מתיקיית הסריקה"""
    try:
        return send_from_directory(SCAN_DIRECTORY, filename, as_attachment=True)
    except Exception as e:
        return jsonify({"error": str(e)}), 404

@app.route('/assets/<path:filename>')
def serve_assets(filename):
    """הגשת קבצי assets (JS, CSS)"""
    return send_from_directory(ASSETS_DIRECTORY, filename)

@app.route('/translations/<lang>')
def get_translations(lang):
    """טעינת קובץ תרגום לשפה ספציפית"""
    try:
        translations_file = os.path.join(ASSETS_DIRECTORY, 'translations.json')
        if os.path.exists(translations_file):
            with open(translations_file, 'r', encoding='utf-8') as f:
                translations = json.load(f)
                if lang in translations:
                    return jsonify(translations[lang])
                else:
                    return jsonify({"error": f"Language {lang} not found"}), 404
        else:
            return jsonify({"error": "Translations file not found"}), 404
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/dashboard-data')
def get_dashboard_data():
    """קבלת נתוני דשבורד דינמיים"""
    try:
        # סריקת כל הקבצים
        csv_files = glob.glob(os.path.join(SCAN_DIRECTORY, "*.csv"))
        excel_files = glob.glob(os.path.join(SCAN_DIRECTORY, "*.xlsx"))
        excel_files.extend(glob.glob(os.path.join(SCAN_DIRECTORY, "*.xls")))
        
        all_files = csv_files + excel_files
        total_income = 0
        total_expenses = 0
        total_records = 0
        category_data = {}
        monthly_data = {}
        
        # ניתוח כל הקבצים
        for file_path in all_files:
            try:
                if file_path.endswith('.csv'):
                    df = pd.read_csv(file_path, encoding='utf-8')
                else:
                    df = pd.read_excel(file_path)
                
                # מיפוי כותרות
                column_mapping = map_column_headers(df)
                
                # חישוב סכומים
                if 'amount' in column_mapping.values() or 'סכום' in df.columns:
                    amount_col = 'amount' if 'amount' in column_mapping.values() else 'סכום'
                    if amount_col in df.columns:
                        for idx, row in df.iterrows():
                            amount = row[amount_col]
                            if pd.notna(amount) and amount != 0:
                                total_records += 1
                                
                                # זיהוי סוג (הכנסה/הוצאה)
                                type_col = None
                                if 'type' in column_mapping.values() or 'סוג' in df.columns:
                                    type_col = 'type' if 'type' in column_mapping.values() else 'סוג'
                                elif 'income' in column_mapping.values() or 'הכנסה' in df.columns:
                                    type_col = 'income' if 'income' in column_mapping.values() else 'הכנסה'
                                
                                if type_col and type_col in df.columns:
                                    record_type = str(row[type_col]).lower()
                                    if 'income' in record_type or 'הכנסה' in record_type or 'income' in str(record_type):
                                        total_income += amount
                                    else:
                                        total_expenses += amount
                                else:
                                    # אם אין עמודת סוג, נניח שזה הוצאה
                                    total_expenses += amount
                                
                                # נתוני קטגוריות
                                if 'category' in column_mapping.values() or 'קטגוריה' in df.columns:
                                    category_col = 'category' if 'category' in column_mapping.values() else 'קטגוריה'
                                    if category_col in df.columns:
                                        category = str(row[category_col])
                                        if category not in category_data:
                                            category_data[category] = 0
                                        category_data[category] += amount
                                
                                # נתונים חודשיים
                                if 'date' in column_mapping.values() or 'תאריך' in df.columns:
                                    date_col = 'date' if 'date' in column_mapping.values() else 'תאריך'
                                    if date_col in df.columns:
                                        try:
                                            date_str = str(row[date_col])
                                            if date_str and date_str != 'nan':
                                                date_obj = pd.to_datetime(date_str)
                                                month_key = date_obj.strftime('%Y-%m')
                                                if month_key not in monthly_data:
                                                    monthly_data[month_key] = {'income': 0, 'expenses': 0}
                                                
                                                if type_col and type_col in df.columns:
                                                    record_type = str(row[type_col]).lower()
                                                    if 'income' in record_type or 'הכנסה' in record_type:
                                                        monthly_data[month_key]['income'] += amount
                                                    else:
                                                        monthly_data[month_key]['expenses'] += amount
                                                else:
                                                    monthly_data[month_key]['expenses'] += amount
                                        except:
                                            pass
                                            
            except Exception as e:
                print(f"Error processing file {file_path}: {e}")
                continue
        
        # הכנת נתונים לגרפים
        top_categories = sorted(category_data.items(), key=lambda x: x[1], reverse=True)[:10]
        category_labels = [cat for cat, _ in top_categories]
        category_values = [val for _, val in top_categories]
        
        # נתונים חודשיים
        sorted_months = sorted(monthly_data.keys())
        monthly_labels = [month for month in sorted_months]
        monthly_income = [monthly_data[month]['income'] for month in sorted_months]
        monthly_expenses = [monthly_data[month]['expenses'] for month in sorted_months]
        
        return jsonify({
            "success": True,
            "stats": {
                "total_files": len(all_files),
                "total_records": total_records,
                "total_income": round(total_income, 2),
                "total_expenses": round(total_expenses, 2),
                "balance": round(total_income - total_expenses, 2)
            },
            "charts": {
                "categories": {
                    "labels": category_labels,
                    "values": category_values
                },
                "monthly": {
                    "labels": monthly_labels,
                    "income": monthly_income,
                    "expenses": monthly_expenses
                }
            }
        })
        
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

@app.route('/nedrei-plus-import', methods=['POST'])
def nedrei_plus_import():
    """ייבוא קבצים מנדרים פלוס"""
    try:
        # בדיקה אם יש קובץ שהועלה
        if 'file' not in request.files:
            return jsonify({"success": False, "error": "לא נבחר קובץ"}), 400
        
        file = request.files['file']
        if file.filename == '':
            return jsonify({"success": False, "error": "לא נבחר קובץ"}), 400
        
        # בדיקת סיומת הקובץ
        if not file.filename.endswith(('.xlsx', '.xls', '.csv')):
            return jsonify({"success": False, "error": "סוג קובץ לא נתמך. אנא העלה קובץ Excel או CSV"}), 400
        
        # שמירת הקובץ
        filename = f"nedrei_plus_import_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{file.filename}"
        file_path = os.path.join(SCAN_DIRECTORY, filename)
        file.save(file_path)
        
        # ניסיון לקרוא ולעבד את הקובץ
        try:
            if filename.endswith('.csv'):
                df = pd.read_csv(file_path, encoding='utf-8')
            else:
                df = pd.read_excel(file_path)
            
            # ניסיון לזהות עמודות נדרים פלוס
            nedrei_mapping = {
                'תאריך': 'תאריך',
                'סכום': 'סכום',
                'תיאור': 'תיאור',
                'קטגוריה': 'קטגוריה',
                'סוג': 'סוג',
                'Date': 'תאריך',
                'Amount': 'סכום',
                'Description': 'תיאור',
                'Category': 'קטגוריה',
                'Type': 'סוג'
            }
            
            # מיפוי עמודות
            mapped_columns = {}
            for col in df.columns:
                if col in nedrei_mapping:
                    mapped_columns[col] = nedrei_mapping[col]
                else:
                    mapped_columns[col] = col
            
            # יצירת קובץ ממופה
            mapped_df = df.copy()
            mapped_df.columns = [mapped_columns.get(col, col) for col in df.columns]
            
            # שמירת הקובץ הממופה
            mapped_filename = f"mapped_{filename}"
            mapped_file_path = os.path.join(SCAN_DIRECTORY, mapped_filename)
            
            if filename.endswith('.csv'):
                mapped_df.to_csv(mapped_file_path, index=False, encoding='utf-8')
            else:
                mapped_df.to_excel(mapped_file_path, index=False)
            
            return jsonify({
                "success": True,
                "message": "הקובץ יובא בהצלחה מנדרים פלוס",
                "original_file": filename,
                "mapped_file": mapped_filename,
                "rows_imported": len(df),
                "columns_mapped": mapped_columns
            })
            
        except Exception as e:
            return jsonify({
                "success": False,
                "error": f"שגיאה בעיבוד הקובץ: {str(e)}"
            }), 500
        
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

@app.route('/save-to-nedrei', methods=['POST'])
def save_to_nedrei():
    """שמירת קובץ תקציב לתיקיית נדרים פלוס"""
    try:
        data = request.get_json()
        if not data or 'filename' not in data:
            return jsonify({"success": False, "error": "לא צוין שם קובץ"}), 400
        
        filename = data['filename']
        source_path = os.path.join(SCAN_DIRECTORY, filename)
        
        if not os.path.exists(source_path):
            return jsonify({"success": False, "error": "הקובץ לא נמצא"}), 404
        
        # יצירת תיקיית נדרים פלוס אם לא קיימת
        nedrei_directory = os.path.join(SCAN_DIRECTORY, "נדרים_פלוס_קבצים")
        os.makedirs(nedrei_directory, exist_ok=True)
        
        # העתקת הקובץ לתיקיית נדרים פלוס
        dest_path = os.path.join(nedrei_directory, filename)
        shutil.copy2(source_path, dest_path)
        
        return jsonify({
            "success": True,
            "message": f"הקובץ נשמר בהצלחה בתיקיית נדרים פלוס",
            "source_file": filename,
            "destination": dest_path
        })
        
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

@app.route('/charity-report', methods=['POST'])
def generate_charity_report():
    """יצירת דוח צדקה למס הכנסה"""
    try:
        # סריקת כל הקבצים
        csv_files = glob.glob(os.path.join(SCAN_DIRECTORY, "*.csv"))
        excel_files = glob.glob(os.path.join(SCAN_DIRECTORY, "*.xlsx"))
        excel_files.extend(glob.glob(os.path.join(SCAN_DIRECTORY, "*.xls")))
        
        all_files = csv_files + excel_files
        charity_data = []
        
        # ניתוח כל הקבצים לחיפוש הוצאות צדקה
        for file_path in all_files:
            try:
                if file_path.endswith('.csv'):
                    df = pd.read_csv(file_path, encoding='utf-8')
                else:
                    df = pd.read_excel(file_path)
                
                # מיפוי כותרות
                column_mapping = map_column_headers(df)
                
                # חיפוש עמודות רלוונטיות
                amount_col = None
                category_col = None
                date_col = None
                description_col = None
                
                for col in df.columns:
                    mapped_col = column_mapping.get(col, col)
                    if mapped_col in ['amount', 'סכום']:
                        amount_col = col
                    elif mapped_col in ['category', 'קטגוריה']:
                        category_col = col
                    elif mapped_col in ['date', 'תאריך']:
                        date_col = col
                    elif mapped_col in ['description', 'תיאור']:
                        description_col = col
                
                # חיפוש רשומות צדקה
                if amount_col and category_col:
                    for idx, row in df.iterrows():
                        amount = row[amount_col]
                        category = str(row[category_col]).lower()
                        
                        if pd.notna(amount) and amount != 0:
                            # חיפוש מילות מפתח לצדקה
                            charity_keywords = ['צדקה', 'charity', 'בית כנסת', 'synagogue', 'קופת צדקה', 'תרומה']
                            
                            if any(keyword in category for keyword in charity_keywords):
                                charity_record = {
                                    'date': row[date_col] if date_col and pd.notna(row[date_col]) else 'לא צוין',
                                    'amount': amount,
                                    'category': row[category_col],
                                    'description': row[description_col] if description_col and pd.notna(row[description_col]) else '',
                                    'source_file': os.path.basename(file_path)
                                }
                                charity_data.append(charity_record)
                                
            except Exception as e:
                print(f"Error processing file {file_path}: {e}")
                continue
        
        if not charity_data:
            return jsonify({
                "success": False,
                "error": "לא נמצאו הוצאות צדקה בקבצים"
            }), 404
        
        # יצירת דוח Excel
        df_charity = pd.DataFrame(charity_data)
        
        # חישוב סכומים
        total_charity = df_charity['amount'].sum()
        charity_by_category = df_charity.groupby('category')['amount'].sum().to_dict()
        
        # יצירת קובץ דוח
        report_filename = f"דוח_צדקה_למס_הכנסה_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        report_path = os.path.join(SCAN_DIRECTORY, report_filename)
        
        with pd.ExcelWriter(report_path, engine='openpyxl') as writer:
            # דף רשומות מפורטות
            df_charity.to_excel(writer, sheet_name='רשומות צדקה', index=False)
            
            # דף סיכום
            summary_data = {
                'סטטיסטיקה': ['סה"כ הוצאות צדקה', 'מספר רשומות', 'תאריך יצירת הדוח'],
                'ערך': [total_charity, len(charity_data), datetime.now().strftime('%d/%m/%Y %H:%M')]
            }
            df_summary = pd.DataFrame(summary_data)
            df_summary.to_excel(writer, sheet_name='סיכום', index=False)
            
            # דף לפי קטגוריות
            category_data = []
            for category, amount in charity_by_category.items():
                category_data.append({'קטגוריה': category, 'סכום': amount})
            df_categories = pd.DataFrame(category_data)
            df_categories.to_excel(writer, sheet_name='לפי קטגוריות', index=False)
        
        return jsonify({
            "success": True,
            "message": "דוח צדקה נוצר בהצלחה",
            "report_file": report_filename,
            "total_charity": round(total_charity, 2),
            "records_count": len(charity_data),
            "categories": charity_by_category
        })
        
    except Exception as e:
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

@app.route('/config', methods=['GET', 'POST'])
def config():
    """קבלה או עדכון של תצורת תיקיית הסריקה"""
    global SCAN_DIRECTORY
    
    if request.method == 'POST':
        data = request.get_json()
        if data and 'directory' in data:
            SCAN_DIRECTORY = data['directory']
            return jsonify({"success": True, "directory": SCAN_DIRECTORY})
    
    return jsonify({"directory": SCAN_DIRECTORY})

if __name__ == '__main__':
    print(f"🚀 מתחיל שרת מערכת תקציב משפחתי חרדי...")
    print(f"📁 תיקיית סריקה: {SCAN_DIRECTORY}")
    print(f"🌐 השרת יפעל ב: http://localhost:5000")
    print(f"📋 נקודות קצה זמינות:")
    print(f"   - http://localhost:5000/ (ממשק משתמש)")
    print(f"   - http://localhost:5000/scan-files")
    print(f"   - http://localhost:5000/analyze/<filename>")
    print(f"   - http://localhost:5000/add-record (POST)")
    print(f"   - http://localhost:5000/delete-record/<id> (DELETE)")
    print(f"   - http://localhost:5000/config")
    print(f"")
    print(f"📝 הוראות:")
    print(f"   1. פתח את הדפדפן בכתובת http://localhost:5000")
    print(f"   2. הכנס את קבצי ה-CSV/Excel שלך לתיקייה '{SCAN_DIRECTORY}'")
    print(f"   3. השתמש בממשק להוספת רשומות חדשות")
    print(f"   4. לחץ Ctrl+C לעצירת השרת")
    print(f"")
    
    app.run(debug=True, host='0.0.0.0', port=5000) 