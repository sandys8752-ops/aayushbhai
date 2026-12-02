# Events API

Flask API backed by Supabase.

## Deploy to Render

1. Push this folder to a GitHub, GitLab, or Bitbucket repository.
2. In Render, choose **New > Blueprint** and connect that repository. Render reads `render.yaml` to create the web service.
3. Enter `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` when prompted, then deploy.

For a manual Web Service instead, use:

- Runtime: **Python 3**
- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn app:app`
- Environment variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`

The `.env` file is for local development only and is ignored by Git. Add its variable values in Render's environment settings; do not upload the file.

## Local development

Install dependencies with `pip install -r requirements.txt`, set the two Supabase environment variables (or put them in a local `.env` file), and run `python app.py`.

All API routes are unauthenticated and CORS allows any origin, as configured in `app.py`.
