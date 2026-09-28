import sqlite3
import time

conn = sqlite3.connect('data/grassguard.db')
start = time.time()
conn.execute("""
    SELECT users.id, users.full_name, users.email, users.created_at,
           COUNT(scans.id) AS scan_count, MAX(scans.created_at) AS last_scan
    FROM users LEFT JOIN scans ON scans.user_id = users.id
    WHERE users.role = 'user'
    GROUP BY users.id, users.full_name, users.email, users.created_at
    ORDER BY users.created_at DESC
    LIMIT 8 OFFSET 0
""").fetchall()
print(f"Farmers query took {time.time() - start:.3f} seconds")
