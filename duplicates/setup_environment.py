#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Setup script for the budget management system
This script helps set up the Python environment and install required packages
"""

import subprocess
import sys
import os

def run_command(command):
    """Run a command and return the result"""
    try:
        result = subprocess.run(command, shell=True, capture_output=True, text=True)
        return result.returncode == 0, result.stdout, result.stderr
    except Exception as e:
        return False, "", str(e)

def install_packages():
    """Install required packages"""
    print("Installing required packages...")
    
    packages = [
        "flask==2.3.3",
        "flask-cors==4.0.0", 
        "pandas==2.1.1",
        "numpy==1.24.3",
        "openpyxl==3.1.2"
    ]
    
    for package in packages:
        print(f"Installing {package}...")
        success, stdout, stderr = run_command(f"{sys.executable} -m pip install {package}")
        
        if success:
            print(f"✅ {package} installed successfully")
        else:
            print(f"❌ Failed to install {package}")
            print(f"Error: {stderr}")
    
    print("\nPackage installation completed!")

def create_directories():
    """Create necessary directories"""
    directories = [
        "./קבצי_תקציב_משפחתי",
        "./ניתוח_נתונים", 
        "./assets",
        "./assets/css",
        "./assets/js"
    ]
    
    print("Creating necessary directories...")
    for directory in directories:
        try:
            os.makedirs(directory, exist_ok=True)
            print(f"✅ Created directory: {directory}")
        except Exception as e:
            print(f"❌ Failed to create directory {directory}: {e}")

def main():
    """Main setup function"""
    print("=" * 60)
    print("Budget Management System - Environment Setup")
    print("=" * 60)
    
    # Create directories
    create_directories()
    print()
    
    # Install packages
    install_packages()
    print()
    
    # Test imports
    print("Testing imports...")
    try:
        import pandas as pd
        print("✅ pandas imported successfully")
    except ImportError:
        print("❌ pandas import failed")
    
    try:
        import numpy as np
        print("✅ numpy imported successfully")
    except ImportError:
        print("❌ numpy import failed")
    
    try:
        from flask import Flask
        print("✅ flask imported successfully")
    except ImportError:
        print("❌ flask import failed")
    
    print("\nSetup completed!")
    print("\nTo run the server:")
    print("python budget_server.py")

if __name__ == "__main__":
    main() 