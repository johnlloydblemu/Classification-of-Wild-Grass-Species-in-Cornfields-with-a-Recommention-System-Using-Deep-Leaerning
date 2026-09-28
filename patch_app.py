import re

with open('app.py', 'r', encoding='utf-8') as f:
    content = f.read()

old_scans = """@app.get("/api/admin/scans")
def admin_scans():
    if _administrator() is None:
        return jsonify({"error": "Administrator access required."}), 403

    with _database_connection() as connection:
        scans = connection.execute(
            \"\"\"
            SELECT scans.id, scans.label, scans.scientific_name, scans.confidence,
                   scans.created_at, COALESCE(users.full_name, 'Guest farmer') AS farmer,
                   COALESCE(users.email, '') AS farmer_email
            FROM scans LEFT JOIN users ON users.id = scans.user_id
            ORDER BY scans.created_at DESC
            \"\"\"
        ).fetchall()
    return jsonify({"scans": [dict(row) for row in scans]})"""

new_scans = """@app.get("/api/admin/scans")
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
            
        total = connection.execute(
            f"SELECT COUNT(*) FROM scans LEFT JOIN users ON users.id = scans.user_id {where_clause}",
            params
        ).fetchone()[0]
        
        scans = connection.execute(
            f\"\"\"
            SELECT scans.id, scans.label, scans.scientific_name, scans.confidence,
                   scans.created_at, COALESCE(users.full_name, 'Guest farmer') AS farmer,
                   COALESCE(users.email, '') AS farmer_email
            FROM scans LEFT JOIN users ON users.id = scans.user_id
            {where_clause}
            ORDER BY scans.created_at DESC
            LIMIT ? OFFSET ?
            \"\"\",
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
            f\"\"\"
            SELECT users.id, users.full_name, users.email, users.created_at,
                   COUNT(scans.id) AS scan_count, MAX(scans.created_at) AS last_scan
            FROM users LEFT JOIN scans ON scans.user_id = users.id
            {where_clause}
            GROUP BY users.id, users.full_name, users.email, users.created_at
            ORDER BY users.created_at DESC
            LIMIT ? OFFSET ?
            \"\"\",
            params + [limit, offset]
        ).fetchall()
        
    return jsonify({
        "farmers": [dict(row) for row in farmers],
        "total": total,
        "page": page,
        "pages": max(1, (total + limit - 1) // limit)
    })"""

content = content.replace(old_scans, new_scans)

with open('app.py', 'w', encoding='utf-8') as f:
    f.write(content)
