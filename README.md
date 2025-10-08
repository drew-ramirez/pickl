## TiewhyTCS Monorepo

This repository hosts two projects that work together:

- `lol-screenshot-parser/` - Python backend that processes League of Legends screenshots into structured stats.
- `frontend/` - SvelteKit + TypeScript frontend that renders the generated stats.

### Backend (Python)
1. Activate the virtual environment:
   ```powershell
   cd lol-screenshot-parser
   .\venv\Scripts\Activate.ps1
   ```
2. Run the parser:
   ```powershell
   python main.py
   ```
3. Updated stats are written to `lol-screenshot-parser/game_stats.json`.

### Frontend (SvelteKit)
1. Install dependencies:
   ```powershell
   cd frontend
   npm install
   ```
2. Start the dev server:
   ```powershell
   npm run dev -- --open
   ```
3. Production builds emit static assets to `frontend/build/`.

### Workflow Notes
- Regenerate `game_stats.json` before testing frontend changes so the UI reflects current data.
- Keep backend and frontend dependencies isolated (`venv` for Python, `node_modules` for SvelteKit).
- Shared documentation can live in this README.
