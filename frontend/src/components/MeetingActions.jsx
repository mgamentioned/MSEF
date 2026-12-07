import { useState } from "react";
import { Link } from "react-router-dom";
import { Inbox } from "lucide-react";
import { cancelRequest, withdrawReschedule } from "../api";
import { fmtDay, fmtRange, tzAbbr } from "../lib/time";
import ReschedulePicker from "./ReschedulePicker";
import RescheduleResponse from "./RescheduleResponse";

// cancelling this close to the start gets a warning
const LATE_CANCEL_MINUTES = 60;

// The Reschedule and Cancel controls under a confirmed meeting, for either person.
export default function MeetingActions({ token, request, role, onDone }) {
  const other = role === "student" ? request.mentor : request.student;
  const minutesAway = Math.ceil((new Date(request.scheduled_start).getTime() - Date.now()) / 60000);
  const late = minutesAway < LATE_CANCEL_MINUTES;
  const rs = request.reschedule;
  const [mode, setMode] = useState(null); // null, "reschedule" or "cancel"
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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

  // once a meeting has started it can't be changed
  if (minutesAway <= 0) {
    return (
      <div className="meeting-actions">
        <p className="hint">This meeting is under way, so it can’t be changed now.</p>
      </div>
    );
  }

  // I asked to move this meeting and I'm waiting for an answer
  if (rs && rs.proposed_by === role) {
    return (
      <div className="meeting-actions">
        <div className="action-panel">
          <strong>You asked to reschedule</strong>
          <p className="hint">
            Waiting for {other.first_name}. The meeting stays at its current time until they choose.
          </p>
          <ul className="time-list">
            {rs.proposed_times.map((t) => (
              <li key={t}>
                {fmtDay(t)} · {fmtRange(t)} {tzAbbr(t)}
              </li>
            ))}
          </ul>
          {error && <p className="error">{error}</p>}
          <div className="panel-buttons">
            <button
              type="button"
              className="secondary small"
              disabled={busy}
              onClick={() =>
                run(() => withdrawReschedule(token, request.id), "Reschedule request withdrawn.")
              }
            >
              Withdraw request
            </button>
          </div>
        </div>
      </div>
    );
  }

  // the other person asked to move it
  if (rs) {
    if (role === "student") {
      return (
        <div className="meeting-actions">
          <div className="action-panel">
            <RescheduleResponse token={token} request={request} role={role} onDone={onDone} />
          </div>
        </div>
      );
    }
    return (
      <div className="meeting-actions">
        <Link to="/requests" className="notice-bar link-bar">
          <Inbox size={18} />
          <span>
            <strong>{other.first_name} asked to reschedule this meeting.</strong> It stays as
            planned until you reply.
          </span>
          <span className="notice-action">Review request</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="meeting-actions">
      {mode === null && (
        <div className="actions-row">
          <button type="button" className="secondary small" onClick={() => setMode("reschedule")}>
            Reschedule
          </button>
          <button type="button" className="secondary small" onClick={() => setMode("cancel")}>
            Cancel meeting
          </button>
        </div>
      )}

      {mode === "reschedule" && (
        <ReschedulePicker
          token={token}
          request={request}
          role={role}
          onDone={onDone}
          onClose={() => setMode(null)}
        />
      )}

      {mode === "cancel" && (
        <div className="action-panel">
          <strong>Cancel this meeting?</strong>
          {late && (
            <div className="warning-box" role="alert">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <div className="stack-4">
                <strong>
                  This meeting starts in {minutesAway} {minutesAway === 1 ? "minute" : "minutes"}.
                </strong>
                <span>
                  Cancelling this close to the start leaves {other.first_name} almost no
                  notice. Please only cancel now if you truly can’t make it.
                </span>
              </div>
            </div>
          )}
          <p className="hint">{other.first_name} will be emailed right away, and this time will open up again.</p>
          <div className="stack-8">
            <label htmlFor={`reason-${request.id}`}>Add a message (optional)</label>
            <textarea
              id={`reason-${request.id}`}
              maxLength={300}
              placeholder={`Let ${other.first_name} know why.`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          {error && <p className="error">{error}</p>}
          <div className="panel-buttons">
            <button type="button" className="secondary small" disabled={busy} onClick={() => setMode(null)}>
              Keep meeting
            </button>
            <button
              type="button"
              className="small"
              disabled={busy}
              onClick={() =>
                run(
                  () => cancelRequest(token, request.id, reason.trim()),
                  `Meeting cancelled. ${other.first_name} has been notified.`
                )
              }
            >
              {busy ? "Cancelling…" : late ? "Cancel anyway" : "Cancel meeting"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
