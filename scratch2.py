import sqlite3
import time

conn = sqlite3.connect('data/grassguard.db')
start = time.time()
conn.execute("SELECT COUNT(*) FROM scans LEFT JOIN users ON users.id = scans.user_id").fetchone()
print(f"COUNT(*) took {time.time() - start:.3f} seconds")

start = time.time()
conn.execute("SELECT COUNT(*) FROM scans").fetchone()
print(f"COUNT(*) without JOIN took {time.time() - start:.3f} seconds")
