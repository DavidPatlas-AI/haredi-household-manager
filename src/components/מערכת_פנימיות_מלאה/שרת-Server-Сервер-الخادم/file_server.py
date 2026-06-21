from flask import Flask, jsonify, send_from_directory, request
from flask_cors import CORS
import os
import glob
import json

app = Flask(__name__)
CORS(app)  # Allow cross-origin requests

# Configuration - Change this to your desired directory
SCAN_DIRECTORY = "./קבצי_משתמש-User_Files-Файлы_пользователя-ملفات_المستخدم"  # User files directory

@app.route('/')
def home():
    return """
    <h1>File Detection Server</h1>
    <p>Server is running. Available endpoints:</p>
    <ul>
        <li><a href="/scan-files">/scan-files</a> - Scan for CSV/Excel files</li>
        <li><a href="/files">/files</a> - List all detected files</li>
    </ul>
    """

@app.route('/scan-files')
def scan_files():
    """Scan the configured directory for CSV and Excel files"""
    try:
        # Create directory if it doesn't exist
        os.makedirs(SCAN_DIRECTORY, exist_ok=True)
        
        # Search for CSV and Excel files
        csv_files = glob.glob(os.path.join(SCAN_DIRECTORY, "*.csv"))
        excel_files = glob.glob(os.path.join(SCAN_DIRECTORY, "*.xlsx"))
        excel_files.extend(glob.glob(os.path.join(SCAN_DIRECTORY, "*.xls")))
        
        all_files = []
        
        # Add CSV files
        for file_path in csv_files:
            file_name = os.path.basename(file_path)
            file_size = os.path.getsize(file_path)
            all_files.append({
                "name": file_name,
                "path": file_path,
                "type": "csv",
                "size": file_size,
                "size_mb": round(file_size / (1024 * 1024), 2)
            })
        
        # Add Excel files
        for file_path in excel_files:
            file_name = os.path.basename(file_path)
            file_size = os.path.getsize(file_path)
            all_files.append({
                "name": file_name,
                "path": file_path,
                "type": "excel",
                "size": file_size,
                "size_mb": round(file_size / (1024 * 1024), 2)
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

@app.route('/files')
def list_files():
    """Simple endpoint to list all files"""
    return scan_files()

@app.route('/download/<filename>')
def download_file(filename):
    """Download a specific file from the scan directory"""
    try:
        return send_from_directory(SCAN_DIRECTORY, filename, as_attachment=True)
    except Exception as e:
        return jsonify({"error": str(e)}), 404

@app.route('/config', methods=['GET', 'POST'])
def config():
    """Get or update the scan directory configuration"""
    global SCAN_DIRECTORY
    
    if request.method == 'POST':
        data = request.get_json()
        if data and 'directory' in data:
            SCAN_DIRECTORY = data['directory']
            return jsonify({"success": True, "directory": SCAN_DIRECTORY})
    
    return jsonify({"directory": SCAN_DIRECTORY})

if __name__ == '__main__':
    print(f"🚀 Starting File Detection Server...")
    print(f"📁 Scanning directory: {SCAN_DIRECTORY}")
    print(f"🌐 Server will run at: http://localhost:5000")
    print(f"📋 Available endpoints:")
    print(f"   - http://localhost:5000/scan-files")
    print(f"   - http://localhost:5000/files")
    print(f"   - http://localhost:5000/config")
    print(f"")
    print(f"📝 Instructions:")
    print(f"   1. Place your CSV/Excel files in the '{SCAN_DIRECTORY}' folder")
    print(f"   2. The web app will be able to auto-detect them")
    print(f"   3. Press Ctrl+C to stop the server")
    print(f"")
    
    app.run(debug=True, host='0.0.0.0', port=5000) 