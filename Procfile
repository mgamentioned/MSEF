release: python create_tables.py && create_admin.py
web: uvicorn app.main:app --host 0.0.0.0 --port $PORT
