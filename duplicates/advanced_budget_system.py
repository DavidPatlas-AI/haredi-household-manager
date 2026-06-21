#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
מערכת תקציב משפחתי מתקדמת
Advanced Family Budget System
"""

import os
import json
import pandas as pd
import numpy as np
from datetime import datetime, date
from flask import Flask, render_template_string, request, jsonify, send_file
from flask_cors import CORS
import openpyxl
from openpyxl.styles import Font, PatternFill
import tempfile

app = Flask(__name__)
CORS(app)

# טעינת תרגומים
def load_translations():
    try:
        with open('i18n_translations.json', 'r', encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return create_default_translations()

def create_default_translations():
    return {
        "he": {
            "menu": {"dashboard": "דשבורד ראשי", "data_entry": "הזנת נתונים", "files": "קבצים", "reports": "דוחות ותחזיות", "settings": "הגדרות"},
            "dashboard": {"title": "סיכום תקציב המשפחה", "no_data": "אין נתונים להצגה"},
            "data_entry": {"title": "הזנת נתונים", "add_new_record": "הוספת פעולה חדשה", "save": "שמירה"},
            "files": {"title": "קבצים", "upload_new": "העלה קובץ חדש"},
            "reports": {"title": "דוחות ותחזיות"},
            "settings": {"title": "הגדרות", "language": "בחירת שפה"}
        },
        "yi": {
            "menu": {"dashboard": "דאַשבּאָרד ראשׁי", "data_entry": "אײַנגעבן דאַטן", "files": "טעקעס", "reports": "בּאַריכטן און פּראָגנאָזן", "settings": "איינשטעלונגען"},
            "dashboard": {"title": "סיכּום בּאַדזשעטן פֿון דער משׁפּחה", "no_data": "קיין דאַטן נישט פֿאַר דערווײַזן"},
            "data_entry": {"title": "אײַנגעבן דאַטן", "add_new_record": "צולייגן נײַע פּאָסט", "save": "שפּאַרן"},
            "files": {"title": "טעקעס", "upload_new": "הױךלאָדן נײַע טעקע"},
            "reports": {"title": "בּאַריכטן און פּראָגנאָזן"},
            "settings": {"title": "איינשטעלונגען", "language": "בחירת שפּראַך"}
        }
    }

translations = load_translations()
budget_data = []
current_language = 'he'
data_file = 'budget_data.csv'

def get_text(key, section='menu'):
    try:
        return translations[current_language][section][key]
    except KeyError:
        return key

def load_budget_data():
    global budget_data
    try:
        if os.path.exists(data_file):
            df = pd.read_csv(data_file, encoding='utf-8')
            budget_data = df.to_dict('records')
        else:
            budget_data = []
    except Exception as e:
        print(f"שגיאה בטעינת נתונים: {e}")
        budget_data = []

def save_budget_data():
    try:
        df = pd.DataFrame(budget_data)
        df.to_csv(data_file, index=False, encoding='utf-8')
        return True
    except Exception as e:
        print(f"שגיאה בשמירת נתונים: {e}")
        return False

def calculate_summary():
    if not budget_data:
        return {
            'total_income': 0,
            'total_expenses': 0,
            'balance': 0,
            'expenses_by_category': {},
            'monthly_data': {}
        }
    
    df = pd.DataFrame(budget_data)
    df['date'] = pd.to_datetime(df['date'])
    df['amount'] = pd.to_numeric(df['amount'], errors='coerce')
    
    income = df[df['type'] == 'income']['amount'].sum()
    expenses = df[df['type'] == 'expense']['amount'].sum()
    balance = income - expenses
    
    expenses_by_category = df[df['type'] == 'expense'].groupby('category')['amount'].sum().to_dict()
    
    return {
        'total_income': income,
        'total_expenses': expenses,
        'balance': balance,
        'expenses_by_category': expenses_by_category,
        'monthly_data': {}
    }

# HTML template בסיסי
HTML_TEMPLATE = """
<!DOCTYPE html>
<html lang="{{ current_lang }}" dir="rtl">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>מערכת תקציב משפחתי</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); min-height: 100vh; direction: rtl; }
        .container { max-width: 1200px; margin: 0 auto; padding: 20px; }
        .header { background: rgba(255, 255, 255, 0.95); border-radius: 15px; padding: 20px; margin-bottom: 20px; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.1); text-align: center; }
        .header h1 { color: #333; font-size: 2.5em; margin-bottom: 10px; }
        .nav-tabs { display: flex; background: rgba(255, 255, 255, 0.9); border-radius: 10px; padding: 5px; margin-bottom: 20px; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1); }
        .nav-tab { flex: 1; padding: 15px 20px; text-align: center; cursor: pointer; border-radius: 8px; transition: all 0.3s ease; font-weight: 500; color: #666; }
        .nav-tab:hover { background: rgba(102, 126, 234, 0.1); color: #667eea; }
        .nav-tab.active { background: #667eea; color: white; }
        .content { background: rgba(255, 255, 255, 0.95); border-radius: 15px; padding: 30px; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.1); min-height: 500px; }
        .dashboard-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 20px; margin-bottom: 30px; }
        .summary-card { background: linear-gradient(135deg, #667eea, #764ba2); color: white; padding: 25px; border-radius: 15px; text-align: center; box-shadow: 0 8px 25px rgba(102, 126, 234, 0.3); }
        .summary-card h3 { font-size: 1.2em; margin-bottom: 10px; opacity: 0.9; }
        .summary-card .amount { font-size: 2.5em; font-weight: bold; margin-bottom: 5px; }
        .btn { padding: 12px 25px; border: none; border-radius: 8px; font-size: 16px; font-weight: 500; cursor: pointer; transition: all 0.3s ease; margin: 5px; }
        .btn-primary { background: #667eea; color: white; }
        .btn-primary:hover { background: #5a6fd8; transform: translateY(-2px); }
        .form-group { margin-bottom: 20px; }
        .form-group label { display: block; margin-bottom: 8px; font-weight: 500; color: #333; }
        .form-control { width: 100%; padding: 12px 15px; border: 2px solid #e1e5e9; border-radius: 8px; font-size: 16px; transition: border-color 0.3s ease; }
        .form-control:focus { outline: none; border-color: #667eea; }
        .hidden { display: none; }
        .language-selector { position: absolute; top: 20px; left: 20px; }
        .language-btn { padding: 8px 15px; border: 2px solid #667eea; background: white; color: #667eea; border-radius: 6px; cursor: pointer; margin: 0 5px; transition: all 0.3s ease; }
        .language-btn.active { background: #667eea; color: white; }
    </style>
</head>
<body>
    <div class="language-selector">
        <button class="language-btn {{ 'active' if current_lang == 'he' else '' }}" onclick="changeLanguage('he')">עברית</button>
        <button class="language-btn {{ 'active' if current_lang == 'yi' else '' }}" onclick="changeLanguage('yi')">יידיש</button>
    </div>
    
    <div class="container">
        <div class="header">
            <h1>מערכת תקציב משפחתי</h1>
            <p>ניהול תקציב משפחתי מתקדם עם תמיכה מלאה בעברית ויידיש</p>
        </div>
        
        <div class="nav-tabs">
            <div class="nav-tab active" onclick="showTab('dashboard')" data-tab="dashboard">
                {{ get_text('dashboard', 'menu') }}
            </div>
            <div class="nav-tab" onclick="showTab('data_entry')" data-tab="data_entry">
                {{ get_text('data_entry', 'menu') }}
            </div>
            <div class="nav-tab" onclick="showTab('files')" data-tab="files">
                {{ get_text('files', 'menu') }}
            </div>
            <div class="nav-tab" onclick="showTab('reports')" data-tab="reports">
                {{ get_text('reports', 'menu') }}
            </div>
            <div class="nav-tab" onclick="showTab('settings')" data-tab="settings">
                {{ get_text('settings', 'menu') }}
            </div>
        </div>
        
        <!-- Dashboard Tab -->
        <div id="dashboard" class="content">
            <h2>{{ get_text('title', 'dashboard') }}</h2>
            
            {% if summary.total_income == 0 and summary.total_expenses == 0 %}
                <div style="background: #fff3cd; color: #856404; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
                    {{ get_text('no_data', 'dashboard') }}
                </div>
            {% else %}
                <div class="dashboard-grid">
                    <div class="summary-card">
                        <h3>הכנסות החודש</h3>
                        <div class="amount">₪{{ "{:,.0f}".format(summary.total_income) }}</div>
                    </div>
                    <div class="summary-card">
                        <h3>הוצאות החודש</h3>
                        <div class="amount">₪{{ "{:,.0f}".format(summary.total_expenses) }}</div>
                    </div>
                    <div class="summary-card">
                        <h3>יתרה חודשית</h3>
                        <div class="amount" style="color: {{ '#28a745' if summary.balance >= 0 else '#dc3545' }}">
                            ₪{{ "{:,.0f}".format(summary.balance) }}
                        </div>
                    </div>
                </div>
            {% endif %}
        </div>
        
        <!-- Data Entry Tab -->
        <div id="data_entry" class="content hidden">
            <h2>{{ get_text('title', 'data_entry') }}</h2>
            
            <form id="recordForm" onsubmit="addRecord(event)">
                <div class="form-group">
                    <label>תאריך</label>
                    <input type="date" class="form-control" id="recordDate" required>
                </div>
                
                <div class="form-group">
                    <label>סוג</label>
                    <select class="form-control" id="recordType" required>
                        <option value="income">הכנסה</option>
                        <option value="expense">הוצאה</option>
                    </select>
                </div>
                
                <div class="form-group">
                    <label>קטגוריה</label>
                    <select class="form-control" id="recordCategory" required>
                        <option value="father_salary">משכורת אב</option>
                        <option value="mother_salary">משכורת אם</option>
                        <option value="child_allowance">קצבאות ילדים</option>
                        <option value="avrech_scholarship">מלגת אברך</option>
                        <option value="rent">שכר דירה</option>
                        <option value="mortgage">משכנתא</option>
                        <option value="electricity">חשמל</option>
                        <option value="water">מים</option>
                        <option value="arnona">ארנונה</option>
                        <option value="food">מזון</option>
                        <option value="clothing">בגדים</option>
                        <option value="medicine">תרופות</option>
                        <option value="education">חינוך</option>
                        <option value="charity">צדקה</option>
                        <option value="transport">תחבורה</option>
                        <option value="entertainment">בילויים</option>
                    </select>
                </div>
                
                <div class="form-group">
                    <label>סכום</label>
                    <input type="number" class="form-control" id="recordAmount" required min="0" step="0.01">
                </div>
                
                <div class="form-group">
                    <label>תיאור</label>
                    <textarea class="form-control" id="recordDescription" rows="3"></textarea>
                </div>
                
                <button type="submit" class="btn btn-primary">{{ get_text('save', 'data_entry') }}</button>
            </form>
        </div>
        
        <!-- Files Tab -->
        <div id="files" class="content hidden">
            <h2>{{ get_text('title', 'files') }}</h2>
            
            <div class="form-group">
                <label>{{ get_text('upload_new', 'files') }}</label>
                <input type="file" class="form-control" id="fileUpload" accept=".csv,.xlsx,.xls">
                <button class="btn btn-primary" onclick="uploadFile()">העלה קובץ</button>
            </div>
            
            <div class="form-group">
                <button class="btn btn-primary" onclick="downloadData()">הורד נתונים</button>
            </div>
        </div>
        
        <!-- Reports Tab -->
        <div id="reports" class="content hidden">
            <h2>{{ get_text('title', 'reports') }}</h2>
            
            <div class="form-group">
                <button class="btn btn-primary" onclick="generateMonthlyReport()">צור דוח חודשי</button>
                <button class="btn btn-primary" onclick="generateAnnualReport()">צור דוח שנתי</button>
                <button class="btn btn-primary" onclick="generateCharityReport()">דוח צדקה</button>
            </div>
        </div>
        
        <!-- Settings Tab -->
        <div id="settings" class="content hidden">
            <h2>{{ get_text('title', 'settings') }}</h2>
            
            <div class="form-group">
                <label>{{ get_text('language', 'settings') }}</label>
                <select class="form-control" id="languageSelect" onchange="changeLanguage(this.value)">
                    <option value="he" {{ 'selected' if current_lang == 'he' else '' }}>עברית</option>
                    <option value="yi" {{ 'selected' if current_lang == 'yi' else '' }}>יידיש</option>
                </select>
            </div>
        </div>
    </div>
    
    <script>
        let currentLanguage = '{{ current_lang }}';
        
        // הגדרת תאריך ברירת מחדל
        document.getElementById('recordDate').value = new Date().toISOString().split('T')[0];
        
        function changeLanguage(lang) {
            currentLanguage = lang;
            window.location.href = `/?lang=${lang}`;
        }
        
        function showTab(tabName) {
            document.querySelectorAll('.content').forEach(content => {
                content.classList.add('hidden');
            });
            
            document.querySelectorAll('.nav-tab').forEach(tab => {
                tab.classList.remove('active');
            });
            
            document.getElementById(tabName).classList.remove('hidden');
            event.target.classList.add('active');
        }
        
        function addRecord(event) {
            event.preventDefault();
            
            const record = {
                date: document.getElementById('recordDate').value,
                type: document.getElementById('recordType').value,
                category: document.getElementById('recordCategory').value,
                amount: parseFloat(document.getElementById('recordAmount').value),
                description: document.getElementById('recordDescription').value
            };
            
            fetch('/api/add_record', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(record)
            })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    alert('הרשומה נשמרה בהצלחה');
                    document.getElementById('recordForm').reset();
                    document.getElementById('recordDate').value = new Date().toISOString().split('T')[0];
                } else {
                    alert('שגיאה בשמירת הנתונים');
                }
            });
        }
        
        function uploadFile() {
            const fileInput = document.getElementById('fileUpload');
            const file = fileInput.files[0];
            
            if (!file) {
                alert('בחר קובץ להעלאה');
                return;
            }
            
            const formData = new FormData();
            formData.append('file', file);
            
            fetch('/api/upload_file', {
                method: 'POST',
                body: formData
            })
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    alert('קובץ נטען בהצלחה');
                    location.reload();
                } else {
                    alert('שגיאה בהעלאת הקובץ');
                }
            });
        }
        
        function downloadData() {
            window.open('/api/download_data', '_blank');
        }
        
        function generateMonthlyReport() {
            window.open('/api/generate_monthly_report', '_blank');
        }
        
        function generateAnnualReport() {
            window.open('/api/generate_annual_report', '_blank');
        }
        
        function generateCharityReport() {
            window.open('/api/generate_charity_report', '_blank');
        }
    </script>
</body>
</html>
"""

@app.route('/')
def index():
    global current_language
    
    lang = request.args.get('lang', 'he')
    if lang in ['he', 'yi']:
        current_language = lang
    
    load_budget_data()
    summary = calculate_summary()
    
    return render_template_string(HTML_TEMPLATE, 
                                current_lang=current_language,
                                translations=translations,
                                summary=summary,
                                get_text=lambda key, section='menu': get_text(key, section))

@app.route('/api/add_record', methods=['POST'])
def api_add_record():
    try:
        data = request.json
        record = {
            'id': len(budget_data) + 1,
            'date': data['date'],
            'type': data['type'],
            'category': data['category'],
            'amount': float(data['amount']),
            'description': data.get('description', '')
        }
        
        budget_data.append(record)  # type: ignore
        save_budget_data()
        
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/get_summary')
def api_get_summary():
    load_budget_data()
    return jsonify(calculate_summary())

@app.route('/api/upload_file', methods=['POST'])
def api_upload_file():
    try:
        if 'file' not in request.files:
            return jsonify({'success': False, 'error': 'לא נבחר קובץ'})
        
        file = request.files['file']
        if file.filename == '':
            return jsonify({'success': False, 'error': 'לא נבחר קובץ'})
        
        filename = file.filename
        file.save(filename)
        
        if filename.endswith('.csv'):
            df = pd.read_csv(filename, encoding='utf-8')
        elif filename.endswith(('.xlsx', '.xls')):
            df = pd.read_excel(filename)
        else:
            return jsonify({'success': False, 'error': 'סוג קובץ לא נתמך'})
        
        global budget_data
        budget_data = df.to_dict('records')
        
        for i, record in enumerate(budget_data):
            record['id'] = i + 1
        
        save_budget_data()
        
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/download_data')
def api_download_data():
    try:
        load_budget_data()
        df = pd.DataFrame(budget_data)
        
        temp_file = tempfile.NamedTemporaryFile(delete=False, suffix='.csv')
        df.to_csv(temp_file.name, index=False, encoding='utf-8')
        
        return send_file(temp_file.name, 
                        as_attachment=True,
                        download_name='budget_data.csv',
                        mimetype='text/csv')
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/generate_monthly_report')
def api_generate_monthly_report():
    try:
        load_budget_data()
        summary = calculate_summary()
        
        wb = openpyxl.Workbook()
        ws = wb.active
        if ws is not None:
            ws.title = "דוח חודשי"
            
            ws['A1'] = "דוח תקציב משפחתי - חודשי"
            ws['A1'].font = Font(bold=True, size=16)
            
            ws['A3'] = "סיכום"
            ws['A3'].font = Font(bold=True)
            ws['A4'] = f"הכנסות: ₪{summary['total_income']:,.0f}"
            ws['A5'] = f"הוצאות: ₪{summary['total_expenses']:,.0f}"
            ws['A6'] = f"יתרה: ₪{summary['balance']:,.0f}"
        
        temp_file = tempfile.NamedTemporaryFile(delete=False, suffix='.xlsx')
        wb.save(temp_file.name)
        
        return send_file(temp_file.name,
                        as_attachment=True,
                        download_name='monthly_report.xlsx',
                        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/generate_annual_report')
def api_generate_annual_report():
    try:
        load_budget_data()
        summary = calculate_summary()
        
        wb = openpyxl.Workbook()
        ws = wb.active
        if ws is not None:
            ws.title = "דוח שנתי"
            
            ws['A1'] = "דוח תקציב משפחתי - שנתי"
            ws['A1'].font = Font(bold=True, size=16)
            
            ws['A3'] = "סיכום שנתי"
            ws['A3'].font = Font(bold=True)
            ws['A4'] = f"הכנסות שנתיות: ₪{summary['total_income'] * 12:,.0f}"
            ws['A5'] = f"הוצאות שנתיות: ₪{summary['total_expenses'] * 12:,.0f}"
            ws['A6'] = f"יתרה שנתית: ₪{summary['balance'] * 12:,.0f}"
        
        temp_file = tempfile.NamedTemporaryFile(delete=False, suffix='.xlsx')
        wb.save(temp_file.name)
        
        return send_file(temp_file.name,
                        as_attachment=True,
                        download_name='annual_report.xlsx',
                        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/generate_charity_report')
def api_generate_charity_report():
    try:
        load_budget_data()
        
        charity_records = [r for r in budget_data if r['category'] == 'charity' and r['type'] == 'expense']
        
        wb = openpyxl.Workbook()
        ws = wb.active
        if ws is not None:
            ws.title = "דוח צדקה"
            
            ws['A1'] = "דוח תרומות צדקה - למס הכנסה"
            ws['A1'].font = Font(bold=True, size=16)
            
            ws['A3'] = "תאריך"
            ws['B3'] = "סכום"
            ws['C3'] = "תיאור"
            ws['A3'].font = Font(bold=True)
            ws['B3'].font = Font(bold=True)
            ws['C3'].font = Font(bold=True)
            
            row = 4
            total_charity = 0
            for record in charity_records:
                ws[f'A{row}'] = record['date']
                ws[f'B{row}'] = f"₪{record['amount']:,.0f}"
                ws[f'C{row}'] = record.get('description', '')
                total_charity += record['amount']
                row += 1
            
            ws[f'A{row + 1}'] = "סה\"כ תרומות צדקה"
            ws[f'A{row + 1}'].font = Font(bold=True)
            ws[f'B{row + 1}'] = f"₪{total_charity:,.0f}"
            ws[f'B{row + 1}'].font = Font(bold=True)
        
        temp_file = tempfile.NamedTemporaryFile(delete=False, suffix='.xlsx')
        wb.save(temp_file.name)
        
        return send_file(temp_file.name,
                        as_attachment=True,
                        download_name='charity_report.xlsx',
                        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

if __name__ == '__main__':
    if not os.path.exists('data'):
        os.makedirs('data')
    
    load_budget_data()
    
    print("🚀 מערכת תקציב משפחתי מתקדמת")
    print("📊 עם תמיכה מלאה בעברית ויידיש")
    print("🌐 השרת פועל על: http://localhost:5000")
    print("💡 לחץ Ctrl+C לעצירה")
    
    app.run(debug=True, host='0.0.0.0', port=5000) 