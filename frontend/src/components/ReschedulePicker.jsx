import { useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { getMentorSlots, proposeReschedule } from "../api";
import {
  browserTz,
  dayKey,
  dayNumber,
  fmtDay,
  fmtRange,
  fmtTime,
  fmtWeekday,
  tzAbbr,
} from "../lib/time";

const MAX_TIMES = 3;

export default function ReschedulePicker({ token, request, role, onDone, onClose }) {
  const other = role === "student" ? request.mentor : request.student;
  const [slots, setSlots] = useState(null); // null = still loading
  const [activeDay, setActiveDay] = useState(null);
  const [picked, setPicked] = useState([]);
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  function loadSlots() {
    return getMentorSlots(token, request.mentor.id)
      .then(setSlots)
      .catch(() => setSlots([]));
  }

  useEffect(() => {
    loadSlots();
  }, [request.id]);

  const days = useMemo(() => {
    const byDay = new Map();
    for (const s of slots ?? []) {
      const key = dayKey(s.start);
      if (!byDay.has(key)) byDay.set(key, { key, first: s.start, times: [] });
      byDay.get(key).times.push(s.start);
    }
    return [...byDay.values()];
  }, [slots]);

  const currentDay = days.find((d) => d.key === activeDay) ?? days[0];

  function toggle(time) {
    setError("");
    setPicked((current) => {
      if (current.includes(time)) return current.filter((t) => t !== time);
      if (current.length >= MAX_TIMES) return current;
      return [...current, time].sort();
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSending(true);
    try {
      await proposeReschedule(token, request.id, {
        times: picked,
        note: note.trim() || null,
        meeting_link: role === "mentor" && link.trim() ? link.trim() : null,
      });
      onDone(`Reschedule request sent. ${other.first_name} will choose a new time, and your meeting stays as planned until then.`);
    } catch (err) {
      setError(err.message);
      if (err.status === 400) {
        setPicked([]);
        loadSlots();
      }
      setSending(false);
    }
  }

  return (
    <form className="action-panel" onSubmit={handleSubmit}>
      <div className="stack-8">
        <strong>Suggest new times</strong>
        <p className="hint">
          Choose up to {MAX_TIMES} times. {other.first_name} picks one. Your meeting stays
          at its current time until they do.
        </p>
      </div>

      {slots === null && <p className="hint">Loading open times…</p>}
      {slots !== null && days.length === 0 && (
        <p className="hint">There are no open times in the next week to move this meeting to.</p>
      )}

      {days.length > 0 && (
        <>
          <div className="date-choices">
            {days.map((d) => (
              <button
                type="button"
                key={d.key}
                className={"date-choice" + (d.key === currentDay.key ? " on" : "")}
                onClick={() => setActiveDay(d.key)}
              >
                <span>{fmtWeekday(d.first)}</span>
                <strong>{dayNumber(d.first)}</strong>
                <small>{d.times.length} {d.times.length === 1 ? "time" : "times"}</small>
              </button>
            ))}
          </div>

          <div className="stack-8">
            <label>{fmtDay(currentDay.first)}</label>
            <div className="time-choices">
              {currentDay.times.map((t) => {
                const on = picked.includes(t);
                return (
                  <button
                    type="button"
                    key={t}
                    className={"time-slot" + (on ? " on" : "")}
                    disabled={!on && picked.length >= MAX_TIMES}
                    onClick={() => toggle(t)}
                  >
                    {on && <Check size={14} />}
                    {fmtTime(t)}
                  </button>
                );
              })}
            </div>
            <p className="hint">Times are shown in your timezone ({browserTz}).</p>
          </div>

          <div className="picked-box">
            <span className="mono muted">YOUR CHOICES ({picked.length}/{MAX_TIMES})</span>
            {picked.length === 0 ? (
              <p className="hint">No times chosen yet.</p>
            ) : (
              picked.map((t) => (
                <div className="picked-row" key={t}>
                  <span>
                    {fmtDay(t)} · {fmtRange(t)} {tzAbbr(t)}
                  </span>
                  <button type="button" className="icon-btn" aria-label="Remove this time" onClick={() => toggle(t)}>
                    <X size={14} />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="stack-8">
            <label htmlFor={`note-${request.id}`}>Add a note (optional)</label>
            <textarea
              id={`note-${request.id}`}
              maxLength={300}
              placeholder={`Let ${other.first_name} know why you’d like to move the meeting.`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {role === "mentor" && (
            <div className="stack-8">
              <label htmlFor={`newlink-${request.id}`}>New meeting link (optional)</label>
              <input
                id={`newlink-${request.id}`}
                type="url"
                placeholder="https://…"
                value={link}
                onChange={(e) => setLink(e.target.value)}
              />
              <p className="hint">Only needed if the new time uses a different link. Otherwise the current one stays.</p>
            </div>
          )}
        </>
      )}

      {error && <p className="error">{error}</p>}

      <div className="panel-buttons">
        <button type="button" className="secondary small" onClick={onClose} disabled={sending}>
          Close
        </button>
        {days.length > 0 && (
          <button type="submit" className="small" disabled={sending || picked.length === 0}>
            {sending ? "Sending…" : "Send request"}
          </button>
        )}
      </div>
    </form>
  );
}
