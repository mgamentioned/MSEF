import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Check, Info } from "lucide-react";
import { acceptRequest, declineRequest, listMyRequests } from "../api";
import RescheduleResponse from "../components/RescheduleResponse";
import { SUPPORT_LABELS } from "../lib/labels";
import { SESSION_MINUTES, browserTz, fmtRange, fmtShortDay, isPast, timeAgo, tzAbbr } from "../lib/time";

const initials = (s) => (s.first_name[0] + s.last_name[0]).toUpperCase();

function RequestCard({ request, token, onDone }) {
  const s = request.student;
  const [time, setTime] = useState(null);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmingDecline, setConfirmingDecline] = useState(false);

  const blocked = new Set(request.unavailable_times.map((t) => new Date(t).getTime()));
  const needs = (s.support_needs ?? []).map((v) => SUPPORT_LABELS[v] ?? v);
  const canAccept = time && link.trim() && !busy;

  async function run(action, message) {
    setBusy(true);
    setError("");
    try {
      await action();
      onDone(message);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <article className="request-card">
      <div className="req-head">
        <div className="avatar-sm">{initials(s)}</div>
        <div className="stack-4 grow">
          <strong>{s.first_name} {s.last_name}</strong>
          <span className="hint">Grade {s.grade} · {s.school}</span>
        </div>
        <div className="stack-4 align-end">
          <span className="status-pill pending">Pending review</span>
          <span className="hint">{timeAgo(request.created_at)}</span>
        </div>
      </div>

      <div className="stack-8">
        <span className="caps">PROJECT · {s.project_title}</span>
        {needs.length > 0 && <strong className="small-text">Looking for: {needs.join(", ")}</strong>}
        <p className="quote">“{request.project_context}”</p>
      </div>

      <fieldset className="stack-8 plain-fieldset">
        <legend className="caps">CHOOSE A TIME · {SESSION_MINUTES} MINUTES</legend>
        {request.proposed_times.map((t) => {
          const disabled = blocked.has(new Date(t).getTime());
          return (
            <label key={t} className={"time-option" + (time === t ? " on" : "") + (disabled ? " off" : "")}>
              <input
                type="radio"
                name={`time-${request.id}`}
                value={t}
                checked={time === t}
                disabled={disabled}
                onChange={() => setTime(t)}
              />
              <span>
                {fmtShortDay(t)} · {fmtRange(t)} {tzAbbr(t)}
              </span>
              {disabled && <small>Already booked or passed</small>}
            </label>
          );
        })}
      </fieldset>

      <div className="stack-8">
        <label htmlFor={`link-${request.id}`}>Video meeting link</label>
        <input
          id={`link-${request.id}`}
          type="url"
          placeholder="https://… (Zoom, Google Meet, Microsoft Teams, or any platform you like)"
          value={link}
          onChange={(e) => setLink(e.target.value)}
        />
        <p className="hint">We’ll email this link to {s.first_name} when you accept.</p>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="req-actions">
        {confirmingDecline ? (
          <>
            <span className="hint grow">Decline this request? {s.first_name} will be told by email.</span>
            <button type="button" className="secondary small" disabled={busy} onClick={() => setConfirmingDecline(false)}>
              Keep it
            </button>
            <button
              type="button"
              className="secondary small"
              disabled={busy}
              onClick={() => run(() => declineRequest(token, request.id), `Declined. ${s.first_name} has been notified.`)}
            >
              Yes, decline
            </button>
          </>
        ) : (
          <>
            <span className="grow" />
            <button type="button" className="secondary small" disabled={busy} onClick={() => setConfirmingDecline(true)}>
              Decline
            </button>
            <button
              type="button"
              className="small with-icon"
              disabled={!canAccept}
              onClick={() =>
                run(
                  () => acceptRequest(token, request.id, time, link.trim()),
                  `Accepted. ${s.first_name} will get an email with the time and your meeting link.`
                )
              }
            >
              <Check size={14} /> {busy ? "Working…" : "Accept"}
            </button>
          </>
        )}
      </div>
    </article>
  );
}

// a student asking to move a meeting that is already confirmed
function RescheduleCard({ request, token, onDone }) {
  const s = request.student;
  return (
    <article className="request-card">
      <div className="req-head">
        <div className="avatar-sm">{initials(s)}</div>
        <div className="stack-4 grow">
          <strong>{s.first_name} {s.last_name}</strong>
          <span className="hint">Grade {s.grade} · {s.school}</span>
        </div>
        <div className="stack-4 align-end">
          <span className="status-pill pending">Reschedule requested</span>
          <span className="hint">{timeAgo(request.reschedule.created_at)}</span>
        </div>
      </div>
      <span className="caps">PROJECT · {s.project_title}</span>
      <RescheduleResponse token={token} request={request} role="mentor" onDone={onDone} />
    </article>
  );
}

const handledAt = (r) => r.cancelled_at ?? r.responded_at ?? r.created_at;

export default function Requests({ token }) {
  const [requests, setRequests] = useState(null); // null = still loading
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState("review");

  function load() {
    return listMyRequests(token)
      .then(setRequests)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    load();
  }, [token]);

  const pending = (requests ?? []).filter((r) => r.status === "pending");
  const moves = (requests ?? []).filter(
    (r) => r.status === "accepted" && r.reschedule?.proposed_by === "student" && !isPast(r.scheduled_start)
  );
  const reviewCount = pending.length + moves.length;
  const handled = (requests ?? [])
    .filter((r) => r.status !== "pending")
    .sort((a, b) => new Date(handledAt(b)) - new Date(handledAt(a)))
    .slice(0, 20);

  function done(message) {
    setNotice(message);
    load();
  }

  return (
    <div className="requests-page">
      <div className="stack-8">
        <h1>Student Requests</h1>
        <p className="hint">Review mentoring questions and help students find the right next step.</p>
      </div>

      {notice && (
        <div className="notice-bar">
          <Check size={18} />
          <span>{notice}</span>
        </div>
      )}
      {error && <p className="error">{error}</p>}

      <div className="queue-nav">
        <div className="view-switch">
          <button type="button" className={tab === "review" ? "on" : ""} onClick={() => setTab("review")}>
            Needs review ({reviewCount})
          </button>
          <button type="button" className={tab === "handled" ? "on" : ""} onClick={() => setTab("handled")}>
            Recently handled ({handled.length})
          </button>
        </div>
        <span className="hint">All times shown in {browserTz}</span>
      </div>

      <div className="requests-layout">
        <div className="stack-16">
          {requests === null && !error && <p className="hint">Loading…</p>}

          {tab === "review" && requests !== null && (
            <>
              <h2 className="mono-h">Needs your review</h2>
              {reviewCount === 0 ? (
                <div className="empty-card">
                  <div className="stack-8">
                    <strong>You’re all caught up</strong>
                    <p className="hint">New student requests will appear here, and we’ll email you when one arrives.</p>
                  </div>
                </div>
              ) : (
                <>
                  {moves.map((r) => (
                    <RescheduleCard key={`move-${r.id}`} request={r} token={token} onDone={done} />
                  ))}
                  {pending.map((r) => (
                    <RequestCard key={r.id} request={r} token={token} onDone={done} />
                  ))}
                </>
              )}
            </>
          )}

          {tab === "handled" && requests !== null && (
            <>
              <h2 className="mono-h">Recently handled</h2>
              {handled.length === 0 ? (
                <p className="hint">Requests you accept, decline, or cancel will be listed here.</p>
              ) : (
                <div className="handled-list">
                  {handled.map((r) => (
                    <div className="handled-row" key={r.id}>
                      <div className="stack-4 grow">
                        <strong>{r.student.first_name} {r.student.last_name}</strong>
                        <span className="hint">
                          Grade {r.student.grade} · {r.student.project_title}
                        </span>
                      </div>
                      <span className="hint when">
                        {r.status === "accepted" &&
                          `${fmtShortDay(r.scheduled_start)} · ${fmtRange(r.scheduled_start)} ${tzAbbr(r.scheduled_start)}`}
                        {r.status === "declined" && "No meeting scheduled"}
                        {r.status === "cancelled" &&
                          (r.cancelled_by === "mentor" ? "Cancelled by you" : "Cancelled by the student")}
                      </span>
                      <span
                        className={
                          "status-pill " +
                          (r.status === "accepted" ? "ok" : "no")
                        }
                      >
                        {r.status === "accepted" ? "Accepted" : r.status === "cancelled" ? "Cancelled" : "Declined"}
                      </span>
                      <span className="hint">{fmtShortDay(handledAt(r))}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <aside className="stack-16">
          <div className="guidance">
            <h2 className="mono-h small-h">A helpful next step</h2>
            <p className="hint">Every response helps a student plan their science fair journey.</p>
            <div className="stack-4">
              <strong className="small-text">Accept</strong>
              <p className="hint">
                Choose one of the times the student suggested and add your video meeting
                link. They’ll get an email with the time and link.
              </p>
            </div>
            <div className="stack-4">
              <strong className="small-text">Decline</strong>
              <p className="hint">
                If none of the times work, decline. The student is told kindly and can try
                other times.
              </p>
            </div>
            <div className="stack-4">
              <strong className="small-text">Reschedule requests</strong>
              <p className="hint">
                If a student needs to move a confirmed meeting, their current time stays
                until you choose a new one or keep it.
              </p>
            </div>
          </div>
          <div className="stack-8 side-note">
            <p className="hint inline-icon top">
              <Info size={14} /> Students suggest up to 3 times. A pending request doesn’t hold
              your time, so you may see two requests for the same slot.
            </p>
            <p className="hint inline-icon top">
              <Bell size={14} /> You’re emailed when a request arrives. Check your availability
              any time:
            </p>
            <Link to="/availability" className="button-link inline-button secondary-link">
              Edit availability
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
