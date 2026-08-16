# Wild Grass Detection & Recommendation System

A mobile-first Flask and vanilla JavaScript thesis prototype for the complete upload → mock detection → results and recommendation flow. Farmers may scan as guests or optionally create an account to save result history. Use Python 3.10 or newer.

## Run locally

1. Open a terminal in the project folder.
2. Create and activate a virtual environment:

   **Windows PowerShell**

   ```powershell
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

   **macOS / Linux**

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```

3. Install the backend dependency:

   ```bash
   pip install -r backend/requirements.txt
   ```

4. Start Flask:

   ```bash
   python backend/app.py
   ```

5. Open [http://127.0.0.1:5000](http://127.0.0.1:5000).

The phone-camera control works when opened on a compatible mobile browser. For testing from another device on the same network, change the host in `backend/app.py` from `127.0.0.1` to `0.0.0.0` and open the computer's local network address on the phone.

## Project structure

```text
backend/
  app.py                 Flask server and mocked POST /api/detect
  requirements.txt
frontend/
  index.html             Upload screen
  results.html           Detection and recommendation screen
  auth.html              Optional sign-in and sign-up screen
  account.html           Farmer profile and scan history
  admin.html             Protected administration dashboard
  assets/                Offline SVG brand and illustration
  css/styles.css         Public scan and results styling
  css/portal.css         Account and administration styling
  js/app.js              Upload, preview, API call, and navigation
  js/results.js          Results cards and bounding-box rendering
  js/auth.js             Account creation and sign-in
  js/account.js          Farmer profile and history
  js/admin.js            Administration dashboard
```

## Account and admin access

Accounts are optional. Guest farmers can still use the complete scan flow. When signed in, the detected species, confidence score, and scan time are added to the farmer's history. Uploaded image files are never written to the database.

For local testing, open [http://127.0.0.1:5000/admin](http://127.0.0.1:5000/admin) and use:

```text
Email: admin@grassguard.local
Password: Admin123!
```

Change the demo values before any shared deployment by setting these environment variables before starting Flask:

```powershell
$env:GRASSGUARD_ADMIN_EMAIL = "your-admin@example.com"
$env:GRASSGUARD_ADMIN_PASSWORD = "a-strong-unique-password"
$env:GRASSGUARD_SECRET_KEY = "a-long-random-secret"
python backend/app.py
```

Local users and scan results are stored in `backend/data/grassguard.db`. Passwords are hashed with Werkzeug; plaintext passwords and uploaded photos are not stored.

## API

Send multipart form data to `POST /api/detect` with an image in the `image` field. The optional `image_width` and `image_height` fields let the mock endpoint return a bounding box sized to the browser preview. The uploaded file is validated in memory and is not saved.

The current recommendation is intentionally marked as prototype guidance. It is not field-use advice and should be replaced with validated agronomic rules before deployment.
