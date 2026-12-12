"""Vercel entry point: serves the FastAPI app from ``backend/app`` for every ``/api/*`` request.

Vercel looks for an ASGI object named ``app`` in this file. The backend package lives in
``backend/`` (not on the default import path), so it is added here.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.main import app  # noqa: E402,F401  (re-exported for Vercel)
