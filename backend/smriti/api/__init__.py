"""Smriti HTTP API routers (split from the former monolithic main.py).

main.py stays the app factory: it builds the FastAPI app, attaches CORS,
and includes these routers. External contract is unchanged:
``from smriti.main import app``.
"""
