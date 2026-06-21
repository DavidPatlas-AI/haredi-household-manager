#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
מערכת תקציב משפחתי פשוטה
Simple Family Budget System
"""

import os
import json
import pandas as pd
from flask import Flask, render_template_string, request, jsonify
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

# נתונים גלובליים
budget_data = []
current_language = 'he'
data_file = 'budget_data.csv'

# תרגומים בסיסיים
translations = {
    "he": {
        "menu": {"dashboard": "דשבורד ראשי", "data_entry": "הזנת נתונים", "files": "קבצים", "reports": "דוחות", "settings": "הגדרות"},
        "dashboard": {"title": "סיכום תקציב המשפחה", "no_data": "אין נתונים להצגה"},
        "data_entry": {"title": "הזנת נתונים", "save": "שמירה"},
        "files": {"title": "קבצים"},
        "reports": {"title": "דוחות"},
        "settings": {"title": "הגדרות"}
    },
    "yi": {
        "menu": {"dashboard": "דאַשבּאָרד ראשׁי", "data_entry": "אײַנגעבן דאַטן", "files": "טעקעס", "reports": "בּאַריכטן", "settings": "איינשטעלונגען"},
        "dashboard": {"title": "סיכּום בּאַדזשעטן פֿון דער משׁפּחה", "no_data": "קיין דאַטן נישט פֿאַר דערווײַזן"},
        "data_entry": {"title": "אײַנגעבן דאַטן", "save": "שפּאַרן"},
        "files": {"title": "טעקעס"},
        "reports": {"title": "בּאַריכטן"},
        "settings": {"title": "איינשטעלונגען"}
    }
}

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
        return {'total_income': 0, 'total_expenses': 0, 'balance': 0}
    
    df = pd.DataFrame(budget_data)
    df['amount'] = pd.to_numeric(df['amount'], errors='coerce')
    
    income = df[df['type'] == 'income']['amount'].sum()
    expenses = df[df['type'] == 'expense']['amount'].sum()
    balance = income - expenses
    
    return {'total_income': income, 'total_expenses': expenses, 'balance': balance}

# HTML template פשוט
HTML_TEMPLATE = """
<!DOCTYPE html>
<html lang="{{ current_lang }}" dir="rtl">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>מערכת תקציב משפחתי</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: Arial, sans-serif; background: #f0f2f5; direction: rtl; }
        .container { max-width: 800px; margin: 0 auto; padding: 20px; }
        .header { background: white; padding: 20px; border-radius: 10px; margin-bottom: 20px; text-align: center; }
        .nav { display: flex; background: white; border-radius: 10px; margin-bottom: 20px; }
        .nav-tab { flex: 1; padding: 15px; text-align: center; cursor: pointer; border-radius: 10px; }
        .nav-tab.active { background: #007bff; color: white; }
        .content { background: white; padding: 20px; border-radius: 10px; }
        .hidden { display: none; }
        .btn { padding: 10px 20px; border: none; border-radius: 5px; cursor: pointer; margin: 5px; }
        .btn-primary { background: #007bff; color: white; }
        .form-group { margin-bottom: 15px; }
        .form-group label { display: block; margin-bottom: 5px; }
        .form-control { width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px; }
        .summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin-bottom: 20px; }
        .summary-card { background: #f8f9fa; padding: 15px; border-radius: 10px; text-align: center; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>מערכת תקציב משפחתי</h1>
            <p>ניהול תקציב משפחתי עם תמיכה בעברית ויידיש</p>
        </div>
        
        <div class="nav">
            <div class="nav-tab active" onclick="showTab('dashboard')">דשבורד</div>
            <div class="nav-tab" onclick="showTab('data_entry')">הזנת נתונים</div>
            <div class="nav-tab" onclick="showTab('settings')">הגדרות</div>
        </div>
        
        <div id="dashboard" class="content">
            <h2>דשבורד</h2>
            
            {% if summary.total_income == 0 and summary.total_expenses == 0 %}
                <p>אין נתונים להצגה</p>
            {% else %}
                <div class="summary-grid">
                    <div class="summary-card">
                        <h3>הכנסות</h3>
                        <p>₪{{ "{:,.0f}".format(summary.total_income) }}</p>
                    </div>
                    <div class="summary-card">
                        <h3>הוצאות</h3>
                        <p>₪{{ "{:,.0f}".format(summary.total_expenses) }}</p>
                    </div>
                    <div class="summary-card">
                        <h3>יתרה</h3>
                        <p style="color: {{ '#28a745' if summary.balance >= 0 else '#dc3545' }}">
                            ₪{{ "{:,.0f}".format(summary.balance) }}
                        </p>
                    </div>
                </div>
            {% endif %}
        </div>
        
        <div id="data_entry" class="content hidden">
            <h2>הזנת נתונים</h2>
            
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
                        <option value="salary">משכורת</option>
                        <option value="rent">שכר דירה</option>
                        <option value="food">מזון</option>
                        <option value="transport">תחבורה</option>
                        <option value="charity">צדקה</option>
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
                
                <button type="submit" class="btn btn-primary">שמירה</button>
            </form>
        </div>
        
        <div id="settings" class="content hidden">
            <h2>הגדרות</h2>
            
            <div class="form-group">
                <label>שפה</label>
                <select class="form-control" onchange="changeLanguage(this.value)">
                    <option value="he" {{ 'selected' if current_lang == 'he' else '' }}>עברית</option>
                    <option value="yi" {{ 'selected' if current_lang == 'yi' else '' }}>יידיש</option>
                </select>
            </div>
        </div>
    </div>
    
    <script>
        // הגדרת תאריך ברירת מחדל
        document.getElementById('recordDate').value = new Date().toISOString().split('T')[0];
        
        function changeLanguage(lang) {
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
                    location.reload();
                } else {
                    alert('שגיאה בשמירת הנתונים');
                }
            });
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
                                summary=summary)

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

if __name__ == '__main__':
    load_budget_data()
    
    print("🚀 מערכת תקציב משפחתי פשוטה")
    print("📊 עם תמיכה בעברית ויידיש")
    print("🌐 השרת פועל על: http://localhost:5000")
    
    app.run(debug=True, host='0.0.0.0', port=5000) 