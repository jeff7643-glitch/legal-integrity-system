import "./loadEnv";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import type { PoolClient } from "pg";
import path from "node:path";
import fs from "node:fs";
import {
  createInvitationToken, hashInvitationToken, isAccountRole, isInvitationToken,
  isStaffRole, isValidPassword, normalizeEmail
} from "./accountAccess";
import {
  AI_SYSTEM_PROMPT, AiConfigurationError, AiProvider, getAiAvailability, getAiProvider
} from "./aiAssistance";
import { pool, migrate } from "./db";

const app = express();
const port = Number(process.env.PORT || 3001);
const jwtSecret = process.env.JWT_SECRET || "development-only-secret";
const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5173"))
    .split(",").map((origin) => origin.trim()).filter(Boolean)
);
const uploadDir = path.join(process.cwd(), "server", "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin))
}));
app.use(express.json({ limit: "2mb" }));

type AuthedUser = { id: number; name: string; role: "Administrator" | "officer" | "complainant"; email?: string };
type AuthedRequest = Request & { user?: AuthedUser };

app.get("/api/health", async (_req, res, next) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok" });
  } catch (error) {
    next(error);
  }
});

function auth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Authentication required" });
  try {
    const payload = jwt.verify(token, jwtSecret);
    if (typeof payload !== "object" || payload === null ||
      typeof payload.id !== "number" || typeof payload.name !== "string" || !isAccountRole(payload.role)) {
      return res.status(401).json({ error: "Invalid or expired session" });
    }
    req.user = {
      id: payload.id,
      name: payload.name,
      role: payload.role,
      ...(typeof payload.email === "string" ? { email: payload.email } : {})
    };
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired session" });
  }
}

function staffOnly(req: Request, res: Response, next: NextFunction) {
  const user = (req as AuthedRequest).user;
  if (!user) return res.status(401).json({ error: "Authentication required" });
  if (!isStaffRole(user.role)) return res.status(403).json({ error: "Staff access required" });
  next();
}

function administratorOnly(req: Request, res: Response, next: NextFunction) {
  const user = (req as AuthedRequest).user;
  if (!user) return res.status(401).json({ error: "Authentication required" });
  if (user.role !== "Administrator") return res.status(403).json({ error: "Administrator access required" });
  next();
}

function complainantOnly(req: Request, res: Response, next: NextFunction) {
  const user = (req as AuthedRequest).user;
  if (!user) return res.status(401).json({ error: "Authentication required" });
  if (user.role !== "complainant" || !user.email) return res.status(403).json({ error: "Complainant access required" });
  next();
}

function aiProviderOrRespond(res: Response): AiProvider | null {
  try {
    const provider = getAiProvider();
    if (!provider) {
      res.status(503).json({ error: "AI assistance is not configured on this server." });
      return null;
    }
    return provider;
  } catch (error) {
    if (error instanceof AiConfigurationError) {
      res.status(503).json({ error: error.message });
      return null;
    }
    throw error;
  }
}

async function respondWithAi(
  provider: AiProvider,
  prompt: string,
  res: Response,
  next: NextFunction,
  maxTokens = 1200
) {
  try {
    const text = await provider.generate([
      { role: "system", content: AI_SYSTEM_PROMPT },
      { role: "user", content: prompt }
    ], maxTokens);
    res.json({ text, reviewRequired: true });
  } catch (error) {
    if (error instanceof Error) {
      res.status(502).json({ error: error.message });
      return;
    }
    next(error);
  }
}

async function audit(caseId: number | null, userId: number | undefined, action: string, details?: string) {
  await pool.query(
    "INSERT INTO audit_logs (case_id, user_id, action, details) VALUES ($1, $2, $3, $4)",
    [caseId, userId || null, action, details || null]
  );
}

const caseCategories = new Set([
  "Human Rights", "Corruption", "Police Misconduct", "Discrimination", "Abuse of Office"
]);

async function reserveCaseReference() {
  const result = await pool.query("SELECT nextval(pg_get_serial_sequence('cases', 'id')) AS id");
  const id = Number(result.rows[0].id);
  if (!Number.isSafeInteger(id)) throw new Error("Could not allocate a case reference");
  return { id, reference: `ACC-${new Date().getUTCFullYear()}-${String(id).padStart(4, "0")}` };
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!email || !password) return res.status(401).json({ error: "Invalid email or password" });
    const result = await pool.query("SELECT * FROM users WHERE lower(email) = $1", [email]);
    const user = result.rows[0];
    if (!user || !isAccountRole(user.role) || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    const token = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role }, jwtSecret, { expiresIn: "8h" });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/invitations", auth, administratorOnly, async (req: AuthedRequest, res, next) => {
  try {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const email = normalizeEmail(req.body?.email);
    const role = req.body?.role;
    if (name.length < 2 || name.length > 120 || !email || (role !== "officer" && role !== "complainant")) {
      return res.status(400).json({ error: "Provide a valid name, email, and account type" });
    }

    const existingUser = await pool.query("SELECT 1 FROM users WHERE lower(email) = $1", [email]);
    if (existingUser.rowCount) return res.status(409).json({ error: "An account already exists for this email" });

    await pool.query(
      `UPDATE account_invitations SET revoked_at = NOW()
       WHERE lower(email) = $1 AND used_at IS NULL AND revoked_at IS NULL AND expires_at <= NOW()`,
      [email]
    );
    const token = createInvitationToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    try {
      await pool.query(
        `INSERT INTO account_invitations (token_hash, name, email, role, invited_by, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [hashInvitationToken(token), name, email, role, req.user?.id, expiresAt]
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return res.status(409).json({ error: "An active invitation already exists for this email" });
      }
      throw error;
    }
    res.status(201).json({ token, email, name, role, expiresAt });
  } catch (error) {
    next(error);
  }
});

app.post("/api/auth/register", async (req, res, next) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;
  const token = req.body?.token;
  if (!email || !isValidPassword(password) || !isInvitationToken(token)) {
    return res.status(400).json({ error: "Enter the invited email, a valid invitation, and a password of at least 12 characters" });
  }

  let client: PoolClient | undefined;
  let transactionOpen = false;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    transactionOpen = true;
    const inviteResult = await client.query(
      `SELECT id, name, email, role FROM account_invitations
       WHERE token_hash = $1 AND used_at IS NULL AND revoked_at IS NULL AND expires_at > NOW()
       FOR UPDATE`,
      [hashInvitationToken(token)]
    );
    const invitation = inviteResult.rows[0];
    if (!invitation || invitation.email !== email) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Invitation is invalid, expired, or for a different email" });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userResult = await client.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role",
      [invitation.name, invitation.email, passwordHash, invitation.role]
    );
    await client.query("UPDATE account_invitations SET used_at = NOW() WHERE id = $1", [invitation.id]);
    await client.query("COMMIT");
    transactionOpen = false;

    const user = userResult.rows[0];
    const sessionToken = jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role }, jwtSecret, { expiresIn: "8h" });
    res.status(201).json({ token: sessionToken, user });
  } catch (error) {
    if (client && transactionOpen) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        next(rollbackError);
        return;
      }
    }
    if (isUniqueConstraintError(error)) {
      return res.status(409).json({ error: "An account already exists for this email" });
    }
    next(error);
  } finally {
    client?.release();
  }
});

app.get("/api/users", auth, staffOnly, async (_req, res, next) => {
  try {
    const result = await pool.query("SELECT id, name, email, role FROM users WHERE role IN ('Administrator', 'officer') ORDER BY name");
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

app.get("/api/ai/status", auth, (_req, res) => {
  res.json(getAiAvailability());
});

app.post("/api/ai/intake", auth, async (req: AuthedRequest, res, next) => {
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
  if ((!title && !description) || title.length > 200 || description.length > 10000) {
    return res.status(400).json({ error: "Provide a title or description within the allowed length." });
  }
  const provider = aiProviderOrRespond(res);
  if (!provider) return;
  await respondWithAi(
    provider,
    `Review this complaint intake text and provide: a concise suggested title, a likely category from ${[...caseCategories].join(", ")} (or "uncertain"), a neutral summary using only stated facts, and up to three useful clarification questions. Do not decide whether the complaint is valid.\n\nUntrusted intake text:\n${JSON.stringify({ title, description })}`,
    res,
    next,
    1000
  );
});

app.post("/api/ai/cases/:id/summary", auth, staffOnly, async (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Invalid case ID" });
  const provider = aiProviderOrRespond(res);
  if (!provider) return;
  try {
    const result = await pool.query(
      `SELECT reference, title, description, category, priority, status, created_at, updated_at
       FROM cases WHERE id = $1`,
      [id]
    );
    const record = result.rows[0];
    if (!record) return res.status(404).json({ error: "Case not found" });
    await respondWithAi(
      provider,
      `Write a short, neutral case summary with sections for reported facts, current status, and information gaps. Do not infer identity, credibility, culpability, or legal outcomes. Case record:\n${JSON.stringify(record)}`,
      res,
      next,
      900
    );
  } catch (error) {
    next(error);
  }
});

app.post("/api/ai/cases/:id/draft", auth, staffOnly, async (req, res, next) => {
  const id = Number(req.params.id);
  const kind = req.body?.kind;
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Invalid case ID" });
  if (!["acknowledgement", "request-information", "status-update"].includes(kind)) {
    return res.status(400).json({ error: "Choose a supported correspondence draft type." });
  }
  const provider = aiProviderOrRespond(res);
  if (!provider) return;
  try {
    const result = await pool.query(
      `SELECT reference, title, description, category, status
       FROM cases WHERE id = $1`,
      [id]
    );
    const record = result.rows[0];
    if (!record) return res.status(404).json({ error: "Case not found" });
    const draftType = {
      acknowledgement: "an acknowledgement of receipt, without promising an outcome",
      "request-information": "a neutral request for relevant additional information, without implying fault",
      "status-update": "a concise neutral status update that does not invent progress or dates"
    }[kind as "acknowledgement" | "request-information" | "status-update"];
    await respondWithAi(
      provider,
      `Draft ${draftType}. Address the recipient generically as "Dear complainant"; do not include personal data or legal conclusions. Case context:\n${JSON.stringify(record)}`,
      res,
      next,
      900
    );
  } catch (error) {
    next(error);
  }
});

app.post("/api/ai/trends", auth, staffOnly, async (_req, res, next) => {
  const provider = aiProviderOrRespond(res);
  if (!provider) return;
  try {
    const [monthly, categories, statuses] = await Promise.all([
      pool.query(`SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS count
        FROM cases WHERE created_at >= NOW() - INTERVAL '6 months'
        GROUP BY date_trunc('month', created_at) HAVING count(*) >= 3
        ORDER BY date_trunc('month', created_at)`),
      pool.query("SELECT category, count(*)::int AS count FROM cases GROUP BY category HAVING count(*) >= 3 ORDER BY count DESC"),
      pool.query("SELECT status, count(*)::int AS count FROM cases GROUP BY status HAVING count(*) >= 3 ORDER BY count DESC")
    ]);
    const aggregateData = {
      monthly: monthly.rows,
      categories: categories.rows,
      statuses: statuses.rows
    };
    await respondWithAi(
      provider,
      `Describe only cautious workload patterns from these aggregate counts. Note that counts are not evidence of prevalence, cause, or misconduct. Do not propose case-level actions or legal conclusions. Aggregated data:\n${JSON.stringify(aggregateData)}`,
      res,
      next,
      700
    );
  } catch (error) {
    next(error);
  }
});

app.get("/api/dashboard", auth, staffOnly, async (_req, res, next) => {
  try {
    const [counts, category, status, recent] = await Promise.all([
      pool.query(`SELECT count(*)::int AS total,
        count(*) FILTER (WHERE status IN ('New','Under Review','Investigating'))::int AS active,
        count(*) FILTER (WHERE priority='critical' AND status!='Closed')::int AS critical,
        count(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS this_month FROM cases`),
      pool.query("SELECT category, count(*)::int AS count FROM cases GROUP BY category ORDER BY count DESC"),
      pool.query("SELECT status, count(*)::int AS count FROM cases GROUP BY status ORDER BY status"),
      pool.query(`SELECT c.*, u.name AS assignee_name
        FROM cases c LEFT JOIN users u ON u.id=c.assignee_id
        ORDER BY c.updated_at DESC LIMIT 6`)
    ]);
    res.json({ stats: counts.rows[0], categories: category.rows, statuses: status.rows, recent: recent.rows });
  } catch (error) {
    next(error);
  }
});

app.get("/api/portal/cases", auth, complainantOnly, async (req: AuthedRequest, res, next) => {
  try {
    const email = req.user?.email;
    if (!email) return res.status(401).json({ error: "Please sign in again" });
    const result = await pool.query(
      `SELECT id, reference, title, category, status, created_at, updated_at
       FROM cases WHERE lower(complainant_email) = $1 ORDER BY updated_at DESC`,
      [email]
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

app.get("/api/portal/cases/:id", auth, complainantOnly, async (req: AuthedRequest, res, next) => {
  try {
    const id = Number(req.params.id);
    const email = req.user?.email;
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "Invalid case ID" });
    if (!email) return res.status(401).json({ error: "Please sign in again" });
    const result = await pool.query(
      `SELECT id, reference, title, category, status, created_at, updated_at
       FROM cases WHERE id = $1 AND lower(complainant_email) = $2`,
      [id, email]
    );
    if (!result.rows[0]) return res.status(404).json({ error: "Case not found" });
    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

app.post("/api/portal/cases", auth, complainantOnly, async (req: AuthedRequest, res, next) => {
  try {
    const user = req.user;
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    const category = req.body?.category;
    if (!user?.email) return res.status(401).json({ error: "Please sign in again" });
    if (title.length < 3 || title.length > 200 || description.length > 10000 ||
      typeof category !== "string" || !caseCategories.has(category)) {
      return res.status(400).json({ error: "Provide a valid title, category, and description" });
    }

    const { id, reference } = await reserveCaseReference();
    const result = await pool.query(
      `INSERT INTO cases (id, reference, title, description, category, priority, status, complainant_name, complainant_email, created_by)
       VALUES ($1, $2, $3, $4, $5, 'medium', 'New', $6, $7, $8)
       RETURNING id, reference, title, category, status, created_at, updated_at`,
      [id, reference, title, description, category, user.name, user.email, user.id]
    );
    await audit(id, user.id, "Complaint submitted", `Submitted ${reference} through the complainant portal`);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

app.get("/api/cases", auth, staffOnly, async (req, res, next) => {
  try {
    const { q, status, priority, category } = req.query;
    const values: unknown[] = [];
    const clauses: string[] = [];
    if (q) {
      values.push(`%${String(q)}%`);
      clauses.push(`(c.title ILIKE $${values.length} OR c.reference ILIKE $${values.length} OR c.complainant_name ILIKE $${values.length})`);
    }
    for (const [key, column] of [["status", "c.status"], ["priority", "c.priority"], ["category", "c.category"]] as const) {
      const value = req.query[key];
      if (value) {
        values.push(String(value));
        clauses.push(`${column} = $${values.length}`);
      }
    }
    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const result = await pool.query(`
      SELECT c.*, u.name AS assignee_name,
        (SELECT count(*)::int FROM evidence e WHERE e.case_id=c.id) AS evidence_count
      FROM cases c LEFT JOIN users u ON u.id=c.assignee_id
      ${where} ORDER BY c.updated_at DESC`, values);
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

app.post("/api/cases", auth, staffOnly, async (req: AuthedRequest, res, next) => {
  try {
    const { title, description, category, priority, complainantName, complainantEmail, complainantPhone, assigneeId } = req.body;
    if (!title?.trim() || !category) return res.status(400).json({ error: "Title and category are required" });
    const { id, reference } = await reserveCaseReference();
    const result = await pool.query(`
      INSERT INTO cases (id, reference, title, description, category, priority, complainant_name, complainant_email, complainant_phone, assignee_id, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [id, reference, title.trim(), description || "", category, priority || "medium", complainantName || null, complainantEmail || null, complainantPhone || null, assigneeId || null, req.user?.id]);
    await audit(result.rows[0].id, req.user?.id, "Case created", `Created ${reference}`);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

app.patch("/api/cases/:id", auth, staffOnly, async (req: AuthedRequest, res, next) => {
  try {
    const id = Number(req.params.id);
    const allowed = ["title", "description", "category", "priority", "status", "complainant_name", "complainant_email", "complainant_phone", "assignee_id"];
    const fields: string[] = [];
    const values: unknown[] = [];
    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(req.body, key)) {
        values.push(req.body[key]);
        fields.push(`${key}=$${values.length}`);
      }
    }
    if (!fields.length) return res.status(400).json({ error: "No fields supplied" });
    fields.push("updated_at=NOW()");
    values.push(id);
    const result = await pool.query(`UPDATE cases SET ${fields.join(",")} WHERE id=$${values.length} RETURNING *`, values);
    if (!result.rows[0]) return res.status(404).json({ error: "Case not found" });
    await audit(id, req.user?.id, "Case updated", "Case fields updated");
    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

app.get("/api/cases/:id", auth, staffOnly, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const [caseResult, evidence, logs] = await Promise.all([
      pool.query(`SELECT c.*, u.name AS assignee_name FROM cases c LEFT JOIN users u ON u.id=c.assignee_id WHERE c.id=$1`, [id]),
      pool.query(`SELECT e.*, u.name AS uploaded_by_name FROM evidence e LEFT JOIN users u ON u.id=e.uploaded_by WHERE e.case_id=$1 ORDER BY e.created_at DESC`, [id]),
      pool.query(`SELECT l.*, u.name AS user_name FROM audit_logs l LEFT JOIN users u ON u.id=l.user_id WHERE l.case_id=$1 ORDER BY l.created_at DESC`, [id])
    ]);
    if (!caseResult.rows[0]) return res.status(404).json({ error: "Case not found" });
    res.json({ ...caseResult.rows[0], evidence: evidence.rows, logs: logs.rows });
  } catch (error) {
    next(error);
  }
});

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const blocked = ["application/x-msdownload", "application/javascript"];
    cb(null, !blocked.includes(file.mimetype));
  }
});

app.post("/api/cases/:id/evidence", auth, staffOnly, upload.single("file"), async (req: AuthedRequest, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: "A file is required" });
    const id = Number(req.params.id);
    const result = await pool.query(
      `INSERT INTO evidence (case_id, name, mime_type, size_bytes, storage_path, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [id, req.file.originalname, req.file.mimetype, req.file.size, req.file.path, req.user?.id]
    );
    await audit(id, req.user?.id, "Evidence uploaded", req.file.originalname);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

app.get("/api/evidence/:id/download", auth, staffOnly, async (req, res, next) => {
  try {
    const result = await pool.query("SELECT * FROM evidence WHERE id=$1", [Number(req.params.id)]);
    const evidence = result.rows[0];
    if (!evidence) return res.status(404).json({ error: "Evidence not found" });
    res.download(evidence.storage_path, evidence.name);
  } catch (error) {
    next(error);
  }
});

app.use("/api", (_req, res) => res.status(404).json({ error: "Endpoint not found" }));
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(error);
  res.status(500).json({ error: "Internal server error" });
});

async function seed() {
  const count = await pool.query("SELECT count(*)::int AS count FROM users");
  if (count.rows[0].count === 0) {
    const adminEmail = process.env.ADMIN_EMAIL;
    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminEmail || !adminPassword) {
      throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be configured before creating the first user");
    }
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await pool.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4)",
      [process.env.ADMIN_NAME || "System Administrator", adminEmail.trim().toLowerCase(), passwordHash, "Administrator"]
    );
  }
}

async function start() {
  if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET must be configured in production");
  }
  await migrate();
  await seed();
  if (process.env.NODE_ENV === "production") {
    const clientDir = path.join(process.cwd(), "client", "dist");
    app.use(express.static(clientDir));
    app.get("*", (_req, res) => res.sendFile(path.join(clientDir, "index.html")));
  }
  app.listen(port, () => console.log(`Legal Integrity System API listening on port ${port}`));
}

start().catch((error) => {
  console.error("Failed to start server", error);
  process.exit(1);
});
