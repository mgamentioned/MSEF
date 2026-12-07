import { useState } from "react";
import { acceptReschedule, declineReschedule } from "../api";
import { fmtDay, fmtRange, tzAbbr } from "../lib/time";

// Answering a request to move a meeting: pick one of the suggested times, or keep the current one.
export default function RescheduleResponse({ token, request, role, onDone }) {
  const rs = request.reschedule;
  const asker = role === "student" ? request.mentor : request.student;
  const blocked = new Set(rs.unavailable_times.map((t) => new Date(t).getTime()));
  const [time, setTime] = useState(null);
  const [link, setLink] = useState("");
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

  return (
    <div className="stack-16">
      <div className="stack-8">
        <strong>{asker.first_name} would like to move this meeting</strong>
        <p className="hint">
          Currently {fmtDay(request.scheduled_start)} · {fmtRange(request.scheduled_start)}{" "}
          {tzAbbr(request.scheduled_start)}. It stays as planned until you choose.
        </p>
        {rs.note && <p className="quote">“{rs.note}”</p>}
      </div>

      <fieldset className="stack-8 plain-fieldset">
        <legend className="caps">CHOOSE A NEW TIME</legend>
        {rs.proposed_times.map((t) => {
          const disabled = blocked.has(new Date(t).getTime());
          return (
            <label key={t} className={"time-option" + (time === t ? " on" : "") + (disabled ? " off" : "")}>
              <input
                type="radio"
                name={`move-${request.id}`}
                value={t}
                checked={time === t}
                disabled={disabled}
                onChange={() => setTime(t)}
              />
              <span>
                {fmtDay(t)} · {fmtRange(t)} {tzAbbr(t)}
              </span>
              {disabled && <small>No longer free</small>}
            </label>
          );
        })}
      </fieldset>

      {role === "mentor" && (
        <div className="stack-8">
          <label htmlFor={`move-link-${request.id}`}>New meeting link (optional)</label>
          <input
            id={`move-link-${request.id}`}
            type="url"
            placeholder="https://… (leave empty to keep the current link)"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
        </div>
      )}

      {error && <p className="error">{error}</p>}

      <div className="panel-buttons">
        <button
          type="button"
          className="secondary small"
          disabled={busy}
          onClick={() =>
            run(
              () => declineReschedule(token, request.id),
              `Kept the current time. ${asker.first_name} has been notified.`
            )
          }
        >
          Keep current time
        </button>
        <button
          type="button"
          className="small"
          disabled={busy || !time}
          onClick={() =>
            run(
              () => acceptReschedule(token, request.id, time, link.trim()),
              `Meeting moved. ${asker.first_name} has been notified.`
            )
          }
        >
          {busy ? "Working…" : "Accept new time"}
        </button>
      </div>
    </div>
  );
}
