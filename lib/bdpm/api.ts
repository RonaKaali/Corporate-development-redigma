import type * as T from "./types";

export type ApiResult<P> = T.ApiOk<P> | T.ApiError;

export interface BdpmApi {
  me(): Promise<ApiResult<{ actor: T.Actor }>>;
  members(role?: T.Role): Promise<ApiResult<{ members: T.Member[] }>>;
  dashboard(): Promise<ApiResult<T.DashboardResponse>>;
  listIdeas(q?: { stage?: T.Stage; status?: T.IdeaStatus }): Promise<ApiResult<{ ideas: T.IdeaSummary[] }>>;
  createIdea(input: T.CreateIdeaInput): Promise<ApiResult<{ idea: T.IdeaDetail }>>;
  getIdea(id: string): Promise<ApiResult<{ idea: T.IdeaDetail }>>;
  updateIdea(id: string, input: T.UpdateIdeaInput): Promise<ApiResult<{ idea: T.IdeaDetail }>>;
  deleteIdea(id: string): Promise<ApiResult<{ deleted: string }>>;
  transitions(id: string): Promise<ApiResult<{ transitions: T.StageTransition[] }>>;
  transition(id: string, input: T.TransitionInput): Promise<ApiResult<{ idea: T.IdeaDetail; transition: T.StageTransition; rejectionNotice?: T.RejectionNotice; escalation?: T.Escalation }>>;
  addInterview(id: string, input: T.InterviewInput): Promise<ApiResult<{ interview: T.Interview }>>;
  saveScqa(id: string, input: T.ScqaInput): Promise<ApiResult<{ scqa: T.Scqa }>>;
  saveProgramDoc(id: string, input: T.ProgramDocInput): Promise<ApiResult<{ programDoc: T.ProgramDoc }>>;
  board(id: string): Promise<ApiResult<T.BoardResponse>>;
  addSprint(id: string, input: T.SprintInput): Promise<ApiResult<{ sprint: T.Sprint }>>;
  addBacklog(id: string, input: T.BacklogInput): Promise<ApiResult<{ backlogItem: T.BacklogItem }>>;
  addTask(id: string, input: T.TaskInput): Promise<ApiResult<{ task: T.Task }>>;
  addRisk(id: string, input: T.RiskInput): Promise<ApiResult<{ risk: T.Risk }>>;
  updateBacklog(id: string, itemId: string, input: Partial<T.BacklogInput>): Promise<ApiResult<{ backlogItem: T.BacklogItem }>>;
  updateTask(id: string, taskId: string, input: Partial<T.TaskInput>): Promise<ApiResult<{ task: T.Task }>>;
  updateSprint(id: string, sprintId: string, input: Partial<T.SprintInput>): Promise<ApiResult<{ sprint: T.Sprint }>>;
  updateRisk(id: string, riskId: string, input: Partial<T.RiskInput>): Promise<ApiResult<{ risk: T.Risk }>>;
  updateWeeklyReport(id: string, reportId: string, input: Partial<T.WeeklyReportInput>): Promise<ApiResult<{ weeklyReport: T.WeeklyReport }>>;
  deleteSprint(id: string, sprintId: string): Promise<ApiResult<object>>;
  deleteBacklog(id: string, itemId: string): Promise<ApiResult<object>>;
  deleteTask(id: string, taskId: string): Promise<ApiResult<object>>;
  deleteRisk(id: string, riskId: string): Promise<ApiResult<object>>;
  deleteCostEntry(id: string, entryId: string): Promise<ApiResult<object>>;
  addScopeChange(id: string, input: T.ScopeChangeInput): Promise<ApiResult<{ scopeChange: T.ScopeChange }>>;
  scopeChanges(id: string): Promise<ApiResult<{ scopeChanges: T.ScopeChange[] }>>;
  decideScopeChange(id: string, changeId: string, input: T.ScopeDecisionInput): Promise<ApiResult<{ scopeChange: T.ScopeChange }>>;
  monitoring(id: string): Promise<ApiResult<T.MonitoringResponse>>;
  addWeeklyReport(id: string, input: T.WeeklyReportInput): Promise<ApiResult<{ weeklyReport: T.WeeklyReport }>>;
  addCostEntry(id: string, input: T.CostEntryInput): Promise<ApiResult<{ costEntry: T.CostEntry }>>;
  setRagOverride(id: string, input: T.RagOverrideInput): Promise<ApiResult<{ rag: T.RagView }>>;
  escalations(id: string): Promise<ApiResult<{ escalations: T.Escalation[] }>>;
  createEscalation(id: string, input: T.EscalationInput): Promise<ApiResult<{ escalation: T.Escalation }>>;
  decideEscalation(id: string, escId: string, input: T.EscalationDecisionInput): Promise<ApiResult<{ escalation: T.Escalation }>>;
  closing(id: string): Promise<ApiResult<{ closing: T.Closing }>>;
  saveClosing(id: string, input: T.ClosingInput): Promise<ApiResult<{ closing: T.Closing }>>;
  signOff(id: string): Promise<ApiResult<{ closing: T.Closing }>>;
  /** Arsip notulen weekly tim; `ready: false` = tabelnya belum ada di database. */
  listNotulen(): Promise<ApiResult<{ ready: boolean; notulen: T.NotulenItem[] }>>;
  getNotulen(id: string): Promise<ApiResult<{ notulen: T.NotulenFull }>>;
  addNotulen(input: T.NotulenInput): Promise<ApiResult<{ notulen: T.NotulenItem }>>;
  deleteNotulen(id: string): Promise<ApiResult<{ deleted: string }>>;
  /** Tindak lanjut rapat; `ready: false` = tabelnya belum ada di database. */
  listFollowUps(): Promise<ApiResult<{ ready: boolean; followUps: T.FollowUp[] }>>;
  addFollowUp(input: T.FollowUpInput): Promise<ApiResult<{ followUp: T.FollowUp }>>;
  updateFollowUp(id: string, input: T.FollowUpPatch): Promise<ApiResult<{ followUp: T.FollowUp }>>;
  myWork(): Promise<ApiResult<T.MyWorkResponse>>;
  /** Atasan menghentikan proyek dari tahap mana pun. */
  stopIdea(id: string, reason: string): Promise<ApiResult<{ stopped: string }>>;
}

/** Baca data paling lama 15 detik. Simpan tidak dibatasi: hasilnya bisa saja sudah masuk. */
const READ_TIMEOUT_MS = 15_000;

function fallback(status: number): T.ApiError {
  if (status === 401) return { status: "unauthorized" };
  if (status === 403) return { status: "forbidden" };
  if (status === 400) return { status: "invalid", issues: [] };
  if (status === 404) return { status: "not_found" };
  if (status === 409) return { status: "conflict" };
  if (status === 422) return { status: "illegal_transition", allowed: [] };
  if (status === 503) return { status: "unavailable" };
  return { status: "error" };
}

export function createHttpApi(fetchImpl: typeof fetch = fetch, base = "/api/bdpm"): BdpmApi {
  async function request<P>(method: string, path: string, body?: unknown): Promise<ApiResult<P>> {
    let response: Response;
    try {
      response = await fetchImpl(`${base}${path}`, {
        method,
        credentials: "same-origin",
        cache: "no-store",
        ...(method === "GET" ? { signal: AbortSignal.timeout(READ_TIMEOUT_MS) } : {}),
        ...(body === undefined
          ? {}
          : {
              headers: { "content-type": "application/json" },
              body: JSON.stringify(body),
            }),
      });
    } catch {
      return { status: "unavailable" };
    }

    try {
      const parsed: unknown = await response.json();
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "status" in parsed &&
        typeof parsed.status === "string"
      ) {
        return parsed as ApiResult<P>;
      }
    } catch {
      return fallback(response.status);
    }
    return fallback(response.status);
  }

  const id = encodeURIComponent;
  return {
    me: () => request("GET", "/me"),
    members: (role) => request("GET", role ? `/members?role=${role}` : "/members"),
    dashboard: () => request("GET", "/dashboard"),
    listIdeas: (q) => {
      const search = new URLSearchParams();
      if (q?.stage) search.set("stage", q.stage);
      if (q?.status) search.set("status", q.status);
      const suffix = search.size ? `?${search}` : "";
      return request("GET", `/ideas${suffix}`);
    },
    createIdea: (input) => request("POST", "/ideas", input),
    getIdea: (ideaId) => request("GET", `/ideas/${id(ideaId)}`),
    updateIdea: (ideaId, input) => request("PATCH", `/ideas/${id(ideaId)}`, input),
    deleteIdea: (ideaId) => request("DELETE", `/ideas/${id(ideaId)}`),
    transitions: (ideaId) => request("GET", `/ideas/${id(ideaId)}/transitions`),
    transition: (ideaId, input) => request("POST", `/ideas/${id(ideaId)}/transitions`, input),
    addInterview: (ideaId, input) => request("POST", `/ideas/${id(ideaId)}/interviews`, input),
    saveScqa: (ideaId, input) => request("PUT", `/ideas/${id(ideaId)}/scqa`, input),
    saveProgramDoc: (ideaId, input) => request("PUT", `/ideas/${id(ideaId)}/program-doc`, input),
    board: (ideaId) => request("GET", `/ideas/${id(ideaId)}/board`),
    addSprint: (ideaId, input) => request("POST", `/ideas/${id(ideaId)}/sprints`, input),
    addBacklog: (ideaId, input) => request("POST", `/ideas/${id(ideaId)}/backlog`, input),
    addTask: (ideaId, input) => request("POST", `/ideas/${id(ideaId)}/tasks`, input),
    addRisk: (ideaId, input) => request("POST", `/ideas/${id(ideaId)}/risks`, input),
    updateBacklog: (ideaId, itemId, input) => request("PATCH", `/ideas/${id(ideaId)}/backlog/${id(itemId)}`, input),
    updateTask: (ideaId, taskId, input) => request("PATCH", `/ideas/${id(ideaId)}/tasks/${id(taskId)}`, input),
    updateSprint: (ideaId, sprintId, input) => request("PATCH", `/ideas/${id(ideaId)}/sprints/${id(sprintId)}`, input),
    updateRisk: (ideaId, riskId, input) => request("PATCH", `/ideas/${id(ideaId)}/risks/${id(riskId)}`, input),
    updateWeeklyReport: (ideaId, reportId, input) => request("PATCH", `/ideas/${id(ideaId)}/weekly-reports/${id(reportId)}`, input),
    deleteSprint: (ideaId, sprintId) => request("DELETE", `/ideas/${id(ideaId)}/sprints/${id(sprintId)}`),
    deleteBacklog: (ideaId, itemId) => request("DELETE", `/ideas/${id(ideaId)}/backlog/${id(itemId)}`),
    deleteTask: (ideaId, taskId) => request("DELETE", `/ideas/${id(ideaId)}/tasks/${id(taskId)}`),
    deleteRisk: (ideaId, riskId) => request("DELETE", `/ideas/${id(ideaId)}/risks/${id(riskId)}`),
    deleteCostEntry: (ideaId, entryId) => request("DELETE", `/ideas/${id(ideaId)}/cost-entries/${id(entryId)}`),
    addScopeChange: (ideaId, input) => request("POST", `/ideas/${id(ideaId)}/scope-changes`, input),
    scopeChanges: (ideaId) => request("GET", `/ideas/${id(ideaId)}/scope-changes`),
    decideScopeChange: (ideaId, changeId, input) =>
      request("POST", `/ideas/${id(ideaId)}/scope-changes/${id(changeId)}/decision`, input),
    monitoring: (ideaId) => request("GET", `/ideas/${id(ideaId)}/monitoring`),
    addWeeklyReport: (ideaId, input) => request("POST", `/ideas/${id(ideaId)}/weekly-reports`, input),
    addCostEntry: (ideaId, input) => request("POST", `/ideas/${id(ideaId)}/cost-entries`, input),
    setRagOverride: (ideaId, input) => request("PUT", `/ideas/${id(ideaId)}/rag-override`, input),
    escalations: (ideaId) => request("GET", `/ideas/${id(ideaId)}/escalations`),
    createEscalation: (ideaId, input) => request("POST", `/ideas/${id(ideaId)}/escalations`, input),
    decideEscalation: (ideaId, escId, input) =>
      request("POST", `/ideas/${id(ideaId)}/escalations/${id(escId)}/decision`, input),
    closing: (ideaId) => request("GET", `/ideas/${id(ideaId)}/closing`),
    saveClosing: (ideaId, input) => request("PUT", `/ideas/${id(ideaId)}/closing`, input),
    signOff: (ideaId) => request("POST", `/ideas/${id(ideaId)}/closing/sign-off`),
    listNotulen: () => request("GET", "/notulen"),
    getNotulen: (notulenId) => request("GET", `/notulen/${id(notulenId)}`),
    addNotulen: (input) => request("POST", "/notulen", input),
    deleteNotulen: (notulenId) => request("DELETE", `/notulen/${id(notulenId)}`),
    listFollowUps: () => request("GET", "/follow-ups"),
    addFollowUp: (input) => request("POST", "/follow-ups", input),
    updateFollowUp: (followUpId, input) => request("PATCH", `/follow-ups/${id(followUpId)}`, input),
    myWork: () => request("GET", "/my-work"),
    stopIdea: (ideaId, reason) => request("POST", `/ideas/${id(ideaId)}/stop`, { reason }),
  };
}

export function isOk<P>(result: ApiResult<P>): result is T.ApiOk<P> {
  return result.status === "ok";
}
