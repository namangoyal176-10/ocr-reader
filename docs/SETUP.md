# Local Setup Instructions

## Prerequisites
- **Node.js** 20+ and `npm`
- **Python 3.11** (recommended for PaddlePaddle/PaddleOCR wheel compatibility)

## macOS (Apple Silicon & Intel) & Linux
```bash
# Backend
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

## Windows (PowerShell)
```powershell
# Backend
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

## Running Tests
```bash
# Frontend unit + React Testing Library + axe-core accessibility tests
cd frontend && npx vitest run

# Backend Pytest suite
cd backend && .venv/bin/pytest -v
```
