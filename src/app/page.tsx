"use client";

import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpenCheck,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Command,
  FileText,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  Sparkles,
  Users,
  X,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { FormEvent, useState } from "react";
import { useMutation } from "@tanstack/react-query";

type Role = "owner" | "manager" | "member" | "admin" | "auditor";
type Message = {
  id: number;
  role: "assistant" | "user";
  text: string;
  sources?: { label: string; href: string }[];
  mode?: "demo" | "live";
};

const roleLabels: Record<Role, string> = {
  owner: "Organization owner",
  manager: "Project manager",
  member: "Team member",
  admin: "Platform admin",
  auditor: "Auditor",
};

const navigation = [
  { label: "Overview", icon: LayoutDashboard, roles: ["owner", "manager", "member", "admin", "auditor"] },
  { label: "Projects", icon: FolderKanban, roles: ["owner", "manager", "member", "auditor"] },
  { label: "My tasks", icon: ListTodo, count: "4", roles: ["owner", "manager", "member"] },
  { label: "Activity", icon: Activity, roles: ["owner", "manager", "member", "admin", "auditor"] },
  { label: "Team", icon: Users, roles: ["owner", "manager", "admin"] },
  { label: "Reports", icon: BookOpenCheck, roles: ["owner", "manager", "auditor"] },
];

const prompts = [
  "What might put our launch date at risk?",
  "Summarize what changed this week",
];

async function streamAssistantAnswer(
  question: string,
  onPartial: (text: string) => void,
  signal: AbortSignal,
) {
  const response = await fetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
    signal,
  });

  if (!response.ok || !response.body) {
    throw new Error("The assistant couldn’t respond. Please try again.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  let metadata: Pick<Message, "sources" | "mode"> = {};

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";
      for (const event of events) {
        const data = event
          .split("\n")
          .find((line) => line.startsWith("data: "))
          ?.slice(6);
        if (!data) continue;

        const payload = JSON.parse(data) as
          | { type: "delta"; text: string }
          | { type: "done"; sources: Message["sources"]; mode: Message["mode"] }
          | { type: "error"; message: string };
        if (payload.type === "delta") {
          answer += payload.text;
          onPartial(answer);
        } else if (payload.type === "done") {
          metadata = { sources: payload.sources, mode: payload.mode };
        } else {
          throw new Error(payload.message);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }

  if (!answer) throw new Error("The assistant returned an empty response.");
  return { text: answer, ...metadata };
}

export default function Home() {
  const [role, setRole] = useState<Role>("manager");
  const [activePage, setActivePage] = useState("Overview");
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [feedback, setFeedback] = useState<Record<number, "up" | "down">>({});
  const [answerError, setAnswerError] = useState("");
  const [showCorrection, setShowCorrection] = useState(false);
  const [correction, setCorrection] = useState("");
  const [controller, setController] = useState<AbortController | null>(null);
  const [submittedCorrection, setSubmittedCorrection] = useState("");
  const [showDemoBanner, setShowDemoBanner] = useState(true);

  const assistantMutation = useMutation({
    mutationFn: ({ text, controller }: { text: string; controller: AbortController }) =>
      streamAssistantAnswer(
        text,
        (partial) => {
          setMessages((current) => {
            const last = current[current.length - 1];
            if (last?.role !== "assistant" || last.id !== -1) return current;
            return [...current.slice(0, -1), { ...last, text: partial }];
          });
        },
        controller.signal,
      ),
    onSuccess: (result) => {
      setMessages((current) => {
        const last = current[current.length - 1];
        if (last?.role !== "assistant" || last.id !== -1) return current;
        return [...current.slice(0, -1), { ...last, ...result, id: Date.now() }];
      });
    },
    onError: (error) => {
      if (error instanceof DOMException && error.name === "AbortError") {
        setMessages((current) => current.filter((message) => message.id !== -1));
        return;
      }
      setMessages((current) => current.filter((message) => message.id !== -1));
      setAnswerError(error instanceof Error ? error.message : "Something went wrong.");
    },
    onSettled: () => {
      setController(null);
    },
  });

  const visibleNavigation = navigation.filter((item) =>
    item.roles.includes(role),
  );

  function ask(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || assistantMutation.isPending) return;

    const controller = new AbortController();
    setController(controller);
    setAnswerError("");
    setQuestion("");
    setMessages((current) => [
      ...current,
      { id: Date.now(), role: "user", text: trimmed },
      { id: -1, role: "assistant", text: "" },
    ]);
    assistantMutation.mutate({ text: trimmed, controller });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ask(question);
  }

  function cancelResponse() {
    controller?.abort();
  }

  function sendFeedback(messageId: number, value: "up" | "down") {
    setFeedback((current) => ({ ...current, [messageId]: value }));
    if (value === "down") setShowCorrection(true);
  }

  const title =
    activePage === "Overview"
      ? "Good morning, Alex"
      : activePage === "My tasks"
        ? "Your tasks"
        : activePage;

  return (
    <main className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside className="sidebar" aria-label="Main navigation">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <span>worksphere</span>
        </div>

        <div className="workspace-picker">
          <span className="workspace-avatar">N</span>
          <span className="workspace-copy">
            <strong>Northstar Studio</strong>
            <small>Pro workspace</small>
          </span>
          <ChevronDown size={15} />
        </div>

        <div className="nav-section-label">WORKSPACE</div>
        <nav className="primary-nav">
          {visibleNavigation.map(({ label, icon: Icon, count }) => (
            <button
              key={label}
              className={`nav-link ${activePage === label ? "is-active" : ""}`}
              onClick={() => setActivePage(label)}
              aria-current={activePage === label ? "page" : undefined}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {count && <span className="nav-count">{count}</span>}
            </button>
          ))}
        </nav>

        <div className="nav-section-label projects-label">YOUR PROJECTS</div>
        <button className="project-shortcut" onClick={() => setActivePage("Projects")}>
          <span className="project-dot dot-purple" />
          <span>Website redesign</span>
          <MoreHorizontal size={17} />
        </button>
        <button className="project-shortcut" onClick={() => setActivePage("Projects")}>
          <span className="project-dot dot-orange" />
          <span>Mobile app launch</span>
        </button>
        <button className="add-project" onClick={() => setActivePage("Projects")}>
          <Plus size={16} /> Add project
        </button>

        <div className="sidebar-bottom">
          <button className="nav-link" onClick={() => setActivePage("Help & support")}>
            <CircleHelp size={18} strokeWidth={1.8} /><span>Help & support</span>
          </button>
          <div className="profile-card">
            <div className="profile-avatar">AM</div>
            <div className="profile-copy">
              <strong>Alex Morgan</strong>
              <small>alex@northstar.studio</small>
            </div>
            <button className="icon-button" aria-label="Profile settings"><MoreHorizontal size={19} /></button>
          </div>
        </div>
      </aside>

      <section className="main-column">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Northstar Studio</span><span className="breadcrumb-slash">/</span><strong>{activePage}</strong>
          </div>
          <div className="topbar-actions">
            <button className="search-trigger" aria-label="Search">
              <Search size={16} /><span>Search anything...</span><kbd><Command size={11} /> K</kbd>
            </button>
            <button className="icon-button notification-button" aria-label="Notifications" onClick={() => setActivePage("Activity")}>
              <Bell size={18} /><i />
            </button>
            <label className="role-picker-label" htmlFor="demo-role">Demo role</label>
            <select
              id="demo-role"
              className="role-picker"
              value={role}
              onChange={(event) => setRole(event.target.value as Role)}
              aria-label="Switch demo role"
            >
              {Object.entries(roleLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
        </header>

        {showDemoBanner && <div className="demo-banner">
          <Sparkles size={14} />
          <span>Interactive demo</span>
          <span className="demo-banner-copy">Role switching and project data are sample-only; production access must be enforced by the API.</span>
          <button className="banner-dismiss" aria-label="Dismiss demo notice" onClick={() => setShowDemoBanner(false)}><X size={15} /></button>
        </div>}

        <div className="page-scroll" id="main-content">
          <div className="page-heading">
            <div>
              <div className="date-label"><CalendarDays size={14} /> Monday, October 21, 2024</div>
              <h1>{title}<span className="wave" aria-hidden="true">✦</span></h1>
              <p>Here&apos;s what&apos;s happening across your workspace today.</p>
            </div>
            <div className="heading-actions">
              <button className="button button-outline"><CalendarDays size={16} /> This week <ChevronDown size={14} /></button>
              {["owner", "manager"].includes(role) && <button className="button button-primary" disabled title="Project creation is not implemented in this UI prototype"><Plus size={16} /> New project</button>}
            </div>
          </div>

          <div className="stat-grid" aria-label="Workspace summary">
            <article className="stat-card">
              <div className="stat-top"><span>Active projects</span><span className="stat-icon purple-bg"><FolderKanban size={17} /></span></div>
              <div className="stat-value">12 <span className="stat-change positive"><ArrowUpRight size={14} /> 2</span></div>
              <div className="stat-foot">vs. last month</div>
              <div className="mini-bars bars-purple" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span>Tasks completed</span><span className="stat-icon green-bg"><Check size={17} /></span></div>
              <div className="stat-value">84 <span className="stat-suffix">this week</span></div>
              <div className="stat-foot"><span className="positive">↑ 12%</span> vs. last week</div>
              <div className="mini-bars bars-green" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span>Team capacity</span><span className="stat-icon blue-bg"><Users size={17} /></span></div>
              <div className="stat-value">78<span className="stat-suffix">%</span><span className="stat-change positive"><ArrowUpRight size={14} /> 4%</span></div>
              <div className="stat-foot">Across 8 team members</div>
              <div className="capacity-track"><span /></div>
            </article>
            <article className="stat-card">
              <div className="stat-top"><span>At-risk tasks</span><span className="stat-icon amber-bg"><Clock3 size={17} /></span></div>
              <div className="stat-value">3 <span className="stat-change negative"><ArrowUpRight size={14} /> 1</span></div>
              <div className="stat-foot">Needs your attention</div>
              <div className="risk-indicators"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
            </article>
          </div>

          <div className="content-grid">
            <section className="panel projects-panel">
              <div className="panel-heading">
                <div><h2>Project progress</h2><p>Keep an eye on what&apos;s moving</p></div>
                <button className="text-button" onClick={() => setActivePage("Projects")}>All projects <ArrowRight size={15} /></button>
              </div>
              <div className="project-table-wrap">
                <table className="project-table">
                  <thead><tr><th>PROJECT</th><th>PROGRESS</th><th>STATUS</th><th>TEAM</th><th>DATE</th><th><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>
                    <tr id="project-website-redesign">
                      <td><div className="project-name"><span className="project-symbol purple-bg">W</span><span><strong>Website redesign</strong><small>Design · Development</small></span></div></td>
                      <td><div className="progress-cell"><div className="progress-track"><span style={{ width: "72%" }} /></div><small>72%</small></div></td>
                      <td><span className="status-pill status-on-track"><i /> On track</span></td>
                      <td><div className="avatar-stack"><span className="team-avatar avatar-a">JM</span><span className="team-avatar avatar-b">SK</span><span className="team-avatar avatar-c">+3</span></div></td>
                      <td className="date-cell">Oct 28, 2024</td><td><button className="icon-button" aria-label="More project actions"><MoreHorizontal size={18} /></button></td>
                    </tr>
                    <tr>
                      <td><div className="project-name"><span className="project-symbol orange-bg">M</span><span><strong>Mobile app launch</strong><small>Product · Marketing</small></span></div></td>
                      <td><div className="progress-cell"><div className="progress-track"><span className="progress-orange" style={{ width: "45%" }} /></div><small>45%</small></div></td>
                      <td><span className="status-pill status-at-risk"><i /> At risk</span></td>
                      <td><div className="avatar-stack"><span className="team-avatar avatar-d">AL</span><span className="team-avatar avatar-e">RK</span><span className="team-avatar avatar-f">+4</span></div></td>
                      <td className="date-cell">Nov 04, 2024</td><td><button className="icon-button" aria-label="More project actions"><MoreHorizontal size={18} /></button></td>
                    </tr>
                    <tr>
                      <td><div className="project-name"><span className="project-symbol blue-bg">C</span><span><strong>Q4 content strategy</strong><small>Content · Growth</small></span></div></td>
                      <td><div className="progress-cell"><div className="progress-track"><span className="progress-blue" style={{ width: "88%" }} /></div><small>88%</small></div></td>
                      <td><span className="status-pill status-on-track"><i /> On track</span></td>
                      <td><div className="avatar-stack"><span className="team-avatar avatar-b">SK</span><span className="team-avatar avatar-c">TN</span><span className="team-avatar avatar-a">+2</span></div></td>
                      <td className="date-cell">Nov 12, 2024</td><td><button className="icon-button" aria-label="More project actions"><MoreHorizontal size={18} /></button></td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <button className="table-mobile-link" onClick={() => setActivePage("Projects")}>View all projects <ArrowRight size={15} /></button>
            </section>

            <section className="panel tasks-panel">
              <div className="panel-heading">
                <div><h2>My tasks</h2><p>A little progress goes a long way</p></div>
                <button className="icon-button" aria-label="More task options"><MoreHorizontal size={19} /></button>
              </div>
              <div className="task-list">
                <label className="task-row" id="tasks-website-redesign"><input type="checkbox" /><span className="task-content"><strong>Review homepage wireframes</strong><small><span className="task-project purple-text">Website redesign</span><span className="task-divider">·</span><span className="task-due urgent"><Clock3 size={12} /> Today</span></small></span><span className="task-avatar avatar-a">JM</span></label>
                <label className="task-row"><input type="checkbox" /><span className="task-content"><strong>Finalize onboarding flow</strong><small><span className="task-project orange-text">Mobile app launch</span><span className="task-divider">·</span><span className="task-due"><Clock3 size={12} /> Oct 23</span></small></span><span className="task-avatar avatar-d">AL</span></label>
                <label className="task-row"><input type="checkbox" /><span className="task-content"><strong>Share campaign brief</strong><small><span className="task-project blue-text">Q4 content strategy</span><span className="task-divider">·</span><span className="task-due"><Clock3 size={12} /> Oct 24</span></small></span><span className="task-avatar avatar-b">SK</span></label>
              </div>
              <button className="task-view-all" onClick={() => setActivePage("My tasks")}>View all tasks <ArrowRight size={15} /></button>
            </section>

            <section className="panel activity-panel">
              <div className="panel-heading">
                <div><h2>Recent activity</h2><p>The latest from your team</p></div>
                <button className="text-button" onClick={() => setActivePage("Activity")}>View timeline <ArrowRight size={15} /></button>
              </div>
              <div className="activity-feed">
                <div className="activity-item"><div className="activity-avatar avatar-b">SK</div><div><p><strong>Sophie Kim</strong> completed <a href="#task-homepage">Homepage copy review</a></p><small>Website redesign <span>·</span> 24 min ago</small></div></div>
                <div className="activity-item"><div className="activity-avatar avatar-d">AL</div><div><p><strong>Alex Lee</strong> added a comment to <a href="#task-onboarding">Onboarding flow</a></p><small>Mobile app launch <span>·</span> 1 hour ago</small></div></div>
                <div className="activity-item"><div className="activity-avatar avatar-a">JM</div><div><p><strong>Jordan Miller</strong> moved <a href="#task-testing">Usability testing</a> to In progress</p><small>Website redesign <span>·</span> 3 hours ago</small></div></div>
              </div>
            </section>

            <section className={`panel assistant-panel ${assistantOpen ? "" : "assistant-collapsed"}`}>
              <div className="assistant-heading">
                <div className="assistant-heading-icon"><Sparkles size={17} /></div>
                <div><h2>WorkSphere AI</h2><p>Your project copilot</p></div>
                <button className="icon-button assistant-toggle" aria-label={assistantOpen ? "Collapse assistant" : "Expand assistant"} onClick={() => setAssistantOpen(!assistantOpen)}>
                  <ChevronDown size={18} />
                </button>
              </div>
              {assistantOpen && (
                <>
                  <div className="assistant-context"><span className="context-dot" /> Grounded in <strong>Website redesign</strong><ChevronDown size={13} /></div>
                  <div className="assistant-conversation" aria-live="polite" aria-label="Assistant conversation">
                    {messages.length === 0 ? (
                      <div className="assistant-welcome">
                        <div className="welcome-sparkle"><Sparkles size={18} /></div>
                        <strong>How can I help you today?</strong>
                        <span>Ask about your projects, tasks, or team progress.</span>
                        <div className="suggestion-list">
                          {prompts.map((prompt) => <button key={prompt} onClick={() => ask(prompt)}>{prompt}<ArrowUpRight size={14} /></button>)}
                        </div>
                      </div>
                    ) : (
                      <div className="message-list">
                        {messages.map((message, index) => (
                          <div key={`${message.id}-${index}`} className={`chat-message ${message.role === "user" ? "user-message" : ""}`}>
                            {message.role === "assistant" && <div className="message-sparkle"><Sparkles size={13} /></div>}
                            <div className="message-body">
                              <p>{message.text || (message.id === -1 ? <span className="typing-indicator"><i /><i /><i /></span> : "")}</p>
                              {message.sources && message.sources.length > 0 && (
                                <div className="source-list">
                                  <span>Sources</span>
                                  {message.sources.map((source) => <a href={source.href} key={source.href}><FileText size={12} />{source.label}</a>)}
                                </div>
                              )}
                              {message.id !== -1 && message.role === "assistant" && (
                                <div className="message-actions">
                                  <span>{message.mode === "demo" ? "Sample response" : "AI generated"}</span>
                                  <button aria-label="Helpful response" aria-pressed={feedback[message.id] === "up"} onClick={() => sendFeedback(message.id, "up")}><ThumbsUp size={13} /></button>
                                  <button aria-label="Needs improvement" aria-pressed={feedback[message.id] === "down"} onClick={() => sendFeedback(message.id, "down")}><ThumbsDown size={13} /></button>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                        {showCorrection && (
                          <form className="correction-form" onSubmit={(event) => { event.preventDefault(); setSubmittedCorrection(correction.trim()); setCorrection(""); }}>
                            <label htmlFor="correction">What should the assistant get right?</label>
                            <div><input id="correction" maxLength={300} value={correction} onChange={(event) => setCorrection(event.target.value)} placeholder="Add a correction..." /><button type="submit" disabled={!correction.trim()} aria-label="Submit correction"><Send size={14} /></button></div>
                            {submittedCorrection && <span role="status">Correction noted for this demo session: “{submittedCorrection}”</span>}
                          </form>
                        )}
                      </div>
                    )}
                    {answerError && <p className="assistant-error" role="alert">{answerError}</p>}
                  </div>
                  <form className="assistant-form" onSubmit={handleSubmit}>
                    <label className="sr-only" htmlFor="assistant-question">Ask WorkSphere AI</label>
                    <input
                      id="assistant-question"
                      value={question}
                      maxLength={600}
                      onChange={(event) => setQuestion(event.target.value)}
                      placeholder="Ask anything about your projects..."
                      disabled={assistantMutation.isPending}
                    />
                    {assistantMutation.isPending ? (
                      <button type="button" className="send-button stop-button" onClick={cancelResponse} aria-label="Cancel response"><X size={16} /></button>
                    ) : (
                      <button type="submit" className="send-button" disabled={!question.trim()} aria-label="Send message"><Send size={15} /></button>
                    )}
                    <small>AI can make mistakes. Check important information.</small>
                  </form>
                </>
              )}
            </section>
          </div>

          <footer className="page-footer"><span>© 2024 WorkSphere</span><a href="#privacy">Privacy</a><a href="#help">Help center</a><span className="footer-status"><i /> All systems operational</span></footer>
        </div>
      </section>

      <div className="mobile-bottom-nav" aria-label="Mobile navigation">
        {visibleNavigation.slice(0, 4).map(({ label, icon: Icon }) => (
          <button key={label} onClick={() => setActivePage(label)} aria-current={activePage === label ? "page" : undefined}>
            <Icon size={19} /><span>{label}</span>
          </button>
        ))}
        <button onClick={() => { setActivePage("AI assistant"); setAssistantOpen(true); document.querySelector(".assistant-panel")?.scrollIntoView({ behavior: "smooth" }); }}>
          <Sparkles size={19} /><span>Assistant</span>
        </button>
      </div>
    </main>
  );
}
