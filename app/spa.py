"""Serve the built React app (app/static/dist) from Flask, for a single-service deploy (e.g. Render).

In development the Vite server serves the React app and proxies /api to Flask, so this does nothing
unless the bundle exists. Every path that is not the API, a Flask route or a static file returns
index.html, and React Router shows the right page.
"""
from pathlib import Path

from flask import Blueprint, abort, current_app, send_from_directory

spa_bp = Blueprint("spa", __name__)


def dist_dir() -> Path:
    return Path(current_app.static_folder) / "dist"


def has_bundle() -> bool:
    return (dist_dir() / "index.html").is_file()


def index_response():
    response = send_from_directory(dist_dir(), "index.html")
    # The page must always be fresh; the hashed assets under /static/dist/assets can be cached.
    response.headers["Cache-Control"] = "no-cache"
    return response


@spa_bp.get("/", defaults={"path": ""})
@spa_bp.get("/<path:path>")
def index(path: str):
    if path.startswith("api/") or not has_bundle():
        abort(404)
    return index_response()
