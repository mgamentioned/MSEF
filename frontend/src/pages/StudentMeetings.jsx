import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Check, Clock3, User, Video } from "lucide-react";
import { cancelRequest, listMyRequests, photoSrc } from "../api";
import DateTile from "../components/DateTile";
import MeetingActions from "../components/MeetingActions";
import { SESSION_MINUTES, fmtDay, fmtRange, isPast, timeAgo, tzAbbr } from "../lib/time";

function MentorAvatar({ mentor }) {
  return (
    <div className="mini-photo">
      {mentor?.photo_url ? (
        <img src={photoSrc(mentor.photo_url)} alt="" />
      ) : (
        <User size={24} strokeWidth={1.5} />
      )}
    </div>
  );
}

// takes back a request that is still waiting for the mentor
function WithdrawButton({ token, request, onDone }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function withdraw() {
    setBusy(true);
    setError("");
    try {
      await cancelRequest(token, request.id, "");
      onDone(`Request to ${request.mentor.first_name} withdrawn.`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button type="button" className="secondary small" onClick={() => setConfirming(true)}>
        Withdraw request
      </button>
    );
  }
  return (
    <div className="stack-8 align-end">
      <span className="hint">Withdraw this request?</span>
      <div className="actions-row">
        <button type="button" className="secondary small" disabled={busy} onClick={() => setConfirming(false)}>
          Keep it
        </button>
        <button type="button" className="small" disabled={busy} onClick={withdraw}>
          {busy ? "Working…" : "Yes, withdraw"}
        </button>
      </div>
      {error && <span className="error">{error}</span>}
    </div>
  );
}

export default function StudentMeetings({ token }) {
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
  const pending = (requests ?? []).filter((r) => r.status === "pending");
  const declined = (requests ?? []).filter((r) => r.status === "declined").slice(0, 5);
  // confirmed meetings that were cancelled (not requests that were only withdrawn)
  const cancelled = (requests ?? [])
    .filter((r) => r.status === "cancelled" && r.scheduled_start)
    .sort((a, b) => new Date(b.cancelled_at) - new Date(a.cancelled_at))
    .slice(0, 5);
  const nothing = upcoming.length === 0 && pending.length === 0;

  return (
    <>
      <div className="dir-intro">
        <div className="stack-12">
          <h1 className="dir-title">Meetings</h1>
          <p className="dir-desc">
            Your conversations with mentors, from your first question to judging day.
          </p>
        </div>
      </div>

      <div className="dir">
        {notice && (
          <div className="notice-bar">
            <Check size={18} />
            <span>{notice}</span>
          </div>
        )}
        {error && <p className="error">{error}</p>}
        {requests === null && !error && <p className="hint">Loading…</p>}

        {requests !== null && nothing && (
          <div className="empty-card">
            <div className="empty-icon">
              <CalendarDays size={22} strokeWidth={1.75} />
            </div>
            <div className="stack-8">
              <strong>No meetings yet</strong>
              <p className="hint">
                Browse mentor profiles to find someone who shares your curiosity, then
                request a time.
              </p>
            </div>
            <Link to="/find-mentors" className="button-link inline-button">
              Explore mentors
            </Link>
          </div>
        )}

        {upcoming.length > 0 && (
          <section className="stack-16">
            <h2 className="mono-h">Upcoming meetings</h2>
            {upcoming.map((r) => (
              <article className="meeting-card" key={r.id}>
                <div className="meeting-main">
                  <DateTile iso={r.scheduled_start} />
                  <div className="meeting-info">
                    <div className="meeting-who">
                      <MentorAvatar mentor={r.mentor} />
                      <div className="stack-4">
                        <strong>Meeting with {r.mentor.first_name} {r.mentor.last_name}</strong>
                        <span className="hint">{r.mentor.profession}</span>
                      </div>
                    </div>
                    <p className="meeting-when">
                      {fmtDay(r.scheduled_start)} · {fmtRange(r.scheduled_start)} {tzAbbr(r.scheduled_start)}
                    </p>
                    {r.student && (
                      <p className="hint">Your project: {r.student.project_title}</p>
                    )}
                  </div>
                  <span className="status-pill ok"><Check size={14} /> Confirmed</span>
                </div>
                <div className="meeting-foot">
                  <span className="hint inline-icon">
                    <Video size={16} /> {SESSION_MINUTES} minutes · video meeting
                  </span>
                  <a className="button-link inline-button" href={r.meeting_link} target="_blank" rel="noopener noreferrer">
                    Join meeting
                  </a>
                </div>
                <MeetingActions token={token} request={r} role="student" onDone={done} />
              </article>
            ))}
            <p className="hint">We’ll email you a reminder the day before each meeting.</p>
          </section>
        )}

        {pending.length > 0 && (
          <section className="stack-16">
            <div className="stack-8">
              <h2 className="mono-h">Pending requests</h2>
              <p className="hint">
                Mentors reply by email. Nothing is booked until a mentor accepts.
              </p>
            </div>
            {pending.map((r) => (
              <article className="meeting-card" key={r.id}>
                <div className="meeting-main">
                  <MentorAvatar mentor={r.mentor} />
                  <div className="meeting-info">
                    <strong>Request to {r.mentor.first_name} {r.mentor.last_name}</strong>
                    <p className="hint">Times you suggested:</p>
                    <ul className="time-list">
                      {r.proposed_times.map((t) => (
                        <li key={t}>
                          {fmtDay(t)} · {fmtRange(t)} {tzAbbr(t)}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="stack-8 align-end">
                    <span className="status-pill pending"><Clock3 size={14} /> Waiting for {r.mentor.first_name}</span>
                    <span className="hint">{timeAgo(r.created_at)}</span>
                    <WithdrawButton token={token} request={r} onDone={done} />
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}

        {cancelled.length > 0 && (
          <section className="stack-16">
            <h2 className="mono-h">Cancelled meetings</h2>
            {cancelled.map((r) => (
              <article className="meeting-card" key={r.id}>
                <div className="meeting-main">
                  <MentorAvatar mentor={r.mentor} />
                  <div className="meeting-info">
                    <strong>
                      Your meeting with {r.mentor.first_name} on {fmtDay(r.scheduled_start)} was
                      cancelled{" "}
                      {r.cancelled_by === "student"
                        ? "by you"
                        : r.cancelled_by === "admin"
                          ? "by an administrator"
                          : `by ${r.mentor.first_name}`}
                    </strong>
                    {r.cancel_reason && <p className="quote">“{r.cancel_reason}”</p>}
                  </div>
                  {r.mentor.profession !== "Account removed" && (
                    <Link to={`/find-mentors/${r.mentor.id}`} className="button-link inline-button">
                      Find a new time
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </section>
        )}

        {declined.length > 0 && (
          <section className="stack-16">
            <h2 className="mono-h">Not this time</h2>
            {declined.map((r) => (
              <article className="meeting-card" key={r.id}>
                <div className="meeting-main">
                  <MentorAvatar mentor={r.mentor} />
                  <div className="meeting-info">
                    <strong>{r.mentor.first_name} couldn’t meet at the times you suggested</strong>
                    <p className="hint">That’s no reflection on your project. You can try other times.</p>
                  </div>
                  {r.mentor.profession !== "Account removed" && (
                    <Link to={`/find-mentors/${r.mentor.id}`} className="button-link inline-button">
                      Try other times
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </>
  );
}
