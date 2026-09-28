import sqlite3
import random
from datetime import datetime, timedelta

DB_PATH = 'data/grassguard.db'

def populate_mock_data():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    cursor.execute("DELETE FROM scans")
    cursor.execute("DELETE FROM users WHERE role != 'admin'")
    
    now = datetime.utcnow()
    
    # 1. Create Mock Users (2,450 Users)
    print("Inserting 2,450 users...")
    users_data = []
    for i in range(1, 2451):
        # distributed mostly in the past 30 days, some older
        days_ago = random.randint(1, 30) if random.random() < 0.8 else random.randint(31, 100)
        created_at = (now - timedelta(days=days_ago)).isoformat() + "Z"
        users_data.append((f"Farmer User {i}", f"farmer{i}@example.com", "hash", 'user', created_at))
    
    cursor.executemany(
        "INSERT INTO users (full_name, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)",
        users_data
    )
    
    # Get user IDs for assigning to scans
    cursor.execute("SELECT id FROM users WHERE role = 'user'")
    user_ids = [row[0] for row in cursor.fetchall()]

    # 2. Create Mock Scans (14,890 Scans)
    print("Inserting 14,890 scans...")
    species_list = ["Goosegrass", "Barnyard grass", "Cogon grass", "Itchgrass", "Johnson grass"]
    weights = [35, 25, 20, 10, 10]
    
    scans_data = []
    for _ in range(14890):
        sp = random.choices(species_list, weights=weights, k=1)[0]
        sci = {
            "Goosegrass": "Eleusine indica",
            "Barnyard grass": "Echinochloa crus-galli",
            "Cogon grass": "Imperata cylindrica",
            "Itchgrass": "Rottboellia cochinchinensis",
            "Johnson grass": "Sorghum halepense"
        }[sp]
        
        # Distribute scans mostly in the last week, but some throughout the month
        days_ago = random.randint(0, 7) if random.random() < 0.7 else random.randint(8, 30)
        created_at = (now - timedelta(days=days_ago, hours=random.randint(0, 23))).isoformat() + "Z"
        
        user_id = random.choice(user_ids) if random.random() > 0.2 else None
        conf = round(random.uniform(70.0, 99.0), 1)
        
        scans_data.append((user_id, sp, sci, conf, created_at))
        
    cursor.executemany(
        "INSERT INTO scans (user_id, label, scientific_name, confidence, created_at) VALUES (?, ?, ?, ?, ?)",
        scans_data
    )
    
    conn.commit()
    conn.close()
    print("Dashboard data successfully populated with THOUSANDS of records!")

if __name__ == "__main__":
    populate_mock_data()
