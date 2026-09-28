import sqlite3
conn = sqlite3.connect('data/grassguard.db')
print(conn.execute("SELECT sql FROM sqlite_master WHERE name='users'").fetchone()[0])
print(conn.execute("SELECT sql FROM sqlite_master WHERE name='scans'").fetchone()[0])
