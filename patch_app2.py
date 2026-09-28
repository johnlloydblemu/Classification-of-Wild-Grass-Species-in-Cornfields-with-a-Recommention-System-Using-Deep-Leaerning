import re

with open('app.py', 'r', encoding='utf-8') as f:
    content = f.read()

old_summary = """        scans = connection.execute(
            \"\"\"
            SELECT scans.id, scans.label, scans.scientific_name, scans.confidence,
                   scans.created_at, COALESCE(users.full_name, 'Guest farmer') AS farmer,
                   COALESCE(users.email, '') AS farmer_email
            FROM scans LEFT JOIN users ON users.id = scans.user_id
            ORDER BY scans.created_at DESC LIMIT 250
            \"\"\"
        ).fetchall()
        farmers = connection.execute(
            \"\"\"
            SELECT users.id, users.full_name, users.email, users.created_at,
                   COUNT(scans.id) AS scan_count, MAX(scans.created_at) AS last_scan
            FROM users LEFT JOIN scans ON scans.user_id = users.id
            WHERE users.role = 'user'
            GROUP BY users.id, users.full_name, users.email, users.created_at
            ORDER BY users.created_at DESC
            \"\"\"
        ).fetchall()
        weekly_scans = connection.execute"""

new_summary = """        weekly_scans = connection.execute"""

content = content.replace(old_summary, new_summary)

old_return = """    return jsonify(
        {
            "stats": {
                "registered_users": registered_users,
                "total_scans": total_scans,
                "scans_today": scans_today,
                "guest_scans": guest_scans,
            },
            "species": species,
            "recent_scans": [dict(row) for row in scans],
            "farmers": [dict(row) for row in farmers],
            "weekly_trend": [dict(row) for row in weekly_scans],
        }
    )"""

new_return = """    return jsonify(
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
    )"""

content = content.replace(old_return, new_return)

with open('app.py', 'w', encoding='utf-8') as f:
    f.write(content)
