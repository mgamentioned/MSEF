import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Check, Inbox, Info, Video } from "lucide-react";
import { listMyRequests } from "../api";
import DateTile from "../components/DateTile";
import { SESSION_MINUTES, fmtDay, fmtRange, isPast, tzAbbr } from "../lib/time";

export default function Meetings({ token }) {
  const [requests, setRequests] = useState(null); // null = still loading
  const [error, setError] = useState("");

  useEffect(() => {
    listMyRequests(token)
      .then(setRequests)
      .catch((err) => setError(err.message));
  }, [token]);

  const upcoming = (requests ?? [])
    .filter((r) => r.status === "accepted" && !isPast(r.scheduled_start))
    .sort((a, b) => new Date(a.scheduled_start) - new Date(b.scheduled_start));
  const pendingCount = (requests ?? []).filter((r) => r.status === "pending").length;

  return (
    <div className="meetings">
      <div className="stack-8">
        <h1>Meetings</h1>
        <p className="hint">
          Your science fair mentoring sessions, from the first conversation to
          judging day.
        </p>
      </div>

      {pendingCount > 0 && (
        <Link to="/requests" className="notice-bar link-bar">
          <Inbox size={18} />
          <span>
            <strong>
              {pendingCount} student {pendingCount === 1 ? "request is" : "requests are"} waiting for you.
            </strong>{" "}
            Choose a time and add your meeting link.
          </span>
          <span className="notice-action">Review requests</span>
        </Link>
      )}

      <section className="stack-12">
        <h2 className="mono-h">Upcoming meetings</h2>
        {error && <p className="error">{error}</p>}
        {requests === null && !error && <p className="hint">Loading…</p>}

        {requests !== null && upcoming.length === 0 && (
          <div className="empty-card">
            <div className="empty-icon">
              <CalendarDays size={22} strokeWidth={1.75} />
            </div>
            <div className="stack-8">
              <strong>No upcoming meetings yet</strong>
              <p className="hint">
                When you accept a student’s request, the meeting will appear here.
                Make sure your availability is up to date so students can find a time.
              </p>
            </div>
            <Link to="/availability" className="button-link inline-button">
              Set your availability
            </Link>
          </div>
        )}

        {upcoming.map((r) => (
          <article className="meeting-card" key={r.id}>
            <div className="meeting-main">
              <DateTile iso={r.scheduled_start} />
              <div className="meeting-info">
                <strong>
                  {r.student.first_name} {r.student.last_name}
                </strong>
                <span className="hint">
                  Grade {r.student.grade} · {r.student.school}
                </span>
                <p className="meeting-when">
                  {fmtDay(r.scheduled_start)} · {fmtRange(r.scheduled_start)} {tzAbbr(r.scheduled_start)}
                </p>
                <p className="hint">Project: {r.student.project_title}</p>
              </div>
              <span className="status-pill ok"><Check size={14} /> Confirmed</span>
            </div>
            <div className="meeting-foot">
              <span className="hint inline-icon">
                <Video size={16} /> {SESSION_MINUTES} minutes · video meeting
              </span>
              <a className="button-link inline-button" href={r.meeting_link} target="_blank" rel="noopener noreferrer">
                Open meeting link
              </a>
            </div>
          </article>
        ))}
      </section>

      <p className="note">
        <Info size={14} />
        Students are told by email when you accept or decline a request.
      </p>
    </div>
  );
}
