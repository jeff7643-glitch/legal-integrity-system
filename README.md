# Legal Integrity System

A full-stack case-management system for the Advocates Complaints Commission.

## Stack

- React and TypeScript
- Express and TypeScript
- PostgreSQL
- Docker Compose
- JWT authentication
- Multer evidence uploads

## Local development

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the environment template:

   ```bash
   cp .env.example .env
   ```

3. Set `POSTGRES_PASSWORD`, a strong `JWT_SECRET`, `ADMIN_EMAIL`, and a unique
   `ADMIN_PASSWORD` in `.env`. Use a URL-safe database password. The first
   configured administrator is created only when the users table is empty.

4. Run the application:

   ```bash
   docker compose up -d db
   npm run dev
   ```

The interface is available at `http://localhost:5173`.

## Docker deployment

For local development:

```bash
docker compose up --build -d
```

The application is served on `http://localhost:3001`.

## GitHub Pages sign-in interface

Every push to `main` builds and deploys a static sign-in interface at
https://jeff7643-glitch.github.io/legal-integrity-system/.

GitHub Pages cannot run the API or database. The sign-in controls are disabled
on this page; no credentials or case data are accepted. Use the privately
hosted full-stack application for authenticated casework.

## Public deployment on Render

The repository includes a Render Blueprint that deploys the API and React app,
creates a private PostgreSQL database, generates the JWT and initial admin
password secrets, and provisions persistent evidence storage.

1. Open [Deploy to Render](https://render.com/deploy?repo=https://github.com/jeff7643-glitch/legal-integrity-system).
2. Sign in to Render, review the Blueprint, and confirm the service and database
   plans and any costs before creating resources.
3. Configure `ADMIN_EMAIL` during Blueprint setup. After the first successful
   deploy, find the generated `ADMIN_PASSWORD` in the web service's Render
   environment settings and sign in with that configured email.

The blueprint starts with an empty case list and creates the initial
administrator from its generated password. Do not store real complaints,
evidence, or personal information until the system has undergone an appropriate
security and privacy review.
