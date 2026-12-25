"""Adds columns that newer versions of the app expect to tables that already exist.

Safe to run as often as you like. On a brand-new database it changes nothing,
because create_tables.py already creates every column.

Run it after create_tables.py:   python upgrade_db.py
"""

from sqlalchemy import text

import app.models  # noqa
from app.database import engine

STATEMENTS = [
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE",
    "ALTER TABLE meeting_requests ADD COLUMN IF NOT EXISTS cancelled_by VARCHAR(10)",
    "ALTER TABLE meeting_requests ADD COLUMN IF NOT EXISTS cancel_reason VARCHAR(300)",
    "ALTER TABLE meeting_requests ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP WITH TIME ZONE",
    "ALTER TABLE meeting_requests ADD COLUMN IF NOT EXISTS reminder_sent_for TIMESTAMP WITH TIME ZONE",
    "ALTER TABLE meeting_requests ADD COLUMN IF NOT EXISTS hour_reminder_sent_for TIMESTAMP WITH TIME ZONE",
]

with engine.begin() as connection:
    for statement in STATEMENTS:
        connection.execute(text(statement))

print("Database is up to date")
