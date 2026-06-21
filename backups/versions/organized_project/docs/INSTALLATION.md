# Installation Guide - Budget Management System

## 🚨 Resolving Import Errors

If you're seeing import errors like "Import 'pandas' could not be resolved", follow these steps:

### Method 1: Quick Setup (Recommended)
1. **Run the setup script:**
   ```bash
   python setup_environment.py
   ```

2. **Or use the Windows batch file:**
   ```bash
   setup.bat
   ```

### Method 2: Manual Installation
1. **Install required packages:**
   ```bash
   pip install flask==2.3.3 flask-cors==4.0.0 pandas==2.1.1 numpy==1.24.3 openpyxl==3.1.2
   ```

2. **Test the installation:**
   ```bash
   python test_imports.py
   ```

### Method 3: Using requirements.txt
1. **Install from requirements file:**
   ```bash
   pip install -r requirements.txt
   ```

## 🔧 IDE Configuration

If your IDE still shows import errors after installation:

### VS Code
1. **Select Python interpreter:**
   - Press `Ctrl+Shift+P`
   - Type "Python: Select Interpreter"
   - Choose the interpreter where you installed the packages

2. **Reload the window:**
   - Press `Ctrl+Shift+P`
   - Type "Developer: Reload Window"

### PyCharm
1. **Configure project interpreter:**
   - Go to `File > Settings > Project > Python Interpreter`
   - Select the correct interpreter
   - Click "Apply"

### Other IDEs
- Make sure your IDE is using the same Python environment where you installed the packages
- Restart your IDE after installing packages

## ✅ Verification

Run the test script to verify all packages are working:
```bash
python test_imports.py
```

You should see:
```
✅ pandas imported successfully
✅ numpy imported successfully
✅ flask imported successfully
✅ flask-cors imported successfully
✅ openpyxl imported successfully
```

## 🚀 Running the Server

After successful installation:
```bash
python budget_server.py
```

The server will start at: http://localhost:5000

## 📁 Directory Structure

The setup will create these directories:
- `קבצי_תקציב_משפחתי/` - Budget files
- `ניתוח_נתונים/` - Analysis data
- `assets/` - Static files

## 🆘 Troubleshooting

### Common Issues:

1. **"pip not found"**
   - Install pip: `python -m ensurepip --upgrade`
   - Or use: `python -m pip install package_name`

2. **Permission errors**
   - Run as administrator (Windows)
   - Use: `pip install --user package_name`

3. **Virtual environment issues**
   - Create virtual environment: `python -m venv venv`
   - Activate: `venv\Scripts\activate` (Windows) or `source venv/bin/activate` (Linux/Mac)
   - Install packages in virtual environment

4. **IDE still shows errors**
   - Restart your IDE
   - Check Python interpreter settings
   - Clear IDE cache

### Getting Help:
- Run `python test_imports.py` to diagnose issues
- Check the console output for specific error messages
- Ensure you're using Python 3.7 or higher

## 📦 Package Versions

Required packages and versions:
- Flask: 2.3.3
- Flask-CORS: 4.0.0
- Pandas: 2.1.1
- NumPy: 1.24.3
- OpenPyXL: 3.1.2 