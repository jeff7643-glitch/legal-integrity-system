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

```bash
docker compose up --build -d
```

The application is served on `http://localhost:3001`.
