import { useEffect, useState } from "react";
import { CalendarDays, Clock3, Inbox, RefreshCw, Search, UsersRound } from "lucide-react";
import { getAdminDashboard, getAdminMeetingHistory } from "../api";
import { fmtDay, fmtRange, fmtShortDay, tzAbbr } from "../lib/time";

function StatCard({ icon: Icon, label, value, detail, tone }) {
  return (
    <article className="admin-stat">
      <div className={`admin-stat-icon ${tone}`}><Icon size={19} /></div>
      <div>
        <p className="admin-stat-label">{label}</p>
        <strong className="admin-stat-value">{value}</strong>
        <p className="admin-stat-detail">{detail}</p>
      </div>
    </article>
  );
}

function EmptyState({ children }) {
  return <p className="admin-empty">{children}</p>;
}

export default function AdminDashboard({ token, onUnauthorized }) {
  const [dashboard, setDashboard] = useState(null);
  const [history, setHistory] = useState(null);
  const [historyOffset, setHistoryOffset] = useState(0);
  const [historyError, setHistoryError] = useState("");
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    getAdminDashboard(token)
      .then((data) => {
        if (active) setDashboard(data);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) onUnauthorized();
        setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [token, refreshKey, onUnauthorized]);

  useEffect(() => {
    let active = true;
    getAdminMeetingHistory(token, 50, historyOffset)
      .then((data) => {
        if (active) {
          setHistory(data);
          setHistoryError("");
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) onUnauthorized();
        setHistoryError(err.message);
      });
    return () => {
      active = false;
    };
  }, [token, historyOffset, onUnauthorized]);

  const upcoming = dashboard?.upcoming_meetings ?? [];
  const pending = dashboard?.pending_requests ?? [];
  const waiting = dashboard?.students_awaiting ?? [];
  const normalizedSearch = search.trim().toLowerCase();
  const filteredWaiting = waiting.filter((student) =>
    [student.name, student.email, student.school, student.project_title]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(normalizedSearch))
  );

  return (
    <main className="admin-dashboard">
      <header className="admin-heading">
        <div>
          <p className="mono admin-eyebrow">PROGRAM OVERVIEW</p>
          <h1>Good to see you</h1>
          <p className="hint">Keep track of meetings and students who still need support.</p>
        </div>
        <button
          type="button"
          className="secondary small admin-refresh"
          onClick={() => {
            setError("");
            setRefreshKey((key) => key + 1);
          }}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </header>

      {error && <p className="error admin-error" role="alert">{error}</p>}
      {!dashboard && !error && <p className="hint">Loading dashboard…</p>}

      {dashboard && (
        <>
          <section className="admin-stats" aria-label="Program summary">
            <StatCard
              icon={CalendarDays}
              label="Upcoming meetings"
              value={upcoming.length}
              detail="Confirmed and scheduled"
              tone="amber"
            />
            <StatCard
              icon={Inbox}
              label="Pending requests"
              value={pending.length}
              detail="Waiting for a mentor reply"
              tone="coral"
            />
            <StatCard
              icon={UsersRound}
              label="Students awaiting"
              value={waiting.length}
              detail="No future confirmed meeting"
              tone="blue"
            />
            <StatCard
              icon={Inbox}
              label="Guardian consent"
              value={dashboard.pending_consent_count}
              detail="Awaiting guardian response"
              tone="amber"
            />
          </section>

          <section className="admin-section">
            <div className="admin-section-heading">
              <div>
                <h2>Upcoming meetings</h2>
                <p className="hint">Confirmed sessions, shown in your local time.</p>
              </div>
              <span className="admin-count">{upcoming.length}</span>
            </div>
            {upcoming.length === 0 ? (
              <EmptyState>No upcoming meetings are scheduled.</EmptyState>
            ) : (
              <div className="admin-meeting-list">
                {upcoming.map((meeting) => (
                  <article className="admin-meeting-row" key={meeting.id}>
                    <div className="admin-date">
                      <span>{fmtShortDay(meeting.scheduled_start)}</span>
                      <strong>{new Date(meeting.scheduled_start).getDate()}</strong>
                    </div>
                    <div className="admin-row-main">
                      <strong>{meeting.student.name}</strong>
                      <span className="hint">
                        {meeting.student.project_title || "Student profile incomplete"}
                      </span>
                    </div>
                    <div className="admin-meeting-detail">
                      <span>{meeting.mentor.name}</span>
                      <span className="hint">
                        {fmtDay(meeting.scheduled_start)} · {fmtRange(meeting.scheduled_start)}{" "}
                        {tzAbbr(meeting.scheduled_start)}
                      </span>
                    </div>
                    <span className="status-pill ok"><CalendarDays size={13} /> Confirmed</span>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="admin-section">
            <div className="admin-section-heading">
              <div>
                <h2>Meeting history</h2>
                <p className="hint">
                  Past and current meeting requests, including records for removed accounts.
                </p>
              </div>
              <span className="admin-count">{history?.total ?? "…"}</span>
            </div>
            {historyError && <p className="error" role="alert">{historyError}</p>}
            {!history && !historyError && <p className="hint">Loading meeting history…</p>}
            {history && history.items.length === 0 && (
              <EmptyState>No meeting history yet.</EmptyState>
            )}
            {history && history.items.length > 0 && (
              <>
                <div className="admin-table-wrap">
                  <table className="admin-table admin-history-table">
                    <thead>
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Student</th>
                        <th scope="col">Mentor</th>
                        <th scope="col">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.items.map((meeting) => (
                        <tr key={meeting.id}>
                          <td>{new Date(meeting.date).toLocaleString(undefined, {
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}</td>
                          <td>{meeting.student.name}</td>
                          <td>{meeting.mentor.name}</td>
                          <td>
                            <span
                              className={`status-pill ${
                                meeting.status === "pending"
                                  ? "pending"
                                  : meeting.status === "accepted"
                                    ? "ok"
                                    : "no"
                              }`}
                            >
                              {meeting.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="admin-history-pagination">
                  <span className="hint">
                    Showing {historyOffset + 1}–
                    {Math.min(historyOffset + history.items.length, history.total)} of {history.total}
                  </span>
                  <div className="actions-row">
                    <button
                      type="button"
                      className="secondary small"
                      disabled={historyOffset === 0}
                      onClick={() => setHistoryOffset((offset) => Math.max(0, offset - 50))}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="secondary small"
                      disabled={historyOffset + history.items.length >= history.total}
                      onClick={() => setHistoryOffset((offset) => offset + 50)}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          <section className="admin-section">
            <div className="admin-section-heading">
              <div>
                <h2>Requests awaiting a reply</h2>
                <p className="hint">Students have asked these mentors to meet.</p>
              </div>
              <span className="admin-count">{pending.length}</span>
            </div>
            {pending.length === 0 ? (
              <EmptyState>There are no pending meeting requests.</EmptyState>
            ) : (
              <div className="admin-request-list">
                {pending.map((request) => (
                  <article className="admin-request-row" key={request.id}>
                    <div className="admin-request-icon"><Clock3 size={17} /></div>
                    <div className="admin-row-main">
                      <strong>{request.student.name}</strong>
                      <span className="hint">
                        To {request.mentor.name} · {request.proposed_time_count} time{" "}
                        {request.proposed_time_count === 1 ? "option" : "options"}
                      </span>
                    </div>
                    <span className="admin-request-date">Received {fmtShortDay(request.created_at)}</span>
                    <span className="status-pill pending">Awaiting reply</span>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="admin-section">
            <div className="admin-section-heading">
              <div>
                <h2>Students awaiting a meeting</h2>
                <p className="hint">Students with no future confirmed session.</p>
              </div>
              <span className="admin-count">{filteredWaiting.length}</span>
            </div>
            <label className="admin-search">
              <Search size={17} aria-hidden="true" />
              <span className="sr-only">Search students</span>
              <input
                type="search"
                placeholder="Search by name, school, or project"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            {filteredWaiting.length === 0 ? (
              <EmptyState>
                {waiting.length === 0
                  ? "Every student has a future confirmed meeting."
                  : "No students match your search."}
              </EmptyState>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th scope="col">Student</th>
                      <th scope="col">Project</th>
                      <th scope="col">School</th>
                      <th scope="col">Meeting status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredWaiting.map((student) => (
                      <tr key={student.id}>
                        <td>
                          <strong>{student.name}</strong>
                          <span>{student.email}</span>
                        </td>
                        <td>{student.project_title || "Profile incomplete"}</td>
                        <td>
                          {student.school
                            ? `${student.school}${student.grade ? ` · Grade ${student.grade}` : ""}`
                            : "—"}
                        </td>
                        <td>
                          {student.pending_request_count > 0 ? (
                            <span className="status-pill pending">
                              {student.pending_request_count} pending{" "}
                              {student.pending_request_count === 1 ? "request" : "requests"}
                            </span>
                          ) : (
                            <span className="status-pill no">No request yet</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
