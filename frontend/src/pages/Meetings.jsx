import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Check, Inbox, Info, Video } from "lucide-react";
import { listMyRequests } from "../api";
import DateTile from "../components/DateTile";
import MeetingActions from "../components/MeetingActions";
import { SESSION_MINUTES, fmtDay, fmtRange, isPast, tzAbbr } from "../lib/time";

export default function Meetings({ token }) {
  const [requests, setRequests] = useState(null); // null = still loading
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function load() {
    return listMyRequests(token)
      .then(setRequests)
      .catch((err) => setError(err.message));
  }

  useEffect(() => {
    load();
  }, [token]);

  function done(message) {
    setNotice(message);
    load();
  }

  const upcoming = (requests ?? [])
    .filter((r) => r.status === "accepted" && !isPast(r.scheduled_start))
    .sort((a, b) => new Date(a.scheduled_start) - new Date(b.scheduled_start));
  const cancelled = (requests ?? [])
    .filter((r) => r.status === "cancelled" && r.scheduled_start)
    .sort((a, b) => new Date(b.cancelled_at) - new Date(a.cancelled_at))
    .slice(0, 5);
  // new requests, plus students asking to move a confirmed meeting
  const waitingCount =
    (requests ?? []).filter((r) => r.status === "pending").length +
    upcoming.filter((r) => r.reschedule?.proposed_by === "student").length;

  return (
    <div className="meetings">
      <div className="stack-8">
        <h1>Meetings</h1>
        <p className="hint">
          Your science fair mentoring sessions, from the first conversation to
          judging day.
        </p>
      </div>

      {notice && (
        <div className="notice-bar">
          <Check size={18} />
          <span>{notice}</span>
        </div>
      )}

      {waitingCount > 0 && (
        <Link to="/requests" className="notice-bar link-bar">
          <Inbox size={18} />
          <span>
            <strong>
              {waitingCount} student {waitingCount === 1 ? "request is" : "requests are"} waiting for you.
            </strong>{" "}
            Review them and reply.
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
            <MeetingActions token={token} request={r} role="mentor" onDone={done} />
          </article>
        ))}
      </section>

      {cancelled.length > 0 && (
        <section className="stack-12">
          <h2 className="mono-h">Cancelled meetings</h2>
          {cancelled.map((r) => (
            <article className="meeting-card" key={r.id}>
              <div className="meeting-main">
                <div className="meeting-info">
                  <strong>
                    {r.student.first_name} {r.student.last_name} · {fmtDay(r.scheduled_start)}
                  </strong>
                  <span className="hint">
                    Cancelled{" "}
                    {r.cancelled_by === "mentor"
                      ? "by you"
                      : r.cancelled_by === "admin"
                        ? "by an administrator"
                        : "by the student"}
                  </span>
                  {r.cancel_reason && <p className="quote">“{r.cancel_reason}”</p>}
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      <p className="note">
        <Info size={14} />
        Students are told by email when you accept, decline, cancel, or reschedule. We also
        email you both a reminder the day before each meeting.
      </p>
    </div>
  );
}
