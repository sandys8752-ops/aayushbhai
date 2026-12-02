# ClubHive frontend

Standalone React frontend built with Vite. It lives in the top-level `frontend/` directory and is independent of the Python backend, so it can be deployed as its own Vercel project.

## Run locally

```sh
npm install
npm run dev
```

## Connect the backend

Set `VITE_API_BASE_URL` to the deployed backend's origin (for example, `https://your-api.onrender.com`). If it is omitted, the app uses `https://aayushbhai.onrender.com`. You can set it in a local `frontend/.env.local` file or in the Vercel project environment variables. The value must be available at build time and should not include a trailing path such as `/api`.

The frontend calls these backend routes:

- `GET /api/users`
- `GET /api/events`
- `GET /api/events/:id`
- `POST /api/registrations`
- `DELETE /api/registrations`
- `GET /api/me/registrations?user_id=...`
- `GET /api/events/:id/registrations`

The Flask backend enables CORS for browser requests from the Vercel production and preview origins, including JSON POST and DELETE preflight requests. The user selector is populated from the database; selecting a student loads their registrations, while selecting an organizer shows their events and attendee lists. The API has no sign-in or authorization, so these user selection controls are for choosing an existing account, not authentication.

## Deploy to Vercel

Create a Vercel project from this repository and set **Root Directory** to `frontend`. Vercel will detect Vite; use `npm run build` for the build command and `dist` for the output directory. Add `VITE_API_BASE_URL` under the Vercel project's environment variables, then redeploy. The Python backend remains a separately deployed service.
