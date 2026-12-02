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

The Vercel settings are in `vercel.json`. Build from this `frontend` directory; the command is `npm run build` and the output directory is `dist`.

### Deploy with the Vercel CLI (PowerShell)

Run these commands in PowerShell. The `.cmd` suffix avoids PowerShell execution-policy errors with npm's script wrappers.

```powershell
cd C:\Users\HP\Desktop\ayushbhai\frontend
npm.cmd ci
npm.cmd run build
npx.cmd --yes vercel login
npx.cmd --yes vercel link
npx.cmd --yes vercel env add VITE_API_BASE_URL production
npx.cmd --yes vercel env add VITE_API_BASE_URL preview
npx.cmd --yes vercel --prod
```

When prompted for the environment variable value, enter:

```text
https://aayushbhai.onrender.com
```

For a preview deployment, use `npx.cmd --yes vercel` instead of the final `--prod` command. After changing a Vercel environment variable, deploy again so Vite includes it in the build.

### Deploy through GitHub

Import this repository in Vercel and set **Root Directory** to `frontend`. Keep the build command as `npm run build` and output directory as `dist`. Add `VITE_API_BASE_URL` with value `https://aayushbhai.onrender.com` for Production and Preview, then deploy. Future pushes to the connected branch will trigger builds.

The API is hosted separately from this frontend. It must remain available at the URL above and allow requests from the deployed Vercel site.
