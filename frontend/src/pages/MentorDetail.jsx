import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, Clock3, User, Video, X } from "lucide-react";
import { createRequest, getMentor, getMentorSlots, listMyRequests, photoSrc } from "../api";
import { EXPERTISE_LABELS, INTEREST_LABELS, tagsFor } from "../lib/labels";
import {
  SESSION_MINUTES,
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

export default function MentorDetail({ token }) {
  const { id } = useParams();
  const [mentor, setMentor] = useState(null);
  const [slots, setSlots] = useState([]);
  const [existing, setExisting] = useState(undefined); // a pending request with this mentor
  const [error, setError] = useState("");

  const [activeDay, setActiveDay] = useState(null);
  const [picked, setPicked] = useState([]);
  const [context, setContext] = useState("");
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState("");
  const [sent, setSent] = useState(false);

  function loadSlots() {
    return getMentorSlots(token, id).then(setSlots).catch(() => {});
  }

  useEffect(() => {
    setMentor(null);
    setError("");
    setPicked([]);
    setSent(false);
    getMentor(token, id)
      .then(setMentor)
      .catch((err) =>
        setError(err.status === 404 ? "We couldn’t find that mentor." : err.message)
      );
    loadSlots();
    listMyRequests(token)
      .then((list) =>
        setExisting(list.find((r) => r.status === "pending" && r.mentor?.id === Number(id)) ?? null)
      )
      .catch(() => setExisting(null));
  }, [token, id]);

  const days = useMemo(() => {
    const byDay = new Map();
    for (const s of slots) {
      const key = dayKey(s.start);
      if (!byDay.has(key)) byDay.set(key, { key, first: s.start, times: [] });
      byDay.get(key).times.push(s.start);
    }
    return [...byDay.values()];
  }, [slots]);

  const currentDay = days.find((d) => d.key === activeDay) ?? days[0];

  function toggle(time) {
    setFormError("");
    setPicked((current) => {
      if (current.includes(time)) return current.filter((t) => t !== time);
      if (current.length >= MAX_TIMES) return current;
      return [...current, time].sort();
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError("");
    setSending(true);
    try {
      await createRequest(token, {
        mentor_id: Number(id),
        times: picked,
        project_context: context,
        timezone: browserTz,
      });
      setSent(true);
    } catch (err) {
      setFormError(err.message);
      if (err.status === 400) {
        // a time was taken while the student was choosing, so start fresh
        setPicked([]);
        loadSlots();
      }
    } finally {
      setSending(false);
    }
  }

  const back = (
    <Link to="/find-mentors" className="back-link">
      <ArrowLeft size={18} />
      Back to mentor profiles
    </Link>
  );

  if (error) {
    return (
      <div className="detail">
        {back}
        <p className="hint">{error}</p>
      </div>
    );
  }
  if (!mentor) {
    return (
      <div className="detail">
        {back}
        <p className="hint">Loading…</p>
      </div>
    );
  }

  const interests = tagsFor(mentor.interests, INTEREST_LABELS, mentor.other_interests);
  const expertise = tagsFor(mentor.expertise, EXPERTISE_LABELS, mentor.other_expertise);

  let request;
  if (sent) {
    request = (
      <>
        <div className="success-icon"><Check size={22} /></div>
        <h2 className="mono-h">Request sent</h2>
        <p className="hint">
          {mentor.first_name} will choose one of your times and email you a meeting
          link. You can follow your request on the Meetings page.
        </p>
        <Link to="/" className="button-link">Go to my meetings</Link>
      </>
    );
  } else if (existing) {
    request = (
      <>
        <h2 className="mono-h">Request sent</h2>
        <p className="hint">
          You’ve already asked {mentor.first_name} to meet. We’ll email you as soon as
          they reply.
        </p>
        <Link to="/" className="button-link">See my requests</Link>
      </>
    );
  } else if (existing === undefined) {
    request = <p className="hint">Loading…</p>;
  } else if (days.length === 0) {
    request = (
      <>
        <h2 className="mono-h">Request a meeting</h2>
        <p className="hint">
          {mentor.first_name} has no open times in the next week. Check back soon.
        </p>
      </>
    );
  } else {
    request = (
      <form className="stack-24" onSubmit={handleSubmit}>
        <div className="stack-12">
          <h2 className="mono-h">Request a meeting</h2>
          <p className="hint">
            Choose up to {MAX_TIMES} times that work for you. {mentor.first_name} will
            pick one and email you a meeting link.
          </p>
          <div className="session-info">
            <span><Clock3 size={16} /> {SESSION_MINUTES} minutes</span>
            <span><Video size={16} /> Video meeting</span>
          </div>
        </div>

        <div className="stack-8">
          <label>Pick a day</label>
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
        </div>

        <div className="stack-8">
          <label>Pick up to {MAX_TIMES} times on {fmtDay(currentDay.first)}</label>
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
            <p className="hint">No times chosen yet. You can choose times on different days.</p>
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
          <label htmlFor="context">What would you like to talk about? *</label>
          <textarea
            id="context"
            placeholder="e.g., I’m testing how light affects plant growth and would love feedback on my experiment design."
            value={context}
            onChange={(e) => setContext(e.target.value)}
            maxLength={1000}
            required
          />
          <p className="hint">Share your question or where you’re stuck. Please leave out private personal information.</p>
        </div>

        <div className="stack-12">
          <button type="submit" disabled={sending || picked.length === 0 || !context.trim()}>
            {sending ? "Sending…" : "Request meeting"}
          </button>
          {formError && <p className="error">{formError}</p>}
          <p className="hint">
            You can have one request waiting with each mentor. Nothing is confirmed
            until {mentor.first_name} accepts.
          </p>
        </div>
      </form>
    );
  }

  return (
    <div className="detail">
      {back}

      <section className="detail-top">
        <div className="detail-photo">
          {mentor.photo_url ? (
            <img src={photoSrc(mentor.photo_url)} alt={`${mentor.first_name} ${mentor.last_name}`} />
          ) : (
            <>
              <div className="placeholder-circle">
                <User size={32} strokeWidth={1.5} />
              </div>
              <span>No photo available</span>
            </>
          )}
        </div>
        <div className="stack-12">
          <div className="eyebrow-row mono muted">MENTOR PROFILE</div>
          <h1 className="dir-title">{mentor.first_name} {mentor.last_name}</h1>
          <p className="mentor-job big">
            {mentor.profession}
            {mentor.organization ? ` · ${mentor.organization}` : ""}
          </p>
          {interests.length > 0 && (
            <div className="tags">
              {interests.map((t) => (
                <span className="tag" key={t}>{t}</span>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="detail-grid">
        <div className="stack-24">
          <section className="panel stack-12">
            <h2 className="mono-h">About {mentor.first_name}</h2>
            <p className="prewrap">{mentor.bio}</p>
          </section>

          <section className="panel stack-12">
            <h2 className="mono-h">Professional background</h2>
            <p className="prewrap">
              {mentor.profession}
              {mentor.organization ? ` at ${mentor.organization}` : ""}
            </p>
            {expertise.length > 0 && (
              <div className="stack-8">
                <strong className="small-text">Areas of expertise</strong>
                <div className="tags">
                  {expertise.map((t) => (
                    <span className="tag" key={t}>{t}</span>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        <aside className="panel stack-12">{request}</aside>
      </div>
    </div>
  );
}
