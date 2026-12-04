# AGENTS.md — OpenCode Rules for 1shopapp

## Git & GitHub Policy
- **NEVER push code to GitHub** unless the user explicitly requests it.
- Only commit code when the user explicitly asks for a commit.
- Always ask before pushing to remote.

## Project Conventions
- Frontend: React + Vite, SCSS modules, Emotion styled-components
- Backend: Express + Sequelize + SQLite, running on port 5000
- Design: Neutral monochrome palette (#111827, #374151, #6b7280, #9ca3af, #e5e7eb), glassmorphism cards

## Commands
```bash
# Frontend dev server (port 5173)
npm run dev

# Backend server (port 5000) — run from backend/
cd backend && npm start

# Build
npm run build
```
