const demoUser = { id: 1, name: "Demo Case Officer", email: "demo@example.invalid", role: "Case Officer" };
const timestamp = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();

let cases: any[] = [
  {
    id: 1, reference: "DEMO-2026-001", title: "Sample: unlawful detention complaint",
    description: "Fictional example showing how an intake summary might be recorded.",
    category: "Human Rights", priority: "critical", status: "Investigating",
    complainant_name: "Sample Complainant A", complainant_email: "complainant-a@example.invalid",
    complainant_phone: "000-000-0001", assignee_id: 1, assignee_name: demoUser.name,
    evidence_count: 1, created_at: timestamp(18), updated_at: timestamp(1)
  },
  {
    id: 2, reference: "DEMO-2026-002", title: "Sample: procurement concern",
    description: "Fictional example of a report submitted for preliminary review.",
    category: "Corruption", priority: "high", status: "Under Review",
    complainant_name: "Sample Complainant B", complainant_email: "complainant-b@example.invalid",
    complainant_phone: "000-000-0002", assignee_id: 1, assignee_name: demoUser.name,
    evidence_count: 0, created_at: timestamp(12), updated_at: timestamp(2)
  },
  {
    id: 3, reference: "DEMO-2026-003", title: "Sample: conduct during public gathering",
    description: "Fictional scenario provided for demonstration purposes only.",
    category: "Police Misconduct", priority: "medium", status: "New",
    complainant_name: "Sample Complainant C", complainant_email: "complainant-c@example.invalid",
    complainant_phone: "000-000-0003", assignee_id: null, assignee_name: null,
    evidence_count: 0, created_at: timestamp(4), updated_at: timestamp(4)
  },
  {
    id: 4, reference: "DEMO-2026-004", title: "Sample: access to public services",
    description: "Fictional example with an evidence request pending.",
    category: "Discrimination", priority: "high", status: "Awaiting Evidence",
    complainant_name: "Sample Complainant D", complainant_email: "complainant-d@example.invalid",
    complainant_phone: "000-000-0004", assignee_id: 1, assignee_name: demoUser.name,
    evidence_count: 0, created_at: timestamp(8), updated_at: timestamp(3)
  },
  {
    id: 5, reference: "DEMO-2026-005", title: "Sample: conflict of interest",
    description: "Fictional scenario demonstrating a resolved case.",
    category: "Abuse of Office", priority: "low", status: "Resolved",
    complainant_name: "Sample Complainant E", complainant_email: "complainant-e@example.invalid",
    complainant_phone: "000-000-0005", assignee_id: 1, assignee_name: demoUser.name,
    evidence_count: 0, created_at: timestamp(32), updated_at: timestamp(6)
  }
];

const evidence = new Map<number, any[]>([[1, [{
  id: 1, name: "sample-intake-summary.pdf", size_bytes: 184320, mime_type: "application/pdf",
  uploaded_by_name: demoUser.name, created_at: timestamp(1)
}] ]]);
const logs = new Map<number, any[]>([[1, [{
  id: 1, action: "Sample evidence recorded", details: "Fictional demo record",
  user_name: demoUser.name, created_at: timestamp(1)
}] ]]);
let nextCaseId = 6;
let nextEvidenceId = 2;
let nextLogId = 2;

function parseBody(body: BodyInit | null | undefined) {
  if (typeof body !== "string") return {};
  return JSON.parse(body);
}

function addLog(caseId: number, action: string, details: string) {
  const caseLogs = logs.get(caseId) || [];
  caseLogs.unshift({ id: nextLogId++, action, details, user_name: demoUser.name, created_at: new Date().toISOString() });
  logs.set(caseId, caseLogs);
}

export async function requestDemoApi(path: string, options: RequestInit = {}): Promise<any> {
  const url = new URL(path, window.location.origin);
  const method = options.method || "GET";
  if (url.pathname === "/api/auth/login" && method === "POST") {
    return { token: "demo-session-only", user: demoUser };
  }
  if (url.pathname === "/api/users") return [demoUser];

  if (url.pathname === "/api/dashboard") {
    const statuses = [...new Set(cases.map((item) => item.status))].map((status) => ({
      status, count: cases.filter((item) => item.status === status).length
    }));
    const categories = [...new Set(cases.map((item) => item.category))].map((category) => ({
      category, count: cases.filter((item) => item.category === category).length
    })).sort((a, b) => b.count - a.count);
    return {
      stats: {
        total: cases.length,
        active: cases.filter((item) => ["New", "Under Review", "Investigating"].includes(item.status)).length,
        critical: cases.filter((item) => item.priority === "critical" && item.status !== "Closed").length,
        this_month: cases.filter((item) => new Date(item.created_at).getMonth() === new Date().getMonth()).length
      },
      categories, statuses,
      recent: [...cases].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 6)
    };
  }

  if (url.pathname === "/api/cases" && method === "GET") {
    const q = (url.searchParams.get("q") || "").toLowerCase();
    return cases.filter((item) =>
      (!q || [item.title, item.reference, item.complainant_name].some((value) => value?.toLowerCase().includes(q))) &&
      (!url.searchParams.has("status") || item.status === url.searchParams.get("status")) &&
      (!url.searchParams.has("priority") || item.priority === url.searchParams.get("priority")) &&
      (!url.searchParams.has("category") || item.category === url.searchParams.get("category"))
    ).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  if (url.pathname === "/api/cases" && method === "POST") {
    const body = parseBody(options.body);
    const year = new Date().getUTCFullYear();
    const item = {
      id: nextCaseId++, reference: `DEMO-${year}-${String(nextCaseId - 1).padStart(3, "0")}`,
      title: body.title, description: body.description || "", category: body.category,
      priority: body.priority || "medium", status: "New",
      complainant_name: body.complainantName || "", complainant_email: body.complainantEmail || "",
      complainant_phone: body.complainantPhone || "", assignee_id: body.assigneeId || null,
      assignee_name: body.assigneeId ? demoUser.name : null, evidence_count: 0,
      created_at: new Date().toISOString(), updated_at: new Date().toISOString()
    };
    cases.unshift(item);
    addLog(item.id, "Demo case created", "This change exists only until the page is refreshed");
    return item;
  }

  const caseMatch = url.pathname.match(/^\/api\/cases\/(\d+)(\/evidence)?$/);
  if (caseMatch) {
    const caseId = Number(caseMatch[1]);
    const item = cases.find((candidate) => candidate.id === caseId);
    if (!item) throw new Error("Case not found");
    if (caseMatch[2] && method === "POST") {
      const form = options.body instanceof FormData ? options.body : null;
      const file = form?.get("file");
      if (!(file instanceof File)) throw new Error("A file is required");
      const record = {
        id: nextEvidenceId++, name: file.name, size_bytes: file.size, mime_type: file.type,
        uploaded_by_name: demoUser.name, created_at: new Date().toISOString()
      };
      const list = evidence.get(caseId) || [];
      list.unshift(record);
      evidence.set(caseId, list);
      item.evidence_count = list.length;
      item.updated_at = new Date().toISOString();
      addLog(caseId, "Demo evidence noted", `${file.name} (file contents are not uploaded or stored)`);
      return record;
    }
    if (caseMatch[2]) throw new Error("Not found");
    if (method === "PATCH") {
      Object.assign(item, parseBody(options.body), { updated_at: new Date().toISOString() });
      if (item.assignee_id) item.assignee_name = demoUser.name;
      addLog(caseId, "Demo case updated", "This change exists only until the page is refreshed");
      return item;
    }
    return { ...item, evidence: evidence.get(caseId) || [], logs: logs.get(caseId) || [] };
  }

  throw new Error("This action is unavailable in the static demo");
}
