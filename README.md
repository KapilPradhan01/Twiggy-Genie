# Twiggy Genie — Milestone 1

## Overview

Twiggy Genie is an AI-powered food ordering assistant. Milestone 1 implements the backend foundation, MongoDB integration, authentication, user profiles, and evaluation-token functionality.

## Features

- MongoDB connection and indexes
- JSON importer for restaurants and dishes
- Argon2 password hashing
- JWT bearer authentication
- User registration and login
- User profile retrieval and updates
- Evaluation token generation through `POST /api/eval/token`

## Project Structure

```text
Twiggy-Genie/
├── backend/
│   ├── app/
│   │   ├── agent/
│   │   ├── evals/
│   │   ├── mcp/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── dependencies.py
│   │   ├── main.py
│   │   ├── schemas.py
│   │   └── security.py
│   ├── data/
│   │   ├── restaurants.json
│   │   ├── dishes.json
│   │   └── intents.json
│   ├── scripts/
│   ├── tests/
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── public/
│   ├── src/
│   ├── package.json
│   └── vite.config.js
└── README.md
```

## 1. Prerequisites

- Python 3.13
- Node.js and npm
- MongoDB Atlas account
- Git

## 2. Backend Setup

Open the terminal and execute:

```bash
cd backend

python3 -m venv .venv
source .venv/bin/activate

pip install -r requirements.txt

cp .env.example .env
```

For Windows PowerShell:

```powershell
cd backend

py -3 -m venv .venv
.venv\Scripts\Activate.ps1

pip install -r requirements.txt

Copy-Item .env.example .env
```

Configure the `.env` file with your MongoDB Atlas connection URI, database name, JWT secret, and Gemini API key as required by the application.

**Never commit your actual `.env` file or expose API keys and credentials.**

## 3. Import Dataset

Make sure the following JSON files are available inside `backend/data/`:

- `restaurants.json`
- `dishes.json`
- `intents.json`

Run:

```bash
python -m scripts.import_dataset
```

Expected dataset counts:

- Restaurants: 120
- Dishes: 3,000

The importer uses upsert operations to avoid duplicate records when rerun.

## 4. Run Backend

From the `backend/` directory:

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API documentation:

http://127.0.0.1:8000/docs

## 5. Test Evaluation Token

Open Swagger UI and execute:

`POST /api/eval/token`

Example request:

```json
{
  "diet": "veg",
  "allergens": ["peanut"],
  "city": "Bengaluru",
  "budget": 500
}
```

Copy the returned token.

Click **Authorize** in Swagger and paste the raw token without the `Bearer` prefix.

Then test:

`GET /api/users/me`

## 6. Test User Registration

Endpoint:

`POST /api/auth/register`

Example request:

```json
{
  "name": "Test User",
  "email": "test@example.com",
  "password": "StrongPass123!",
  "diet": "veg",
  "allergens": ["peanut"],
  "city": "Bengaluru",
  "budget": 500,
  "address": "Indiranagar, Bengaluru"
}
```

Next, test:

`POST /api/auth/login`

Use the registered email and password. Copy the returned JWT token and authorize subsequent requests.

## 7. Update User Profile

Endpoint:

`PATCH /api/users/me`

Example request:

```json
{
  "budget": 700,
  "allergens": ["peanut", "tree_nut"]
}
```

## 8. Run Unit Tests

From the `backend/` directory:

```bash
pytest -q
```

## 9. Frontend Setup

Open another terminal:

```bash
cd frontend

npm install

npm run dev
```

The Vite development server normally runs at:

http://localhost:5173

Configure the frontend API base URL using the appropriate environment variable.

## API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Root endpoint |
| GET | `/health` | Health check |
| POST | `/api/auth/register` | Register user |
| POST | `/api/auth/login` | User login |
| POST | `/api/eval/token` | Generate evaluation token |
| GET | `/api/users/me` | Retrieve user profile |
| PATCH | `/api/users/me` | Update user profile |

## Security Notes

- Passwords are hashed using Argon2.
- Authentication uses JWT bearer tokens.
- Never commit `.env` files.
- Keep MongoDB credentials and Gemini API keys private.
- Restaurant descriptions and other external content should be treated as untrusted data.

## Technology Stack

- **Backend:** Python, FastAPI
- **Database:** MongoDB Atlas
- **Authentication:** JWT, Argon2
- **Frontend:** React, Vite
- **AI Integration:** Google Gemini API

## Project Status

Milestone 1 establishes the backend foundation, database integration, authentication, and user profile functionality. Additional features include restaurant discovery, menus, cart management, orders, MCP tools, and Gemini-powered AI assistance.