release: python create_tables.py && python upgrade_db.py
web: uvicorn app.main:app --host 0.0.0.0 --port $PORT
