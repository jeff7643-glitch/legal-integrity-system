import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { pool, migrate } from "./db";

const app = express();
const port = Number(process.env.PORT || 3001);
const jwtSecret = process.env.JWT_SECRET || "development-only-secret";
const uploadDir = path.join(process.cwd(), "server", "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors());
app.use(express.json({ limit: "2mb" }));

type AuthedRequest = Request & { user?: { id: number; name: string; role: string } };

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
    req.user = jwt.verify(token, jwtSecret) as AuthedRequest["user"];
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired session" });
  }
}

async function audit(caseId: number | null, userId: number | undefined, action: string, details?: string) {
  await pool.query(
    "INSERT INTO audit_logs (case_id, user_id, action, details) VALUES ($1, $2, $3, $4)",
    [caseId, userId || null, action, details || null]
  );
}

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = await pool.query("SELECT * FROM users WHERE email = $1", [email?.trim().toLowerCase()]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password || "", user.password_hash))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    const token = jwt.sign({ id: user.id, name: user.name, role: user.role }, jwtSecret, { expiresIn: "8h" });
    res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (error) {
    next(error);
  }
});

app.get("/api/users", auth, async (_req, res, next) => {
  try {
    const result = await pool.query("SELECT id, name, email, role FROM users ORDER BY name");
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

app.get("/api/dashboard", auth, async (_req, res, next) => {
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

app.get("/api/cases", auth, async (req, res, next) => {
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

app.post("/api/cases", auth, async (req: AuthedRequest, res, next) => {
  try {
    const { title, description, category, priority, complainantName, complainantEmail, complainantPhone, assigneeId } = req.body;
    if (!title?.trim() || !category) return res.status(400).json({ error: "Title and category are required" });
    const year = new Date().getUTCFullYear();
    const count = await pool.query("SELECT count(*)::int AS count FROM cases");
    const reference = `ACC-${year}-${String(count.rows[0].count + 1).padStart(4, "0")}`;
    const result = await pool.query(`
      INSERT INTO cases (reference, title, description, category, priority, complainant_name, complainant_email, complainant_phone, assignee_id, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [reference, title.trim(), description || "", category, priority || "medium", complainantName || null, complainantEmail || null, complainantPhone || null, assigneeId || null, req.user?.id]);
    await audit(result.rows[0].id, req.user?.id, "Case created", `Created ${reference}`);
    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

app.patch("/api/cases/:id", auth, async (req: AuthedRequest, res, next) => {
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

app.get("/api/cases/:id", auth, async (req, res, next) => {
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

app.post("/api/cases/:id/evidence", auth, upload.single("file"), async (req: AuthedRequest, res, next) => {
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

app.get("/api/evidence/:id/download", auth, async (req, res, next) => {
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
    const adminEmail = process.env.ADMIN_EMAIL || (process.env.NODE_ENV === "production" ? "" : "admin@lis.go.ke");
    const adminPassword = process.env.ADMIN_PASSWORD || (process.env.NODE_ENV === "production" ? "" : "Admin@123");
    if (!adminEmail || !adminPassword) {
      throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be configured before creating the first user");
    }
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await pool.query(
      "INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4)",
      [process.env.ADMIN_NAME || "Alex Mwangi", adminEmail.trim().toLowerCase(), passwordHash, "Administrator"]
    );
  }
  if (process.env.NODE_ENV === "production" && process.env.SEED_DEMO_DATA !== "true") return;
  const caseCount = await pool.query("SELECT count(*)::int AS count FROM cases");
  if (caseCount.rows[0].count === 0) {
    const user = await pool.query("SELECT id FROM users LIMIT 1");
    const assigneeId = user.rows[0].id;
    const seeds = [
      ["ACC-2026-0001", "Unlawful detention complaint", "Complainant alleges detention beyond the statutory period.", "Human Rights", "critical", "Investigating", "Mary Wanjiku"],
      ["ACC-2026-0002", "Procurement irregularity", "Alleged irregular procurement process in a public office.", "Corruption", "high", "Under Review", "James Otieno"],
      ["ACC-2026-0003", "Police misconduct report", "Complaint concerning conduct during a public gathering.", "Police Misconduct", "medium", "New", "Grace Achieng"],
      ["ACC-2026-0004", "Public service discrimination", "Denial of services allegedly based on ethnicity.", "Discrimination", "high", "Awaiting Evidence", "Peter Kamau"],
      ["ACC-2026-0005", "Abuse of office", "Conflict of interest in tender award process.", "Abuse of Office", "medium", "Resolved", "Esther Njeri"]
    ];
    for (const [reference, title, description, category, priority, status, complainant] of seeds) {
      await pool.query(
        `INSERT INTO cases (reference,title,description,category,priority,status,complainant_name,assignee_id,created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8)`,
        [reference, title, description, category, priority, status, complainant, assigneeId]
      );
    }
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
