# GamePulse

Gaming performance and network analytics.

## Frontend

The React app uses JavaScript, Vite and Tailwind CSS. From the repository root, run

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. Edit `frontend/src/App.jsx` to change the starter screen.

From `frontend/`, run `npm run lint` to check the code, `npm run build` to create a production build in `dist/`, and `npm run preview` to serve that build locally.

## Backend

The Express API uses Node.js 22.9+ and JavaScript. In a separate terminal at the repository root, run

```sh
cd backend
npm ci
npm run dev
```

Open [the health endpoint](http://127.0.0.1:3000/api/health) to check that the API returns `{"status":"ok"}`. This checks the server only. No database is required.

Use `npm start` inside `backend/` to run without automatic restarts.

## Local configuration

The defaults work without local files. To customize them, run these commands once from the repository root before starting the servers.

```sh
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env
```

- `backend/.env` sets `PORT` (default `3000`).
- `frontend/.env` sets `API_TARGET` (default `http://127.0.0.1:3000`). Vite forwards development requests under `/api` to this address. Keep its port in sync with `PORT`.

Restart both servers after editing these files. Visit `/api/health` on the Vite server to test the connection. Git ignores local environment files. Keep credentials out of the example files and browser code.
