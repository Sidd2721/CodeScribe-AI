"""Apply database migrations to the configured DATABASE_URL without printing credentials."""

from __future__ import annotations

import sys

from app.config import Settings
from app.db import PostgresStore


def main() -> int:
    settings = Settings.from_env()
    if not settings.database_url:
        print("DATABASE_URL is not configured", file=sys.stderr)
        return 1
    store = PostgresStore(settings.database_url)
    try:
        store.migrate()
        status = store.health()
    finally:
        store.close()
    print(f"migrate_db: health={status}")
    return 0 if status == "ok" else 1


if __name__ == "__main__":
    raise SystemExit(main())
