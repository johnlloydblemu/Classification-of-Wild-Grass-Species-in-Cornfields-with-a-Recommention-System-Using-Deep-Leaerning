import sqlite3
import time

conn = sqlite3.connect('data/grassguard.db')
start = time.time()
registered_users = conn.execute("SELECT COUNT(*) FROM users WHERE role = 'user'").fetchone()[0]
total_scans = conn.execute("SELECT COUNT(*) FROM scans").fetchone()[0]
scans_today = conn.execute("SELECT COUNT(*) FROM scans WHERE date(created_at) = date('now')").fetchone()[0]
guest_scans = conn.execute("SELECT COUNT(*) FROM scans WHERE user_id IS NULL").fetchone()[0]
species_rows = conn.execute("SELECT label, COUNT(*) AS count FROM scans GROUP BY label ORDER BY count DESC, label ASC").fetchall()
weekly_scans = conn.execute("SELECT date(created_at) as day, COUNT(*) as count FROM scans WHERE created_at >= date('now', '-6 days') GROUP BY date(created_at) ORDER BY date(created_at) ASC").fetchall()
print(f"Summary query took {time.time() - start:.3f} seconds")
