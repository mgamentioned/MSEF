import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Check, Clock3, User, Video } from "lucide-react";
import { listMyRequests, photoSrc } from "../api";
import DateTile from "../components/DateTile";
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

export default function StudentMeetings({ token }) {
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
  const pending = (requests ?? []).filter((r) => r.status === "pending");
  const declined = (requests ?? []).filter((r) => r.status === "declined").slice(0, 5);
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
            <Link to="/mentors" className="button-link inline-button">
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
              </article>
            ))}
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
                  <div className="stack-4 align-end">
                    <span className="status-pill pending"><Clock3 size={14} /> Waiting for {r.mentor.first_name}</span>
                    <span className="hint">{timeAgo(r.created_at)}</span>
                  </div>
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
                  <Link to={`/mentors/${r.mentor.id}`} className="button-link inline-button">
                    Try other times
                  </Link>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>
    </>
  );
}
