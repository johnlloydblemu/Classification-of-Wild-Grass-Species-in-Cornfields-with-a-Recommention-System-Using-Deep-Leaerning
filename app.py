"""Flask entry point for the Wild Grass Detection prototype.

The `/api/detect` route intentionally returns a deterministic mock response.
Replace `build_mock_response` with a model service when the CNN is ready.
"""

import csv
import io
import os
import re
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from flask import Flask, Response, jsonify, redirect, request, render_template, session
from werkzeug.security import check_password_hash, generate_password_hash


BASE_DIR = Path(__file__).resolve().parent
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_AVATAR_BYTES = 2 * 1024 * 1024
DATABASE_PATH = Path(
    os.environ.get("GRASSGUARD_DB_PATH", BASE_DIR / "data" / "grassguard.db")
)
EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
DEMO_ADMIN_EMAIL = os.environ.get("GRASSGUARD_ADMIN_EMAIL", "admin@grassguard.local")
DEMO_ADMIN_PASSWORD = os.environ.get("GRASSGUARD_ADMIN_PASSWORD", "Admin123!")
TARGET_SPECIES = [
    ("Goosegrass", "Eleusine indica"),
    ("Cogon grass", "Imperata cylindrica"),
    ("Itchgrass", "Rottboellia cochinchinensis"),
    ("Johnson grass", "Sorghum halepense"),
    ("Barnyard grass", "Echinochloa crus-galli"),
]

app = Flask(__name__, static_url_path="")
app.config.update(
    MAX_CONTENT_LENGTH=10 * 1024 * 1024,
    SECRET_KEY=os.environ.get("GRASSGUARD_SECRET_KEY", "local-prototype-change-me"),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
)


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def _database_connection() -> Iterator[sqlite3.Connection]:
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def initialize_database() -> None:
    """Create local prototype tables and a replaceable demo administrator."""

    DATABASE_PATH.parent.mkdir(parents=True, exist_ok=True)
    with _database_connection() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL COLLATE NOCASE UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
                created_at TEXT NOT NULL
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS scans (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                label TEXT NOT NULL,
                scientific_name TEXT NOT NULL,
                confidence REAL NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
            )
            """
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_scans_user_created "
            "ON scans(user_id, created_at DESC)"
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_scans_created ON scans(created_at DESC)"
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)"
        )
        user_columns = {
            row["name"] for row in connection.execute("PRAGMA table_info(users)").fetchall()
        }
        if "avatar_data" not in user_columns:
            connection.execute("ALTER TABLE users ADD COLUMN avatar_data BLOB")
        if "avatar_mime" not in user_columns:
            connection.execute("ALTER TABLE users ADD COLUMN avatar_mime TEXT")
        if "avatar_updated_at" not in user_columns:
            connection.execute("ALTER TABLE users ADD COLUMN avatar_updated_at TEXT")
        existing_admin = connection.execute(
            "SELECT id FROM users WHERE email = ?", (DEMO_ADMIN_EMAIL.lower(),)
        ).fetchone()
        if existing_admin is None:
            connection.execute(
                """
                INSERT INTO users (full_name, email, password_hash, role, created_at)
                VALUES (?, ?, ?, 'admin', ?)
                """,
                (
                    "GrassGuard Administrator",
                    DEMO_ADMIN_EMAIL.lower(),
                    generate_password_hash(DEMO_ADMIN_PASSWORD),
                    _utc_now(),
                ),
            )
        connection.execute("PRAGMA optimize")


def _public_user(row: sqlite3.Row) -> dict:
    keys = set(row.keys())
    has_avatar = "has_avatar" in keys and bool(row["has_avatar"])
    avatar_version = row["avatar_updated_at"] if "avatar_updated_at" in keys else None
    user = {
        "id": row["id"],
        "full_name": row["full_name"],
        "email": row["email"],
        "role": row["role"],
        "has_avatar": has_avatar,
        "avatar_url": None,
    }
    if has_avatar:
        user["avatar_url"] = f"/api/users/{row['id']}/avatar?v={avatar_version or '1'}"
    return user


def _current_user() -> sqlite3.Row | None:
    user_id = session.get("user_id")
    if not user_id:
        return None
    with _database_connection() as connection:
        return connection.execute(
            """
            SELECT id, full_name, email, role, avatar_updated_at,
                   avatar_data IS NOT NULL AS has_avatar
            FROM users WHERE id = ?
            """,
            (user_id,),
        ).fetchone()


def _administrator() -> sqlite3.Row | None:
    """Return the signed-in administrator, or None for all other sessions."""

    user = _current_user()
    return user if user is not None and user["role"] == "admin" else None


def _csv_cell(value: object) -> object:
    """Prevent spreadsheet formula execution in exported user-provided values."""

    if not isinstance(value, str):
        return value
    return f"'{value}" if value.startswith(("=", "+", "-", "@")) else value


def _avatar_mime(data: bytes) -> str | None:
    """Recognize a small set of browser-safe raster image formats by signature."""

    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


initialize_database()


def _clamped_dimension(value: str | None, fallback: int) -> int:
    """Return a safe image dimension sent by the browser preview."""

    try:
        parsed = int(value or fallback)
    except (TypeError, ValueError):
        return fallback
    return max(1, min(parsed, 10_000))


def build_mock_response(image_width: int, image_height: int) -> dict:
    """Build a bbox that remains visible for any uploaded image aspect ratio."""

    if image_width == 640 and image_height == 480:
        bbox = {"x": 120, "y": 80, "width": 150, "height": 140}
    else:
        bbox = {
            "x": round(image_width * 0.18),
            "y": round(image_height * 0.16),
            "width": round(image_width * 0.38),
            "height": round(image_height * 0.46),
        }

    return {
        "detections": [
            {
                "label": "Goosegrass",
                "scientific_name": "Eleusine indica",
                "confidence": 0.92,
                "bbox": bbox,
            }
        ],
        "recommendation": {
            "herbicide_type": "Selective post-emergence grass herbicide (prototype)",
            "application_method": (
                "Apply as a targeted spot spray to young, actively growing weeds "
                "during calm, dry weather."
            ),
            "notes": (
                "Prototype guidance only. Confirm the weed, use only products "
                "registered for corn in the Philippines, and follow the product label "
                "and local agricultural guidance."
            ),
        },
    }


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/results")
def results():
    return render_template("results.html")


@app.get("/signin")
@app.get("/signup")
def auth_page():
    return render_template("auth.html")


@app.get("/account")
def account_page():
    return render_template("account.html")


@app.get("/admin")
def admin_page():
    admin_user = _administrator()
    if admin_user is None:
        return redirect("/signin?role=admin&next=/admin")
    return render_template("admin.html", admin=_public_user(admin_user))


@app.get("/admin/scans")
def admin_scans_page():
    admin_user = _administrator()
    if admin_user is None:
        return redirect("/signin?role=admin&next=/admin/scans")
    return render_template("admin_scans.html", admin=_public_user(admin_user))

@app.get("/admin/users")
def admin_users_page():
    admin_user = _administrator()
    if admin_user is None:
        return redirect("/signin?role=admin&next=/admin/users")
    return render_template("admin_users.html", admin=_public_user(admin_user))

@app.get("/admin/models")
def admin_models_page():
    admin_user = _administrator()
    if admin_user is None:
        return redirect("/signin?role=admin&next=/admin/models")
    return render_template("admin_models.html", admin=_public_user(admin_user))

@app.get("/admin/profile")
def admin_profile_page():
    admin_user = _administrator()
    if admin_user is None:
        return redirect("/signin?role=admin&next=/admin/profile")
    return render_template("admin_profile.html", admin=_public_user(admin_user))


@app.get("/api/auth/me")
def auth_me():
    user = _current_user()
    if user is None:
        return jsonify({"authenticated": False, "user": None})
    return jsonify({"authenticated": True, "user": _public_user(user)})


@app.put("/api/auth/profile/avatar")
def update_user_avatar():
    user = _current_user()
    if not user:
        return jsonify({"error": "You must be signed in."}), 401

    avatar = request.files.get("avatar")
    remove_avatar = request.form.get("remove_avatar") == "true"

    avatar_data = None
    avatar_mime = None
    has_new_avatar = avatar is not None and bool(avatar.filename)
    if has_new_avatar:
        avatar_data = avatar.stream.read(MAX_AVATAR_BYTES + 1)
        if not avatar_data:
            return jsonify({"error": "The selected profile image is empty."}), 400
        if len(avatar_data) > MAX_AVATAR_BYTES:
            return jsonify({"error": "Profile image must be 2 MB or smaller."}), 413
        avatar_mime = _avatar_mime(avatar_data)
        if avatar_mime is None:
            return jsonify({"error": "Use a JPG, PNG, or WebP profile image."}), 415

    with _database_connection() as connection:
        if has_new_avatar:
            connection.execute(
                """
                UPDATE users
                SET avatar_data = ?, avatar_mime = ?, avatar_updated_at = ?
                WHERE id = ?
                """,
                (avatar_data, avatar_mime, _utc_now(), user["id"]),
            )
        elif remove_avatar:
            connection.execute(
                """
                UPDATE users
                SET avatar_data = NULL, avatar_mime = NULL, avatar_updated_at = ?
                WHERE id = ?
                """,
                (_utc_now(), user["id"]),
            )
            
    updated = _current_user()
    return jsonify({"message": "Profile picture updated.", "user": _public_user(updated)})


@app.get("/api/users/<int:user_id>/avatar")
def user_avatar(user_id: int):
    viewer = _current_user()
    if viewer is None or (viewer["role"] != "admin" and viewer["id"] != user_id):
        return jsonify({"error": "Profile image access denied."}), 403

    with _database_connection() as connection:
        row = connection.execute(
            "SELECT avatar_data, avatar_mime, avatar_updated_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
    if row is None or row["avatar_data"] is None:
        return jsonify({"error": "Profile image not found."}), 404

    response = Response(bytes(row["avatar_data"]), mimetype=row["avatar_mime"])
    response.headers["Cache-Control"] = "private, max-age=300"
    response.set_etag(str(row["avatar_updated_at"] or user_id))
    return response


@app.post("/api/auth/signup")
def auth_signup():
    payload = request.get_json(silent=True) or {}
    full_name = str(payload.get("full_name", "")).strip()
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))

    if len(full_name) < 2 or len(full_name) > 80:
        return jsonify({"error": "Enter your full name (2–80 characters)."}), 400
    if not EMAIL_PATTERN.match(email) or len(email) > 160:
        return jsonify({"error": "Enter a valid email address."}), 400
    if len(password) < 8 or len(password) > 128:
        return jsonify({"error": "Password must be 8–128 characters."}), 400

    try:
        with _database_connection() as connection:
            cursor = connection.execute(
                """
                INSERT INTO users (full_name, email, password_hash, role, created_at)
                VALUES (?, ?, ?, 'user', ?)
                """,
                (full_name, email, generate_password_hash(password), _utc_now()),
            )
            user_id = cursor.lastrowid
    except sqlite3.IntegrityError:
        return jsonify({"error": "An account already uses that email."}), 409

    session.clear()
    session["user_id"] = user_id
    return jsonify(
        {
            "message": "Account created.",
            "user": {"id": user_id, "full_name": full_name, "email": email, "role": "user"},
        }
    ), 201


@app.post("/api/auth/login")
def auth_login():
    payload = request.get_json(silent=True) or {}
    email = str(payload.get("email", "")).strip().lower()
    password = str(payload.get("password", ""))

    with _database_connection() as connection:
        user = connection.execute(
            """
            SELECT id, full_name, email, role, password_hash, avatar_updated_at,
                   avatar_data IS NOT NULL AS has_avatar
            FROM users WHERE email = ?
            """,
            (email,),
        ).fetchone()

    if user is None or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Incorrect email or password."}), 401

    session.clear()
    session["user_id"] = user["id"]
    return jsonify({"message": "Signed in.", "user": _public_user(user)})


@app.post("/api/auth/logout")
def auth_logout():
    session.clear()
    return jsonify({"message": "Signed out."})


@app.get("/api/user/scans")
def user_scans():
    user = _current_user()
    if user is None:
        return jsonify({"error": "Sign in to view scan history."}), 401

    with _database_connection() as connection:
        rows = connection.execute(
            """
            SELECT id, label, scientific_name, confidence, created_at
            FROM scans WHERE user_id = ?
            ORDER BY created_at DESC LIMIT 25
            """,
            (user["id"],),
        ).fetchall()
    return jsonify({"scans": [dict(row) for row in rows]})

@app.get("/api/admin/scans")
def admin_scans():
    if _administrator() is None:
        return jsonify({"error": "Administrator access required."}), 403

    page = request.args.get("page", 1, type=int)
    limit = request.args.get("limit", 8, type=int)
    search = request.args.get("search", "", type=str).strip().lower()
    species = request.args.get("species", "", type=str).strip()
    
    offset = (page - 1) * limit
    
    with _database_connection() as connection:
        where_clauses = []
        params = []
        if search:
            where_clauses.append("(COALESCE(users.full_name, 'Guest farmer') LIKE ? OR COALESCE(users.email, '') LIKE ? OR scans.label LIKE ?)")
            params.extend([f"%{search}%", f"%{search}%", f"%{search}%"])
        if species:
            where_clauses.append("scans.label = ?")
            params.append(species)
            
        where_clause = ""
        if where_clauses:
            where_clause = "WHERE " + " AND ".join(where_clauses)
            
        if search:
            total = connection.execute(
                f"SELECT COUNT(*) FROM scans LEFT JOIN users ON users.id = scans.user_id {where_clause}",
                params
            ).fetchone()[0]
        else:
            total = connection.execute(
                f"SELECT COUNT(*) FROM scans {where_clause}",
                params
            ).fetchone()[0]
        
        scans = connection.execute(
            f"""
            SELECT scans.id, scans.label, scans.scientific_name, scans.confidence,
                   scans.created_at, COALESCE(users.full_name, 'Guest farmer') AS farmer,
                   COALESCE(users.email, '') AS farmer_email
            FROM scans LEFT JOIN users ON users.id = scans.user_id
            {where_clause}
            ORDER BY scans.created_at DESC
            LIMIT ? OFFSET ?
            """,
            params + [limit, offset]
        ).fetchall()
        
    return jsonify({
        "scans": [dict(row) for row in scans],
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit)
    })

@app.get("/api/admin/farmers")
def admin_farmers():
    if _administrator() is None:
        return jsonify({"error": "Administrator access required."}), 403

    page = request.args.get("page", 1, type=int)
    limit = request.args.get("limit", 8, type=int)
    search = request.args.get("search", "", type=str).strip().lower()
    
    offset = (page - 1) * limit
    
    with _database_connection() as connection:
        where_clause = "WHERE users.role = 'user'"
        params = []
        if search:
            where_clause += " AND (users.full_name LIKE ? OR users.email LIKE ?)"
            params.extend([f"%{search}%", f"%{search}%"])
            
        total = connection.execute(
            f"SELECT COUNT(*) FROM users {where_clause}",
            params
        ).fetchone()[0]
        
        farmers = connection.execute(
            f"""
            SELECT users.id, users.full_name, users.email, users.created_at,
                   COUNT(scans.id) AS scan_count, MAX(scans.created_at) AS last_scan
            FROM users LEFT JOIN scans ON scans.user_id = users.id
            {where_clause}
            GROUP BY users.id, users.full_name, users.email, users.created_at
            ORDER BY users.created_at DESC
            LIMIT ? OFFSET ?
            """,
            params + [limit, offset]
        ).fetchall()
        
    return jsonify({
        "farmers": [dict(row) for row in farmers],
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit)
    })

@app.route("/api/admin/scans/<int:scan_id>", methods=["PUT", "DELETE"])
def admin_manage_scan(scan_id):
    if _administrator() is None:
        return jsonify({"error": "Administrator access required."}), 403
    
    with _database_connection() as connection:
        if request.method == "DELETE":
            connection.execute("DELETE FROM scans WHERE id = ?", (scan_id,))
            connection.commit()
            return jsonify({"message": "Scan deleted successfully"})
        elif request.method == "PUT":
            data = request.json
            label = data.get("label")
            if not label:
                return jsonify({"error": "Label is required"}), 400
            connection.execute("UPDATE scans SET label = ? WHERE id = ?", (label, scan_id))
            connection.commit()
            return jsonify({"message": "Scan updated successfully"})

@app.route("/api/admin/farmers/<int:user_id>", methods=["PUT", "DELETE"])
def admin_manage_farmer(user_id):
    if _administrator() is None:
        return jsonify({"error": "Administrator access required."}), 403
    
    with _database_connection() as connection:
        if request.method == "DELETE":
            connection.execute("DELETE FROM scans WHERE user_id = ?", (user_id,))
            connection.execute("DELETE FROM users WHERE id = ?", (user_id,))
            connection.commit()
            return jsonify({"message": "User deleted successfully"})
        elif request.method == "PUT":
            data = request.json
            full_name = data.get("full_name")
            if not full_name:
                return jsonify({"error": "Full name is required"}), 400
            connection.execute("UPDATE users SET full_name = ? WHERE id = ?", (full_name, user_id))
            connection.commit()
            return jsonify({"message": "User updated successfully"})


@app.get("/api/admin/summary")
def admin_summary():
    if _administrator() is None:
        return jsonify({"error": "Administrator access required."}), 403

    with _database_connection() as connection:
        registered_users = connection.execute(
            "SELECT COUNT(*) FROM users WHERE role = 'user'"
        ).fetchone()[0]
        total_scans = connection.execute("SELECT COUNT(*) FROM scans").fetchone()[0]
        scans_today = connection.execute(
            "SELECT COUNT(*) FROM scans WHERE date(created_at) = date('now')"
        ).fetchone()[0]
        guest_scans = connection.execute(
            "SELECT COUNT(*) FROM scans WHERE user_id IS NULL"
        ).fetchone()[0]
        species_rows = connection.execute(
            """
            SELECT label, COUNT(*) AS count
            FROM scans GROUP BY label ORDER BY count DESC, label ASC
            """
        ).fetchall()
        weekly_scans = connection.execute(
            """
            SELECT date(created_at) as day, COUNT(*) as count
            FROM scans 
            WHERE created_at >= date('now', '-6 days')
            GROUP BY date(created_at)
            ORDER BY date(created_at) ASC
            """
        ).fetchall()

    species_counts = {row["label"]: row["count"] for row in species_rows}
    species = [
        {
            "label": label,
            "scientific_name": scientific_name,
            "count": species_counts.get(label, 0),
        }
        for label, scientific_name in TARGET_SPECIES
    ]
    species.sort(key=lambda row: (-row["count"], row["label"]))

    return jsonify(
        {
            "stats": {
                "registered_users": registered_users,
                "total_scans": total_scans,
                "scans_today": scans_today,
                "guest_scans": guest_scans,
            },
            "species": species,
            "weekly_trend": [dict(row) for row in weekly_scans],
        }
    )


@app.put("/api/admin/profile")
def admin_profile_update():
    administrator = _administrator()
    if administrator is None:
        return jsonify({"error": "Administrator access required."}), 403

    full_name = str(request.form.get("full_name", "")).strip()
    email = str(request.form.get("email", "")).strip().lower()
    avatar = request.files.get("avatar")
    remove_avatar = request.form.get("remove_avatar") == "true"

    if len(full_name) < 2 or len(full_name) > 80:
        return jsonify({"error": "Enter a full name between 2 and 80 characters."}), 400
    if not EMAIL_PATTERN.match(email) or len(email) > 160:
        return jsonify({"error": "Enter a valid email address."}), 400

    avatar_data = None
    avatar_mime = None
    has_new_avatar = avatar is not None and bool(avatar.filename)
    if has_new_avatar:
        avatar_data = avatar.stream.read(MAX_AVATAR_BYTES + 1)
        if not avatar_data:
            return jsonify({"error": "The selected profile image is empty."}), 400
        if len(avatar_data) > MAX_AVATAR_BYTES:
            return jsonify({"error": "Profile image must be 2 MB or smaller."}), 413
        avatar_mime = _avatar_mime(avatar_data)
        if avatar_mime is None:
            return jsonify({"error": "Use a JPG, PNG, or WebP profile image."}), 415

    try:
        with _database_connection() as connection:
            connection.execute(
                "UPDATE users SET full_name = ?, email = ? WHERE id = ?",
                (full_name, email, administrator["id"]),
            )
            if has_new_avatar:
                connection.execute(
                    """
                    UPDATE users
                    SET avatar_data = ?, avatar_mime = ?, avatar_updated_at = ?
                    WHERE id = ?
                    """,
                    (avatar_data, avatar_mime, _utc_now(), administrator["id"]),
                )
            elif remove_avatar:
                connection.execute(
                    """
                    UPDATE users
                    SET avatar_data = NULL, avatar_mime = NULL, avatar_updated_at = ?
                    WHERE id = ?
                    """,
                    (_utc_now(), administrator["id"]),
                )
    except sqlite3.IntegrityError:
        return jsonify({"error": "Another account already uses that email."}), 409

    updated = _current_user()
    return jsonify({"message": "Admin profile updated.", "user": _public_user(updated)})


@app.put("/api/admin/password")
def admin_password_update():
    administrator = _administrator()
    if administrator is None:
        return jsonify({"error": "Administrator access required."}), 403

    payload = request.get_json(silent=True) or {}
    current_password = str(payload.get("current_password", ""))
    new_password = str(payload.get("new_password", ""))
    if len(new_password) < 8 or len(new_password) > 128:
        return jsonify({"error": "New password must be 8–128 characters."}), 400
    if current_password == new_password:
        return jsonify({"error": "Choose a password different from the current one."}), 400

    with _database_connection() as connection:
        row = connection.execute(
            "SELECT password_hash FROM users WHERE id = ?", (administrator["id"],)
        ).fetchone()
        if row is None or not check_password_hash(row["password_hash"], current_password):
            return jsonify({"error": "Current password is incorrect."}), 401
        connection.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (generate_password_hash(new_password), administrator["id"]),
        )

    return jsonify({"message": "Admin password updated."})


@app.get("/api/admin/scans/export")
def admin_scan_export():
    if _administrator() is None:
        return jsonify({"error": "Administrator access required."}), 403

    with _database_connection() as connection:
        rows = connection.execute(
            """
            SELECT scans.id, COALESCE(users.full_name, 'Guest farmer') AS farmer,
                   COALESCE(users.email, '') AS email, scans.label,
                   scans.scientific_name, scans.confidence, scans.created_at
            FROM scans LEFT JOIN users ON users.id = scans.user_id
            ORDER BY scans.created_at DESC
            """
        ).fetchall()

    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(
        ["Scan ID", "Farmer", "Email", "Detection", "Scientific name", "Confidence", "Timestamp"]
    )
    for row in rows:
        writer.writerow(
            [
                row["id"],
                _csv_cell(row["farmer"]),
                _csv_cell(row["email"]),
                _csv_cell(row["label"]),
                _csv_cell(row["scientific_name"]),
                f"{float(row['confidence']):.2%}",
                row["created_at"],
            ]
        )

    filename = f"grassguard-scan-log-{datetime.now(timezone.utc):%Y%m%d}.csv"
    response = Response(output.getvalue(), mimetype="text/csv")
    response.headers["Content-Disposition"] = f'attachment; filename="{filename}"'
    response.headers["Cache-Control"] = "no-store"
    return response


@app.post("/api/detect")
def detect():
    if "image" not in request.files:
        return jsonify({"error": "Please attach an image using the 'image' field."}), 400

    image = request.files["image"]
    if not image.filename:
        return jsonify({"error": "No image was selected."}), 400

    extension = Path(image.filename).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        return jsonify({"error": "Use a JPG, PNG, or WebP image."}), 415

    if not (image.mimetype or "").startswith("image/"):
        return jsonify({"error": "The uploaded file is not recognized as an image."}), 415

    # The prototype does not persist farmer photos. Reading one byte is enough to
    # reject an empty upload while keeping the endpoint ready for a future model.
    if not image.stream.read(1):
        return jsonify({"error": "The uploaded image is empty."}), 400
    image.stream.seek(0)

    image_width = _clamped_dimension(request.form.get("image_width"), 640)
    image_height = _clamped_dimension(request.form.get("image_height"), 480)

    result = build_mock_response(image_width, image_height)
    detection = result["detections"][0]
    with _database_connection() as connection:
        connection.execute(
            """
            INSERT INTO scans (user_id, label, scientific_name, confidence, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                session.get("user_id"),
                detection["label"],
                detection["scientific_name"],
                detection["confidence"],
                _utc_now(),
            ),
        )
    result["scan_saved_to_account"] = bool(session.get("user_id"))
    return jsonify(result)


@app.errorhandler(413)
def file_too_large(_error):
    return jsonify({"error": "Image is too large. Choose a file under 10 MB."}), 413


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
