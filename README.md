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

2. Start PostgreSQL with Docker:

   ```bash
   docker compose up -d db
   ```

3. Copy the environment template:

   ```bash
   cp .env.example .env
   ```

4. Run the application:

   ```bash
   npm run dev
   ```

The interface is available at `http://localhost:5173`.

Demo account:

- Email: `admin@lis.go.ke`
- Password: `Admin@123`

## Docker deployment

For local development only (uses demo credentials and sample records):

```bash
docker compose up --build -d
```

The application is served on `http://localhost:3001`.

## Public static demo on GitHub Pages

Every push to `main` builds and deploys a frontend-only demo at
https://jeff7643-glitch.github.io/legal-integrity-system/.

The demo has no real authentication, API, database, or durable storage. Its
fictional sample records and in-browser edits reset when the page is refreshed;
selected files are never uploaded. Do not enter real complaints, evidence, or
personal information.

## Public deployment on Render

The repository includes a Render Blueprint that deploys the API and React app,
creates a private PostgreSQL database, generates the JWT and initial admin
password secrets, and provisions persistent evidence storage.

1. Open [Deploy to Render](https://render.com/deploy?repo=https://github.com/jeff7643-glitch/legal-integrity-system).
2. Sign in to Render, review the Blueprint, and confirm the service and database
   plans and any costs before creating resources.
3. After the first successful deploy, find the generated `ADMIN_PASSWORD` in
   the web service's Render environment settings. Sign in with
   `admin@lis.go.ke`.

The blueprint starts with an empty case list. Use fictitious data for public
demos. Do not enter real complaints, evidence, or personal information until
the system has undergone an appropriate security and privacy review.
