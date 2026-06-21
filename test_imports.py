#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Test script to verify all required packages are properly installed
"""

def test_imports():
    """Test all required imports"""
    
    # Data analysis packages
    try:
        import pandas as pd
        print("✅ pandas imported successfully")
        print(f"   Version: {pd.__version__}")
    except ImportError as e:
        print(f"❌ pandas import failed: {e}")
    
    try:
        import numpy as np
        print("✅ numpy imported successfully")
        print(f"   Version: {np.__version__}")
    except ImportError as e:
        print(f"❌ numpy import failed: {e}")
    
    # Web framework packages
    try:
        from flask import Flask
        print("✅ flask imported successfully")
    except ImportError as e:
        print(f"❌ flask import failed: {e}")
    
    try:
        from flask_cors import CORS
        print("✅ flask-cors imported successfully")
    except ImportError as e:
        print(f"❌ flask-cors import failed: {e}")
    
    # Excel handling package
    try:
        import openpyxl
        print("✅ openpyxl imported successfully")
    except ImportError as e:
        print(f"❌ openpyxl import failed: {e}")

def main():
    """Main function to run the import tests"""
    print("Testing package imports...")
    print("=" * 50)
    test_imports()
    print("=" * 50)
    print("Test completed!")

if __name__ == "__main__":
    main() 