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

3. Set `POSTGRES_PASSWORD`, `DATABASE_URL`, a strong `JWT_SECRET`, `ADMIN_EMAIL`,
   and an `ADMIN_PASSWORD` of at least 12 characters in `.env`. Keep the
   password in the local environment; never put it in source control. The
   example database URL uses the same URL-safe password as `POSTGRES_PASSWORD`.

The server creates the initial administrator only when no administrator
already exists, hashes the configured password with bcrypt, and never resets an
existing account. To run the one-time setup explicitly after starting the
database, use:

```bash
npm run seed:admin
```

The command runs database migrations first, reports the administrator email
when it creates an account, and otherwise leaves existing administrators
unchanged. Server startup performs the same safe check automatically.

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

GitHub Pages cannot run the API or database. Sign-in and invitation registration
are therefore disabled on this page; no credentials or case data are accepted.
Use the full-stack application for authenticated casework. The client supports
`VITE_API_BASE_URL` when its API is hosted on a different origin; configure the
matching API `CORS_ORIGINS` value as well.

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
administrator from its generated password. Sign in to the hosted application
as that administrator and use **Invitations** to create single-use registration
links for ACC staff or complainants. Links expire after seven days; users must
register with the invited email and a password of at least 12 characters.
Complainant accounts can submit complaints and see only cases associated with
their own account. Administrator accounts cannot be created through invitations.

Do not store real complaints, evidence, or personal information until the system
has undergone an appropriate security and privacy review.

## AI-assisted workflows

The application includes optional AI writing assistance for complaint intake,
staff case summaries, staff correspondence drafts, and aggregate workload
insights. AI is disabled unless `AI_API_URL` and `AI_MODEL` are configured on
the server. Remote endpoints require `AI_API_KEY`; it is optional for local
loopback endpoints. The server loads local settings from the repository-root
`.env` file when starting through the development or production server scripts. The
endpoint must implement the OpenAI-compatible chat-completions API and use
HTTPS, except for loopback development endpoints.
`AI_API_URL` may be either the full `/v1/chat/completions` URL or an OpenAI
compatible `/v1` base URL; the server appends `/chat/completions` when needed.

No model or provider is preselected, and GitHub Pages does not run AI. When
enabled, only data required for the requested task is sent to the configured
server-side AI endpoint: intake title and description on explicit request,
selected non-identifying case fields for staff assistance, or aggregate counts
for workload insights. AI output is not saved automatically and must be checked
by staff; it must not be used to make legal findings, assess credibility, or
decide outcomes. Review the provider's privacy and data-retention terms before
configuring it for real complaints. To enter local settings without exposing
the API key in chat, run `bash scripts/configure-ai.sh` from the repository root;
it prompts for the endpoint and model ID and hides API-key input.
