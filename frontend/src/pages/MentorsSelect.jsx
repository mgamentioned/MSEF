import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, Search, User } from "lucide-react";
import { listMentors, photoSrc } from "../api";
import { EXPERTISE_LABELS, INTEREST_LABELS, tagsFor } from "../lib/labels";

function MentorCard({ mentor }) {
  const tags = tagsFor(mentor.interests, INTEREST_LABELS, mentor.other_interests);
  return (
    <article className="mentor-card">
      <div className="mentor-photo">
        {mentor.photo_url ? (
          <img src={photoSrc(mentor.photo_url)} alt={`${mentor.first_name}, mentor`} />
        ) : (
          <>
            <div className="placeholder-circle">
              <User size={32} strokeWidth={1.5} />
            </div>
            <span>No photo available</span>
          </>
        )}
      </div>
      <div className="mentor-body">
        <div>
          <h2 className="mentor-name">{mentor.first_name}</h2>
          <p className="mentor-job">{mentor.profession}</p>
        </div>
        {tags.length > 0 && (
          <div className="tags">
            {tags.map((t) => (
              <span className="tag" key={t}>{t}</span>
            ))}
          </div>
        )}
        <div className="excerpt">
          <span className="excerpt-label">GET TO KNOW ME</span>
          <p>{mentor.bio}</p>
        </div>
        <Link to={`/find-mentors/${mentor.id}`} className="view-btn">
          View profile
          <ArrowRight size={18} />
        </Link>
      </div>
    </article>
  );
}

export default function Mentors({ token }) {
  const [mentors, setMentors] = useState(null); // null = still loading
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [interest, setInterest] = useState("");

  useEffect(() => {
    listMentors(token)
      .then(setMentors)
      .catch((err) => setError(err.message));
  }, [token]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (mentors ?? []).filter((m) => {
      if (interest && !m.interests.includes(interest)) return false;
      if (!needle) return true;
      const haystack = [
        m.first_name,
        m.last_name,
        m.profession,
        m.organization,
        m.bio,
        m.other_expertise,
        m.other_interests,
        ...m.interests.map((i) => INTEREST_LABELS[i]),
        ...m.expertise.map((e) => EXPERTISE_LABELS[e]),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [mentors, q, interest]);

  const total = mentors?.length ?? 0;
  const filtering = q.trim() !== "" || interest !== "";

  return (
    <>
      <div className="dir-intro">
        <div className="stack-12">
          <div className="eyebrow-row mono muted">CURIOSITY GROWS WITH CONNECTION</div>
          <h1 className="dir-title">Mentor profiles</h1>
          <p className="dir-desc">
            Meet scientists, engineers, and educators who can help your science
            fair ideas take shape. Explore their interests and stories to find a
            mentor who shares your curiosity.
          </p>
        </div>

        <div className="filters">
          <div className="stack-8 grow">
            <label htmlFor="search">Search mentors</label>
            <div className="search-input">
              <Search size={20} />
              <input
                id="search"
                placeholder="Search by name, profession, or keyword"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          </div>
          <div className="stack-8 interest-filter">
            <label htmlFor="interest">STEM interest</label>
            <div className="select-wrap">
              <select id="interest" value={interest} onChange={(e) => setInterest(e.target.value)}>
                <option value="">All interests</option>
                {Object.entries(INTEREST_LABELS)
                  .filter(([value]) => value !== "other")
                  .map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
              </select>
              <ChevronDown size={18} />
            </div>
          </div>
        </div>
      </div>

      <div className="dir">
        {error && <p className="error">{error}</p>}
        {mentors === null && !error && <p className="hint">Loading mentors…</p>}

        {mentors !== null && (
          <>
            <div className="dir-summary">
              <span className="mono">
                {visible.length} {visible.length === 1 ? "MENTOR" : "MENTORS"} TO EXPLORE
              </span>
              <span className="muted">Every project stage is welcome.</span>
            </div>

            {visible.length === 0 ? (
              <p className="hint">
                {total === 0
                  ? "No mentors have joined yet. Check back soon."
                  : "No mentors match your search. Try a different keyword or interest."}
              </p>
            ) : (
              <div className="mentor-grid">
                {visible.map((m) => (
                  <MentorCard key={m.id} mentor={m} />
                ))}
              </div>
            )}

            {visible.length > 0 && (
              <p className="dir-end">
                {filtering
                  ? `Showing ${visible.length} of ${total} mentors.`
                  : `You’re viewing all ${total} ${total === 1 ? "mentor" : "mentors"}. Your next discovery could start with a conversation.`}
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}
