.PHONY: install backend frontend dev test

install:
	cd backend && python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
	cd frontend && npm install

backend:
	cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

frontend:
	cd frontend && npm run dev

# Run both (Ctrl+C stops both)
dev:
	$(MAKE) -j2 backend frontend

test:
	cd backend && .venv/bin/pytest -q && .venv/bin/ruff check app tests
	cd frontend && npm run lint && npm run build
