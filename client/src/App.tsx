import { useEffect, useMemo, useState } from "react";
import {
  BarChart3, BriefcaseBusiness, FileText, LayoutDashboard, LogOut, Search,
  Settings, ShieldCheck, Upload, UserRound, Users, Plus, ChevronRight,
  Bell, Clock3, AlertTriangle, CheckCircle2, ArrowRight
} from "lucide-react";
const uiOnly = import.meta.env.VITE_UI_ONLY === "true";
const publicAsset = (name: string) => `${import.meta.env.BASE_URL}images/${name}`;

type User = { id: number; name: string; email: string; role: string };
type CaseItem = {
  id: number; reference: string; title: string; description: string; category: string;
  priority: string; status: string; complainant_name: string; complainant_email: string;
  complainant_phone: string; assignee_name: string; evidence_count: number; updated_at: string;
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
    const response = await fetch(path, {
      ...options,
      headers: {
        ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers
      }
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed");
    return data;
  }
};

function StaticSignIn() {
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
        <div className="login-card">
          <div className="eyebrow">AUTHORIZED PERSONNEL</div>
          <h2>Staff sign in</h2>
          <p className="login-intro">Access the case management workspace securely.</p>
          <div className="connection-notice">
            <span className="connection-dot" />
            <div><strong>Sign-in service not connected</strong><small>This GitHub-hosted page is the interface only. No credentials or case data are accepted here.</small></div>
          </div>
          <label>Email address<input type="email" placeholder="name@organization.go.ke" disabled /></label>
          <label>Password<input type="password" placeholder="Enter your password" disabled /></label>
          <button className="primary full" disabled>Sign-in unavailable</button>
          <div className="login-footer">Operational casework requires the privately hosted application and configured backend.</div>
        </div>
      </section>
    </main>
  );
}

function Login({ onLogin }: { onLogin: (user: User) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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

  return (
    <main className="login-page">
      <LoginBackdrop />
      <section className="login-brand">
        <div className="brand-mark"><img src={publicAsset("kenya-coat-of-arms-photo.jpg")} alt="Coat of Arms of Kenya" /></div>
        <h1>Legal Integrity<br />System</h1>
        <p>Accountability and justice for Kenya</p>
      </section>
      <section className="login-panel">
        <form className="login-card" onSubmit={submit}>
          <div className="eyebrow">AUTHORIZED ACCESS</div>
          <h2>Sign in to your account</h2>
          {error && <div className="alert">{error}</div>}
          <label>Email address
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <button className="primary full" disabled={loading}>{loading ? "Signing in..." : "Sign in"}</button>
        </form>
      </section>
    </main>
  );
}

function Sidebar({ active, setActive, user, logout }: { active: string; setActive: (value: string) => void; user: User; logout: () => void }) {
  const items = [
    ["Dashboard", LayoutDashboard], ["Cases", BriefcaseBusiness], ["Complainants", Users],
    ["Evidence", FileText], ["Reports", BarChart3]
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
          <button key={label} className={active === label ? "nav-item active" : "nav-item"} onClick={() => setActive(label)}>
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
  useEffect(() => { api.request("/api/dashboard").then(setData).catch(console.error); }, []);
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
          active === "Cases" ? <Cases setSelectedCase={setSelectedCase} initialQuery={caseQuery} openNewCase={openNewCase} onNewCaseOpened={() => setOpenNewCase(false)} /> :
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
  async function load() { setData(await api.request(`/api/cases/${id}`)); }
  useEffect(() => { load(); api.request("/api/users").then(setUsers).catch(console.error); }, [id]);
  if (!data) return <div className="loading">Loading case...</div>;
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
