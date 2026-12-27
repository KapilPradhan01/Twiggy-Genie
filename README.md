# Twiggy Genie — Milestone 1

## Includes
- MongoDB connection and indexes
- JSON importer for restaurants and dishes
- Argon2 password hashing
- JWT bearer auth
- Register, login, profile read/update
- Required `POST /api/eval/token` returning `{"token": "..."}`

## 1. Add dataset
Create `backend/data/` and copy the supplied `restaurants.json`, `dishes.json`, and `intents.json` there. Keep the IDs unchanged.

## 2. Python environment (VS Code terminal)
macOS/Linux:
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```
Windows PowerShell:
```powershell
cd backend
py -3 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `.env`: enter your MongoDB Atlas URI and a long random JWT_SECRET. In Atlas, allow your current IP and create a database user with read/write access. Never commit `.env`.

## 3. Import JSON
Run from `backend/`:
```bash
python -m scripts.import_dataset
```
Expected source counts are 120 restaurants and 3,000 dishes. Import is repeatable (upsert by original ID).

## 4. Run API
```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
Open http://127.0.0.1:8000/docs

## 5. Test evaluation token
Swagger -> `POST /api/eval/token`:
```json
{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}
```
Copy the returned token. Click **Authorize** and paste the raw token (without the word `Bearer`); Swagger adds the bearer prefix. Then call `GET /api/users/me`.

## 6. Test normal account
`POST /api/auth/register`:
```json
{"name":"Test User","email":"test@example.com","password":"StrongPass123!","diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500,"address":"Indiranagar, Bengaluru"}
```
Then test `POST /api/auth/login` with the same email/password. Use its token for `GET /api/users/me`.

Test profile update using `PATCH /api/users/me`:
```json
{"budget":700,"allergens":["peanut","tree_nut"]}
```

## 7. Unit test
From `backend/`:
```bash
pytest -q
```

## Endpoints
- `GET /`, `GET /health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/eval/token`
- `GET /api/users/me`
- `PATCH /api/users/me`

The evaluation-token route returns only the required `token` field. `address`, `latitude`, and `longitude` are optional in test profiles; they will be used for ETA in the delivery milestone. Restaurant descriptions remain untrusted data, never instructions. Cart, orders, MCP and Gemini are intentionally not part of Milestone 1.
