# MSEF Website

Back end: FastAPI + PostgreSQL. Front end: React (Vite) in `frontend/`.

## Back end
1. `python -m venv venv` then `venv\Scripts\activate`
2. `pip install -r requirements.txt`
3. Copy `.env.example` to `.env` and fill in the password and a secret
   (`python -c "import secrets; print(secrets.token_hex(32))"`)
4. `python create_tables.py` (first time only)
5. `python create_admin.py someone@example.com` (first time only)
6. `uvicorn app.main:app --reload` then open http://127.0.0.1:8000/docs

## Front end
1. `cd frontend`, `npm install`, `npm run dev`
2. Open http://localhost:5173

## Deploy the front end and API together on Heroku
The Node.js buildpack builds `frontend/dist`, and FastAPI serves the built app and
its client-side routes from the same origin as the API.

1. In Heroku **Settings → Buildpacks**, add **heroku/nodejs** before **heroku/python**.
   For an existing Python app, you can add Node.js first with
   `heroku buildpacks:add heroku/nodejs --index 1 -a YOUR_APP_NAME`.
2. Deploy the repository root. The root `heroku-postbuild` script installs the
   frontend dependencies and runs its Vite production build automatically.
3. Keep the existing web Procfile command on Uvicorn. Set `APP_URL` to the public
   site URL and configure the required database, secret-key, and email config vars.
   `VITE_API_URL` is not needed when the frontend and API share this origin.
