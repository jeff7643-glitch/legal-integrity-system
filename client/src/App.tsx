import { useEffect, useMemo, useState } from "react";
import {
  BarChart3, BriefcaseBusiness, FileText, LayoutDashboard, LogOut, Search,
  Settings, ShieldCheck, Upload, UserRound, Users, Plus, ChevronRight,
  Bell, Clock3, AlertTriangle, CheckCircle2, ArrowRight, Sparkles
} from "lucide-react";
const uiOnly = import.meta.env.VITE_UI_ONLY === "true";
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") || "";
const publicAsset = (name: string) => `${import.meta.env.BASE_URL}images/${name}`;

type User = { id: number; name: string; email: string; role: string };
type CaseItem = {
  id: number; reference: string; title: string; description: string; category: string;
  priority: string; status: string; complainant_name: string; complainant_email: string;
  complainant_phone: string; assignee_name: string; evidence_count: number; updated_at: string;
};
type PortalCase = {
  id: number; reference: string; title: string; category: string; status: string;
  created_at: string; updated_at: string;
};

function LoginBackdrop() {
  return (
    <>
      <img className="login-backdrop-image login-backdrop-flag" src={publicAsset("kenyan-flag.jpg")} alt="" aria-hidden="true" />
      <img className="login-backdrop-image login-backdrop-seal" src={publicAsset("kenya-coat-of-arms-photo.jpg")} alt="" aria-hidden="true" />
    </>
  );
}

const api = {
  async request(path: string, options: RequestInit = {}) {
    const token = localStorage.getItem("lis_token");
    const response = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      headers: {
        ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers
      }
    });
    let data: any;
    try {
      data = await response.json();
    } catch {
      throw new Error(`Invalid server response (HTTP ${response.status})`);
    }
    if (!response.ok) {
      const message = data && typeof data.error === "string" ? data.error : `Request failed (HTTP ${response.status})`;
      throw new Error(message);
    }
    return data;
  }
};

function useAiAvailability() {
  const [enabled, setEnabled] = useState(false);
  const [checked, setChecked] = useState(false);
  const [unavailableReason, setUnavailableReason] = useState<"not_configured" | "invalid_configuration">("not_configured");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.request("/api/ai/status")
      .then((status: { enabled: boolean; reason?: "not_configured" | "invalid_configuration" }) => {
        if (active) {
          setEnabled(status.enabled);
          if (!status.enabled && status.reason) setUnavailableReason(status.reason);
        }
      })
      .catch((reason) => {
        if (active) {
          setEnabled(false);
          setError(reason instanceof Error ? reason.message : "AI availability could not be checked");
        }
      })
      .finally(() => {
        if (active) setChecked(true);
      });
    return () => { active = false; };
  }, []);
  return { enabled, checked, error, unavailableReason };
}

function aiUnavailableMessage(reason: "not_configured" | "invalid_configuration") {
  return reason === "invalid_configuration"
    ? "AI settings are incomplete or the endpoint is not allowed. Check AI_API_URL, AI_MODEL, and AI_API_KEY for remote providers."
    : "AI assistance is disabled. Configure an AI endpoint on the server to enable it.";
}

function StaticSignIn() {
  const invitation = new URLSearchParams(window.location.search).get("invite") ?? "";
  const [registering, setRegistering] = useState(Boolean(invitation));
  return (
    <main className="login-page">
      <LoginBackdrop />
      <section className="login-brand">
        <div className="brand-mark"><img src={publicAsset("kenya-coat-of-arms-photo.jpg")} alt="Coat of Arms of Kenya" /></div>
        <h1>Legal Integrity<br />System</h1>
        <p>Accountability and justice for Kenya</p>
        <div className="login-brand-note">ADVOCATES COMPLAINTS COMMISSION</div>
      </section>
      <section className="login-panel">
        {registering ? (
          <div className="login-card">
            <div className="eyebrow">INVITATION ONLY</div>
            <h2>Create account</h2>
            <p className="login-intro">Use the one-time invitation supplied by an ACC administrator.</p>
            <div className="connection-notice">
              <span className="connection-dot" />
              <div><strong>Account service not connected</strong><small>This GitHub Pages interface cannot create accounts until a backend is configured.</small></div>
            </div>
            <label>Invitation code<input defaultValue={invitation} placeholder="One-time invitation code" disabled /></label>
            <label>Invited email<input type="email" placeholder="name@organization.go.ke" disabled /></label>
            <label>Password<input type="password" placeholder="At least 12 characters" disabled /></label>
            <label>Confirm password<input type="password" placeholder="Re-enter your password" disabled /></label>
            <button className="primary full" disabled>Create account unavailable</button>
            <button type="button" className="login-switch" onClick={() => setRegistering(false)}>Back to sign in</button>
          </div>
        ) : (
          <div className="login-card">
            <div className="eyebrow">AUTHORIZED ACCOUNT ACCESS</div>
            <h2>Sign in</h2>
            <p className="login-intro">Access the case management workspace securely.</p>
            <div className="connection-notice">
              <span className="connection-dot" />
              <div><strong>Sign-in service not connected</strong><small>This GitHub Pages interface is static. No credentials or case data are accepted here.</small></div>
            </div>
            <label>Email address<input type="email" placeholder="name@organization.go.ke" disabled /></label>
            <label>Password<input type="password" placeholder="Enter your password" disabled /></label>
            <button className="primary full" disabled>Sign-in unavailable</button>
            <div className="login-footer">Staff and complainant accounts are invitation-only.</div>
            <button type="button" className="login-switch" onClick={() => setRegistering(true)}>Have an invitation? Create account</button>
          </div>
        )}
      </section>
    </main>
  );
}

function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const invitationFromUrl = new URLSearchParams(window.location.search).get("invite") ?? "";
  const [registering, setRegistering] = useState(Boolean(invitationFromUrl));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [invitation, setInvitation] = useState(invitationFromUrl);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await api.request("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      localStorage.setItem("lis_token", data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function register(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    setLoading(true);
    try {
      const data = await api.request("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ token: invitation.trim(), email, password })
      });
      localStorage.setItem("lis_token", data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account creation failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <LoginBackdrop />
      <section className="login-brand">
        <div className="brand-mark"><img src={publicAsset("kenya-coat-of-arms-photo.jpg")} alt="Coat of Arms of Kenya" /></div>
        <h1>Legal Integrity<br />System</h1>
        <p>Accountability and justice for Kenya</p>
      </section>
      <section className="login-panel">
        {registering ? (
          <form className="login-card" onSubmit={register}>
            <div className="eyebrow">INVITATION ONLY</div>
            <h2>Create account</h2>
            <p className="login-intro">Register with a one-time invitation from an ACC administrator.</p>
            {error && <div className="alert">{error}</div>}
            <label>Invitation code
              <input value={invitation} onChange={(e) => setInvitation(e.target.value)} autoComplete="one-time-code" required />
            </label>
            <label>Invited email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
            </label>
            <label>Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={12} autoComplete="new-password" required />
            </label>
            <label>Confirm password
              <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} minLength={12} autoComplete="new-password" required />
            </label>
            <button className="primary full" disabled={loading}>{loading ? "Creating account..." : "Create account"}</button>
            <button type="button" className="login-switch" onClick={() => { setError(""); setRegistering(false); }}>Back to sign in</button>
          </form>
        ) : (
          <form className="login-card" onSubmit={submit}>
            <div className="eyebrow">AUTHORIZED ACCOUNT ACCESS</div>
            <h2>Sign in</h2>
            {error && <div className="alert">{error}</div>}
            <label>Email address
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
            </label>
            <label>Password
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
            </label>
            <button className="primary full" disabled={loading}>{loading ? "Signing in..." : "Sign in"}</button>
            <button type="button" className="login-switch" onClick={() => { setError(""); setRegistering(true); }}>Have an invitation? Create account</button>
          </form>
        )}
      </section>
    </main>
  );
}

function Sidebar({ active, setActive, user, logout }: { active: string; setActive: (value: string) => void; user: User; logout: () => void }) {
  const items = [
    ["Dashboard", LayoutDashboard], ["AI Assistant", Sparkles], ["Cases", BriefcaseBusiness], ["Complainants", Users],
    ["Evidence", FileText], ["Reports", BarChart3],
    ...(user.role === "Administrator" ? [["Invitations", UserRound] as const] : [])
  ] as const;
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="mini-mark"><ShieldCheck size={20} /></div>
        <div className="brand-copy"><strong>Legal Integrity</strong><span>JUSTICE · ACCOUNTABILITY</span></div>
      </div>
      <nav>
        <div className="nav-label">WORKSPACE</div>
        {items.map(([label, Icon]) => (
          <button key={label} aria-label={label} title={label} className={active === label ? "nav-item active" : "nav-item"} onClick={() => setActive(label)}>
            <Icon size={19} /><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-footer">
        <button className="nav-item"><Settings size={19} /><span>Settings</span></button>
        <div className="user-row">
          <div className="avatar">{user.name.split(" ").map((n) => n[0]).join("")}</div>
          <div><strong>{user.name}</strong><span>{user.role}</span></div>
          <button className="icon-button" title="Sign out" onClick={logout}><LogOut size={17} /></button>
        </div>
      </div>
    </aside>
  );
}

function Dashboard({ setActive, setSelectedCase, onOpenIntake, onSearch }: {
  setActive: (value: string) => void;
  setSelectedCase: (id: number) => void;
  onOpenIntake: () => void;
  onSearch: (query: string) => void;
}) {
  const [data, setData] = useState<any>(null);
  const [caseLookup, setCaseLookup] = useState("");
  const [showProcess, setShowProcess] = useState(false);
  const ai = useAiAvailability();
  const [aiInsight, setAiInsight] = useState("");
  const [aiError, setAiError] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  useEffect(() => { api.request("/api/dashboard").then(setData).catch(console.error); }, []);
  async function generateTrendInsight() {
    setAiError("");
    setAiLoading(true);
    try {
      const result = await api.request("/api/ai/trends", { method: "POST" });
      setAiInsight(result.text);
    } catch (reason) {
      setAiError(reason instanceof Error ? reason.message : "Trend insight could not be generated");
    } finally {
      setAiLoading(false);
    }
  }
  if (!data) return <div className="loading">Loading dashboard...</div>;
  const stats = [
    ["Total cases", data.stats.total, BriefcaseBusiness, "navy"],
    ["Active cases", data.stats.active, Clock3, "blue"],
    ["Critical priority", data.stats.critical, AlertTriangle, "orange"],
    ["Added this month", data.stats.this_month, CheckCircle2, "green"]
  ] as const;
  return (
    <div className="page">
      <header className="topbar">
        <div className="page-heading"><div className="eyebrow">ACC · CASE OVERSIGHT</div><h1>Dashboard</h1><p>Stay on top of intake, priority and case progress.</p></div>
        <div className="top-actions"><button className="icon-button" aria-label="Notifications" title="No new notifications"><Bell size={19} /></button><button className="primary" onClick={onOpenIntake}><Plus size={17} /> New case</button></div>
      </header>
      <section className="welcome-hero">
        <div className="welcome-copy">
          <div className="hero-kicker"><span /> ACCOUNTABILITY &amp; JUSTICE</div>
          <h2>Every complaint deserves a fair hearing.</h2>
          <p>A considered, transparent path from intake to resolution—built around the people and cases we serve.</p>
          <form className="hero-search" onSubmit={(event) => { event.preventDefault(); onSearch(caseLookup.trim()); }}>
            <Search size={17} />
            <input aria-label="Search cases" placeholder="Search a case reference or title" value={caseLookup} onChange={(event) => setCaseLookup(event.target.value)} />
            <button type="submit">Search</button>
          </form>
        </div>
        <div className="hero-art" aria-hidden="true">
          <img className="hero-flag" src={publicAsset("kenyan-flag.jpg")} alt="" />
          <div className="hero-image-shade" />
          <div className="hero-seal"><img src={publicAsset("kenya-coat-of-arms.jpg")} alt="" /></div>
          <div className="hero-caption">JUSTICE · INTEGRITY · SERVICE</div>
        </div>
      </section>
      <section className="portal-services">
        <div className="services-heading"><div><div className="eyebrow">ONLINE SERVICES</div><h3>How can we help?</h3></div><span>Choose a service to get started</span></div>
        <div className="service-shortcuts">
          <button className="service-shortcut" onClick={onOpenIntake}><span className="shortcut-icon red"><Plus size={19} /></span><span><strong>Submit a complaint</strong><small>Start a new case record</small></span><ArrowRight size={16} /></button>
          <button className="service-shortcut" onClick={() => onSearch(caseLookup.trim())}><span className="shortcut-icon green"><Search size={18} /></span><span><strong>Track a case</strong><small>Find status and activity</small></span><ArrowRight size={16} /></button>
          <button className="service-shortcut" onClick={() => setShowProcess((open) => !open)} aria-expanded={showProcess}><span className="shortcut-icon gold"><ShieldCheck size={18} /></span><span><strong>How the process works</strong><small>Review the complaint journey</small></span><ArrowRight size={16} /></button>
        </div>
        {showProcess && <div className="process-guide"><div><b>01</b><span><strong>Submit</strong><small>Record the complaint and key details.</small></span></div><div><b>02</b><span><strong>Review</strong><small>Assess the matter and request any evidence.</small></span></div><div><b>03</b><span><strong>Resolve</strong><small>Track progress through a documented outcome.</small></span></div></div>}
      </section>
      <div className="stats-grid">
        {stats.map(([label, value, Icon, tone]) => (
          <div className="stat-card" key={label}><div className={`stat-icon ${tone}`}><Icon size={21} /></div><div><span>{label}</span><strong>{value}</strong></div></div>
        ))}
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-header"><div><span>CASE STATUS</span><h3>Cases by status</h3></div></div>
          <div className="status-bars">
            {data.statuses.map((row: any) => (
              <div className="status-row" key={row.status}><span>{row.status}</span><div className="track"><div style={{ width: `${Math.max(12, row.count * 18)}%` }} /></div><strong>{row.count}</strong></div>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="panel-header"><div><span>CATEGORIES</span><h3>Distribution</h3></div></div>
          <div className="category-list">
            {data.categories.slice(0, 5).map((row: any, i: number) => (
              <div className="category-row" key={row.category}><span className={`category-dot dot-${i}`} /><span>{row.category}</span><strong>{row.count}</strong></div>
            ))}
          </div>
        </section>
      </div>
      <section className="panel ai-panel">
        <div className="ai-panel-heading">
          <div><div className="eyebrow">AI ASSISTANT · AGGREGATE DATA ONLY</div><h3>Workload insights</h3></div>
          <div className="ai-dashboard-actions">
            <button className="secondary" onClick={() => setActive("AI Assistant")}>Open AI Assistant</button>
            <button className="secondary" onClick={generateTrendInsight} disabled={!ai.enabled || aiLoading}>
              {aiLoading ? "Generating..." : "Generate insight"}
            </button>
          </div>
        </div>
        {!ai.checked ? <p className="ai-help">Checking AI service availability...</p> :
          ai.error ? <p className="ai-help ai-error">{ai.error}</p> :
          !ai.enabled ? <p className="ai-help">{aiUnavailableMessage(ai.unavailableReason)}</p> :
          <p className="ai-help">Generates a cautious summary from aggregate counts only. No individual case text is sent.</p>}
        {aiError && <p className="ai-error">{aiError}</p>}
        {aiInsight && <div className="ai-output"><strong>AI draft · verify before relying on it</strong><p>{aiInsight}</p></div>}
      </section>
      <section className="commitment-card">
        <img src={publicAsset("justice-gavel.jpg")} alt="" />
        <div className="commitment-copy"><div className="eyebrow">JUSTICE IN ACTION</div><h3>Fair process. Clear records. Accountable outcomes.</h3><p>Designed to help complaints move forward with care, consistency and transparency.</p></div>
        <div className="commitment-stamp"><ShieldCheck size={22} /><span>INTEGRITY<br />IN SERVICE</span></div>
      </section>
      <section className="panel recent-panel">
        <div className="panel-header"><div><span>RECENT ACTIVITY</span><h3>Latest cases</h3></div><button className="text-button" onClick={() => setActive("Cases")}>View all <ChevronRight size={15} /></button></div>
        <div className="table-wrap">
          <table><thead><tr><th>REFERENCE</th><th>CASE TITLE</th><th>STATUS</th><th>PRIORITY</th><th>ASSIGNEE</th></tr></thead><tbody>
            {data.recent.map((c: CaseItem) => (
              <tr key={c.id} onClick={() => setSelectedCase(c.id)}><td className="reference">{c.reference}</td><td><strong>{c.title}</strong><span>{c.category}</span></td><td><span className={`status status-${c.status.toLowerCase().replaceAll(" ", "-")}`}>{c.status}</span></td><td><span className={`priority priority-${c.priority}`}>{c.priority}</span></td><td>{c.assignee_name || "Unassigned"}</td></tr>
            ))}
          </tbody></table>
        </div>
      </section>
    </div>
  );
}

function Cases({ setSelectedCase, initialQuery, openNewCase, onNewCaseOpened }: {
  setSelectedCase: (id: number) => void;
  initialQuery: string;
  openNewCase: boolean;
  onNewCaseOpened: () => void;
}) {
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ title: "", category: "Human Rights", priority: "medium", description: "", complainantName: "", complainantEmail: "", complainantPhone: "", assigneeId: "" });

  async function load() {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (status) params.set("status", status);
    setCases(await api.request(`/api/cases?${params}`));
  }
  useEffect(() => { load(); api.request("/api/users").then(setUsers).catch(console.error); }, []);
  useEffect(() => { const timer = setTimeout(load, 250); return () => clearTimeout(timer); }, [query, status]);
  useEffect(() => { setQuery(initialQuery); }, [initialQuery]);
  useEffect(() => {
    if (openNewCase) {
      setModal(true);
      onNewCaseOpened();
    }
  }, [openNewCase, onNewCaseOpened]);

  async function createCase(e: React.FormEvent) {
    e.preventDefault();
    await api.request("/api/cases", { method: "POST", body: JSON.stringify({ ...form, assigneeId: form.assigneeId ? Number(form.assigneeId) : null }) });
    setModal(false);
    setForm({ title: "", category: "Human Rights", priority: "medium", description: "", complainantName: "", complainantEmail: "", complainantPhone: "", assigneeId: "" });
    load();
  }

  return (
    <div className="page">
      <header className="topbar"><div className="page-heading"><div className="eyebrow">ACC · CASE MANAGEMENT</div><h1>Cases</h1><p>Register, review and move complaints through the process.</p></div><button className="primary" onClick={() => setModal(true)}><Plus size={17} /> Register case</button></header>
      <section className="panel cases-panel">
        <div className="filter-row">
          <div className="search-box"><Search size={18} /><input placeholder="Search by title, reference or complainant..." value={query} onChange={(e) => setQuery(e.target.value)} /></div>
          <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option><option>New</option><option>Under Review</option><option>Investigating</option><option>Awaiting Evidence</option><option>Resolved</option><option>Closed</option></select>
        </div>
        <div className="table-wrap">
          <table><thead><tr><th>REFERENCE</th><th>CASE TITLE</th><th>COMPLAINANT</th><th>STATUS</th><th>PRIORITY</th><th>EVIDENCE</th><th></th></tr></thead><tbody>
            {cases.map((c) => (
              <tr key={c.id} onClick={() => setSelectedCase(c.id)}><td className="reference">{c.reference}</td><td><strong>{c.title}</strong><span>{c.category}</span></td><td>{c.complainant_name || "—"}</td><td><span className={`status status-${c.status.toLowerCase().replaceAll(" ", "-")}`}>{c.status}</span></td><td><span className={`priority priority-${c.priority}`}>{c.priority}</span></td><td>{c.evidence_count || 0}</td><td><ChevronRight size={16} /></td></tr>
            ))}
          </tbody></table>
          {!cases.length && <div className="empty-state">No cases found</div>}
        </div>
      </section>
      {modal && <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setModal(false)}><form className="modal" onSubmit={createCase}>
        <div className="modal-header"><div><div className="eyebrow">NEW RECORD</div><h2>Register a case</h2></div><button type="button" className="icon-button" onClick={() => setModal(false)}>×</button></div>
        <div className="form-grid">
          <label className="span-2">Case title<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label>Category<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option>Human Rights</option><option>Corruption</option><option>Police Misconduct</option><option>Discrimination</option><option>Abuse of Office</option></select></label>
          <label>Priority<select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label>
          <label>Complainant name<input value={form.complainantName} onChange={(e) => setForm({ ...form, complainantName: e.target.value })} /></label>
          <label>Email<input type="email" value={form.complainantEmail} onChange={(e) => setForm({ ...form, complainantEmail: e.target.value })} /></label>
          <label>Phone<input value={form.complainantPhone} onChange={(e) => setForm({ ...form, complainantPhone: e.target.value })} /></label>
          <label>Assignee<select value={form.assigneeId} onChange={(e) => setForm({ ...form, assigneeId: e.target.value })}><option value="">Unassigned</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
          <label className="span-2">Description<textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        </div>
        <div className="modal-actions"><button type="button" className="secondary" onClick={() => setModal(false)}>Cancel</button><button className="primary" type="submit">Create case</button></div>
      </form></div>}
    </div>
  );
}

function Invitations() {
  const [form, setForm] = useState({ name: "", email: "", role: "officer" });
  const [created, setCreated] = useState<{ token: string; email: string; role: string; expiresAt: string } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function createInvitation(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setCreated(null);
    setLoading(true);
    try {
      const invitation = await api.request("/api/auth/invitations", {
        method: "POST",
        body: JSON.stringify(form)
      });
      setCreated(invitation);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Invitation could not be created");
    } finally {
      setLoading(false);
    }
  }

  const invitationUrl = created
    ? `${window.location.origin}${window.location.pathname}?invite=${encodeURIComponent(created.token)}`
    : "";

  return (
    <div className="page">
      <header className="topbar"><div className="page-heading"><div className="eyebrow">ADMINISTRATION</div><h1>Account invitations</h1><p>Create a one-time registration link for staff or complainants.</p></div></header>
      <div className={`invitation-grid ${created ? "" : "invitation-grid-empty"}`}>
        <form className="panel invitation-form" onSubmit={createInvitation}>
          <h2>Issue an invitation</h2>
          {error && <div className="alert">{error}</div>}
          <label>Full name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} minLength={2} maxLength={120} required /></label>
          <label>Email address<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label>
          <label>Account type
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="officer">ACC staff</option>
              <option value="complainant">Complainant</option>
            </select>
          </label>
          <p className="invitation-help">Links expire after seven days and can only be used once. Administrators cannot be created through invitations.</p>
          <button className="primary" disabled={loading}>{loading ? "Creating invitation..." : "Create invitation"}</button>
        </form>
        {created && (
          <section className="panel invitation-result">
            <div className="eyebrow">INVITATION CREATED</div>
            <h2>Share this registration link</h2>
            <p>For <strong>{created.email}</strong> · {created.role === "officer" ? "ACC staff" : "Complainant"}</p>
            <label>One-time registration link<input readOnly value={invitationUrl} onFocus={(e) => e.currentTarget.select()} /></label>
            <p className="invitation-help">Copy and send this link securely. The invitation token is shown only once and will expire {new Date(created.expiresAt).toLocaleString()}.</p>
          </section>
        )}
      </div>
    </div>
  );
}

function AIAssistant() {
  const ai = useAiAvailability();
  const [cases, setCases] = useState<CaseItem[]>([]);
  const [casesLoading, setCasesLoading] = useState(true);
  const [casesError, setCasesError] = useState("");
  const [task, setTask] = useState("summary");
  const [caseId, setCaseId] = useState("");
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.request("/api/cases")
      .then((items: CaseItem[]) => setCases(items))
      .catch((reason) => setCasesError(reason instanceof Error ? reason.message : "Cases could not be loaded"))
      .finally(() => setCasesLoading(false));
  }, []);

  async function runAssistant() {
    setError("");
    setResult("");
    setLoading(true);
    try {
      const response = task === "trends"
        ? await api.request("/api/ai/trends", { method: "POST" })
        : task === "summary"
          ? await api.request(`/api/ai/cases/${caseId}/summary`, { method: "POST" })
          : await api.request(`/api/ai/cases/${caseId}/draft`, {
            method: "POST",
            body: JSON.stringify({ kind: task })
          });
      setResult(response.text);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "AI assistance could not be generated");
    } finally {
      setLoading(false);
    }
  }

  const needsCase = task !== "trends";
  return (
    <div className="page">
      <header className="topbar">
        <div className="page-heading"><div className="eyebrow">STAFF WORKSPACE · HUMAN REVIEW REQUIRED</div><h1>AI Assistant</h1><p>Get optional help summarizing case records, drafting correspondence, or reviewing aggregate workload trends.</p></div>
      </header>
      <div className="ai-assistant-layout">
        <section className="panel ai-assistant-controls">
          <div className="ai-assistant-title"><Sparkles size={20} /><div><h2>Choose an assistance task</h2><p>Nothing runs until you request it.</p></div></div>
          {ai.error && <div className="alert">{ai.error}</div>}
          {!ai.checked ? <p className="ai-help">Checking AI service availability...</p> :
            !ai.enabled ? <p className="ai-help ai-error">{aiUnavailableMessage(ai.unavailableReason)}</p> :
            <p className="ai-help">AI settings are present; provider access is checked when you run a task. Review outputs carefully—they may be incorrect and do not make legal findings or case decisions.</p>}
          <label>Task
            <select value={task} onChange={(e) => { setTask(e.target.value); setError(""); setResult(""); }}>
              <option value="summary">Summarize a case</option>
              <option value="acknowledgement">Draft an acknowledgement</option>
              <option value="request-information">Draft a request for information</option>
              <option value="status-update">Draft a status update</option>
              <option value="trends">Summarize aggregate workload trends</option>
            </select>
          </label>
          {needsCase && (
            <label>Case
              <select value={caseId} onChange={(e) => setCaseId(e.target.value)}>
                <option value="">Select a case</option>
                {cases.map((item) => <option key={item.id} value={item.id}>{item.reference} · {item.title}</option>)}
              </select>
            </label>
          )}
          {casesError && needsCase && <p className="ai-error">{casesError}</p>}
          {casesLoading && needsCase && <p className="ai-help">Loading cases...</p>}
          {needsCase
            ? <p className="ai-help">For case tasks, selected case fields—including narrative text—are sent to the configured AI service when you click below. Output is not saved automatically.</p>
            : <p className="ai-help">Workload trends use aggregate counts only; individual case text is not sent.</p>}
          <button className="primary" onClick={runAssistant} disabled={!ai.enabled || loading || (needsCase && (!caseId || casesLoading || Boolean(casesError)))}>
            {loading ? "Preparing assistance..." : "Run AI Assistant"}
          </button>
        </section>
        <section className="panel ai-assistant-result" aria-live="polite">
          <div className="eyebrow">HUMAN-REVIEWABLE OUTPUT</div>
          <h2>{result ? "AI response" : "Your result will appear here"}</h2>
          {error && <div className="alert">{error}</div>}
          {result
            ? <div className="ai-output"><strong>AI-generated output · verify before relying on or sharing</strong><p>{result}</p></div>
            : <p className="ai-help">Choose a task to get a case summary, correspondence draft, or aggregate trend note.</p>}
        </section>
      </div>
    </div>
  );
}

function ComplainantPortal({ user, logout }: { user: User; logout: () => void }) {
  const [cases, setCases] = useState<PortalCase[]>([]);
  const [selectedCase, setSelectedCase] = useState<PortalCase | null>(null);
  const [form, setForm] = useState({ title: "", category: "Human Rights", description: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const ai = useAiAvailability();
  const [aiText, setAiText] = useState("");
  const [aiError, setAiError] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    api.request("/api/portal/cases")
      .then((items: PortalCase[]) => setCases(items))
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Your cases could not be loaded"))
      .finally(() => setLoading(false));
  }, []);

  async function openCase(id: number) {
    setError("");
    setNotice("");
    try {
      const item: PortalCase = await api.request(`/api/portal/cases/${id}`);
      setSelectedCase(item);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Case details could not be loaded");
    }
  }

  async function submitComplaint(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      const item: PortalCase = await api.request("/api/portal/cases", {
        method: "POST",
        body: JSON.stringify(form)
      });
      setCases((current) => [item, ...current]);
      setForm({ title: "", category: "Human Rights", description: "" });
      setSelectedCase(item);
      setNotice(`Your complaint has been submitted. Reference: ${item.reference}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Complaint could not be submitted");
    } finally {
      setSubmitting(false);
    }
  }

  async function getIntakeSuggestions() {
    setAiError("");
    setAiText("");
    setAiLoading(true);
    try {
      const result = await api.request("/api/ai/intake", {
        method: "POST",
        body: JSON.stringify({ title: form.title, description: form.description })
      });
      setAiText(result.text);
    } catch (reason) {
      setAiError(reason instanceof Error ? reason.message : "Intake suggestions could not be generated");
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="portal-shell">
      <header className="institution-masthead">
        <div className="masthead-identity">
          <div className="masthead-mark"><img src={publicAsset("kenya-coat-of-arms-photo.jpg")} alt="Photograph of the Coat of Arms of Kenya" /></div>
          <div><span>ADVOCATES COMPLAINTS COMMISSION</span><strong>Complainant Portal</strong></div>
        </div>
        <div className="portal-account"><span>{user.name}</span><button className="secondary" onClick={logout}><LogOut size={16} /> Sign out</button></div>
      </header>
      <main className="portal-main">
        <header className="topbar"><div className="page-heading"><div className="eyebrow">SECURE COMPLAINTS PORTAL</div><h1>Your cases</h1><p>Submit a complaint and follow the progress of cases linked to your account.</p></div></header>
        {error && <div className="alert">{error}</div>}
        {notice && <div className="portal-notice">{notice}</div>}
        {selectedCase ? (
          <section className="panel portal-case-detail">
            <button className="back-button" onClick={() => setSelectedCase(null)}>← Back to your cases</button>
            <div className="eyebrow">{selectedCase.reference}</div>
            <h2>{selectedCase.title}</h2>
            <p>{selectedCase.category}</p>
            <div className="portal-case-status"><span className={`status status-${selectedCase.status.toLowerCase().replaceAll(" ", "-")}`}>{selectedCase.status}</span></div>
            <p className="invitation-help">Submitted {new Date(selectedCase.created_at).toLocaleDateString()}. For case updates, check this portal or contact the Commission.</p>
          </section>
        ) : (
          <div className="portal-grid">
            <section className="panel portal-cases">
              <div className="portal-section-heading"><div><h2>Your complaints</h2><p>Only cases associated with your account are shown.</p></div><span>{cases.length}</span></div>
              {loading ? <div className="loading">Loading your cases...</div> : cases.length ? (
                <div className="portal-case-list">
                  {cases.map((item) => (
                    <button className="portal-case" key={item.id} onClick={() => openCase(item.id)}>
                      <span className="reference">{item.reference}</span><strong>{item.title}</strong>
                      <span className="portal-case-meta">{item.category} · Updated {new Date(item.updated_at).toLocaleDateString()}</span>
                      <span className={`status status-${item.status.toLowerCase().replaceAll(" ", "-")}`}>{item.status}</span>
                    </button>
                  ))}
                </div>
              ) : <div className="empty-state">No complaints are linked to your account yet.</div>}
            </section>
            <form className="panel portal-submit" onSubmit={submitComplaint}>
              <h2>Submit a complaint</h2>
              <p>Your account email will be securely associated with this complaint.</p>
              <label>Complaint title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} minLength={3} maxLength={200} required /></label>
              <label>Category
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  <option>Human Rights</option><option>Corruption</option><option>Police Misconduct</option><option>Discrimination</option><option>Abuse of Office</option>
                </select>
              </label>
              <label>Description<textarea rows={5} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={10000} /></label>
              <section className="ai-panel intake-ai-panel">
                <div className="ai-panel-heading"><div><div className="eyebrow">OPTIONAL WRITING SUPPORT</div><h3>AI Assistant · Complaint writing</h3></div></div>
                {!ai.checked ? <p className="ai-help">Checking AI service availability...</p> :
                  ai.error ? <p className="ai-help ai-error">{ai.error}</p> :
                  !ai.enabled ? <p className="ai-help">{aiUnavailableMessage(ai.unavailableReason)} Your complaint form still works normally.</p> :
                  <p className="ai-help">On request, the title and description are sent to the configured AI service. Avoid unnecessary sensitive details and review suggestions carefully; they may be inaccurate.</p>}
                <button type="button" className="secondary" onClick={getIntakeSuggestions} disabled={!ai.enabled || aiLoading || (!form.title.trim() && !form.description.trim())}>
                  {aiLoading ? "Preparing suggestions..." : "Get writing suggestions"}
                </button>
                {aiError && <p className="ai-error">{aiError}</p>}
                {aiText && <div className="ai-output"><strong>AI suggestions · review and edit before using</strong><p>{aiText}</p></div>}
              </section>
              <button className="primary" disabled={submitting}>{submitting ? "Submitting..." : "Submit complaint"}</button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}

function Placeholder({ title }: { title: string }) {
  return <div className="page"><header className="topbar"><div><div className="eyebrow">SYSTEM MODULE</div><h1>{title}</h1></div></header><section className="panel placeholder"><ShieldCheck size={38} /><h2>{title} module</h2><p>This module is ready to connect to the case-management API and is included in the initial workspace structure.</p></section></div>;
}

function AuthenticatedApp() {
  const [tokenUser, setTokenUser] = useState<User | null>(() => {
    const raw = localStorage.getItem("lis_user");
    return raw ? JSON.parse(raw) : null;
  });
  const [active, setActive] = useState("Dashboard");
  const [selectedCase, setSelectedCase] = useState<number | null>(null);
  const [caseQuery, setCaseQuery] = useState("");
  const [openNewCase, setOpenNewCase] = useState(false);

  function openIntake() {
    setActive("Cases");
    setOpenNewCase(true);
  }
  function searchCases(query: string) {
    setCaseQuery(query);
    setActive("Cases");
  }

  function login(user: User) {
    localStorage.setItem("lis_user", JSON.stringify(user));
    setTokenUser(user);
  }
  function logout() {
    localStorage.removeItem("lis_token");
    localStorage.removeItem("lis_user");
    setTokenUser(null);
  }
  if (!tokenUser) return <Login onLogin={login} />;
  if (tokenUser.role === "complainant") return <ComplainantPortal user={tokenUser} logout={logout} />;

  return (
    <div className="app-shell">
      <header className="institution-masthead">
        <div className="masthead-identity">
          <div className="masthead-mark"><img src={publicAsset("kenya-coat-of-arms-photo.jpg")} alt="Photograph of the Coat of Arms of Kenya" /></div>
          <div><span>ADVOCATES COMPLAINTS COMMISSION</span><strong>Legal Integrity System</strong></div>
        </div>
        <div className="masthead-meta"><span className="kenya-stripe" aria-hidden="true"><i /><i /><i /></span><span>REPUBLIC OF KENYA</span><span className="masthead-divider" /><span>SECURE PORTAL</span></div>
      </header>
      <Sidebar active={active} setActive={(value) => { setActive(value); setSelectedCase(null); }} user={tokenUser} logout={logout} />
      <main className="main-area">
        {selectedCase ? <CaseDetail id={selectedCase} onBack={() => setSelectedCase(null)} /> :
          active === "Dashboard" ? <Dashboard setActive={setActive} setSelectedCase={setSelectedCase} onOpenIntake={openIntake} onSearch={searchCases} /> :
          active === "AI Assistant" ? <AIAssistant /> :
          active === "Cases" ? <Cases setSelectedCase={setSelectedCase} initialQuery={caseQuery} openNewCase={openNewCase} onNewCaseOpened={() => setOpenNewCase(false)} /> :
          active === "Invitations" && tokenUser.role === "Administrator" ? <Invitations /> :
          <Placeholder title={active} />}
      </main>
    </div>
  );
}

export default function App() {
  return uiOnly ? <StaticSignIn /> : <AuthenticatedApp />;
}

function CaseDetail({ id, onBack }: { id: number; onBack: () => void }) {
  const [data, setData] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const ai = useAiAvailability();
  const [aiKind, setAiKind] = useState("acknowledgement");
  const [aiText, setAiText] = useState("");
  const [aiError, setAiError] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  async function load() { setData(await api.request(`/api/cases/${id}`)); }
  useEffect(() => { load(); api.request("/api/users").then(setUsers).catch(console.error); }, [id]);
  if (!data) return <div className="loading">Loading case...</div>;
  async function generateAi(path: string, body?: object) {
    setAiError("");
    setAiText("");
    setAiLoading(true);
    try {
      const result = await api.request(path, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      setAiText(result.text);
    } catch (reason) {
      setAiError(reason instanceof Error ? reason.message : "AI assistance could not be generated");
    } finally {
      setAiLoading(false);
    }
  }
  async function update(fields: Record<string, unknown>) {
    await api.request(`/api/cases/${id}`, { method: "PATCH", body: JSON.stringify(fields) });
    load();
  }
  async function upload(file: File) {
    const form = new FormData();
    form.append("file", file);
    await api.request(`/api/cases/${id}/evidence`, { method: "POST", body: form });
    load();
  }
  return (
    <div className="page">
      <header className="topbar"><div><button className="back-button" onClick={onBack}>← Back to cases</button><div className="eyebrow">{data.reference}</div><h1>{data.title}</h1></div></header>
      <div className="detail-grid">
        <section className="panel detail-main">
          <div className="detail-section"><span>DESCRIPTION</span><p>{data.description || "No description provided."}</p></div>
          <section className="ai-panel case-ai-panel">
            <div className="ai-panel-heading">
              <div><div className="eyebrow">AI-ASSISTED · STAFF REVIEW REQUIRED</div><h3>Casework assistant</h3></div>
              <button className="secondary" onClick={() => generateAi(`/api/ai/cases/${id}/summary`)} disabled={!ai.enabled || aiLoading}>Summarize case</button>
            </div>
            <div className="ai-draft-controls">
              <select aria-label="Correspondence draft type" value={aiKind} onChange={(e) => setAiKind(e.target.value)}>
                <option value="acknowledgement">Acknowledgement</option>
                <option value="request-information">Request information</option>
                <option value="status-update">Status update</option>
              </select>
              <button className="secondary" onClick={() => generateAi(`/api/ai/cases/${id}/draft`, { kind: aiKind })} disabled={!ai.enabled || aiLoading}>
                {aiLoading ? "Generating..." : "Draft correspondence"}
              </button>
            </div>
            {!ai.checked ? <p className="ai-help">Checking AI service availability...</p> :
              ai.error ? <p className="ai-help ai-error">{ai.error}</p> :
              !ai.enabled ? <p className="ai-help">{aiUnavailableMessage(ai.unavailableReason)}</p> :
              <p className="ai-help">Selected case fields, including narrative text, are sent to the configured AI service when requested. Output is not saved automatically; check it against the record.</p>}
            {aiError && <p className="ai-error">{aiError}</p>}
            {aiText && <div className="ai-output"><strong>AI draft · verify against the case record</strong><p>{aiText}</p></div>}
          </section>
          <div className="detail-section"><span>EVIDENCE</span>
            <label className="upload-zone"><Upload size={20} /><strong>Upload evidence</strong><small>PDF, images or documents up to 25 MB</small><input type="file" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>
            <div className="evidence-list">{data.evidence?.map((e: any) => <a key={e.id} href={`/api/evidence/${e.id}/download`}><FileText size={17} /><div><strong>{e.name}</strong><small>{Math.round(e.size_bytes / 1024)} KB</small></div></a>)}</div>
          </div>
          <div className="detail-section"><span>ACTIVITY</span><div className="timeline">{data.logs?.map((log: any) => <div key={log.id}><div className="timeline-dot" /><div><strong>{log.action}</strong><p>{log.details}</p><small>{new Date(log.created_at).toLocaleString()}</small></div></div>)}</div></div>
        </section>
        <aside className="panel detail-side">
          <label>Status<select value={data.status} onChange={(e) => update({ status: e.target.value })}><option>New</option><option>Under Review</option><option>Investigating</option><option>Awaiting Evidence</option><option>Resolved</option><option>Closed</option></select></label>
          <label>Priority<select value={data.priority} onChange={(e) => update({ priority: e.target.value })}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label>
          <label>Assigned officer<select value={data.assignee_id || ""} onChange={(e) => update({ assignee_id: e.target.value ? Number(e.target.value) : null })}><option value="">Unassigned</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
          <div className="side-divider" />
          <div className="complainant"><span>COMPLAINANT</span><div className="person-row"><div className="avatar small"><UserRound size={16} /></div><strong>{data.complainant_name || "Not recorded"}</strong></div><p>{data.complainant_email || "No email"}</p><p>{data.complainant_phone || "No phone"}</p></div>
        </aside>
      </div>
    </div>
  );
}
