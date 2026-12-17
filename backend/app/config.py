import os
from pathlib import Path

DB_HOST = os.getenv("PGHOST", "localhost")
DB_PORT = int(os.getenv("PGPORT", "5432"))
DB_USER = os.getenv("PGUSER", "postgres")
DB_PASSWORD = os.getenv("PGPASSWORD", "postgres")
DB_NAME = os.getenv("PGDATABASE", "smarthome")

TOKEN_SECRET = os.getenv("TOKEN_SECRET", "smart-home-dev-secret-change-me")
TOKEN_TTL_SECONDS = 7 * 24 * 3600

SIMULATOR_INTERVAL = float(os.getenv("SIMULATOR_INTERVAL", "3"))
SIMULATOR_ENABLED = os.getenv("SIMULATOR_ENABLED", "1") != "0"

BASE_DIR = Path(__file__).resolve().parents[2]
FRONTEND_DIR = Path(os.getenv("FRONTEND_DIR", str(BASE_DIR / "frontend" / "dist")))
PHOTOS_DIR = FRONTEND_DIR / "photos"
