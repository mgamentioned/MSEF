import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { approveConsent, declineConsent, getConsent } from "../api";
import logo from "../assets/logo.png";

// This wording is a starting point. MSEF should review it and change anything that
// doesn't match its own policies. If it changes, change CONSENT_VERSION in app/consent.py too.
const ABOUT =
  "The Massachusetts Science + Engineering Fair (MSEF) connects high school students with adult volunteer mentors who help with their science fair projects.";
const STUDENT_CAN = [
  "Create a profile with their name, school, grade, and science fair project details.",
  "Browse mentor profiles and request 30-minute video meetings.",
  "Join those meetings by video, using a link the mentor provides.",
  "There is no direct messaging between students and mentors on this platform.",
];
const DATA_KEPT =
  "Your student’s name, school, grade, email address, and science fair project details, plus a record of their meeting requests and meetings.";
const WHO_SEES =
  "Mentors can see the name, school, grade, and project details of students who ask to meet them. Mentors do not see student email addresses until a match has been approved. MSEF staff who run the program can also see this information.";

const CLOSED = {
  approved: "This request has already been approved. Thank you!",
  declined: "This request was declined, so no account was created.",
  expired: "This link has expired. Ask your student to fill in the sign-up form again, and we’ll send a new email.",
  replaced: "A newer approval email was sent for this student. Please use the latest email in your inbox.",
};

export default function Consent() {
  const [params] = useSearchParams();
  const token = params.get("token");

  const [info, setInfo] = useState(null); // null = still loading
  const [missing, setMissing] = useState(!token);
  const [name, setName] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState(null);

  useEffect(() => {
    if (!token) return;
    getConsent(token)
      .then(setInfo)
      .catch(() => setMissing(true));
  }, [token]);

  async function run(action) {
    setBusy(true);
    setError("");
    try {
      setOutcome(await action());
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  let body;
  if (missing) {
    body = (
      <>
        <h1>This link isn’t valid</h1>
        <p className="lead">
          The link may be incomplete or mistyped. Please open the link from the email
          exactly as it was sent.
        </p>
      </>
    );
  } else if (!info) {
    body = <p className="lead">Loading…</p>;
  } else if (outcome) {
    body = (
      <>
        <h1>{outcome.status === "approved" ? "Thank you" : "All done"}</h1>
        <p className="lead">{outcome.message}</p>
        {outcome.status === "approved" && (
          <p className="hint">
            We’ve emailed your student, who can now log in. You’ll also get a short
            confirmation at this address.
          </p>
        )}
      </>
    );
  } else if (info.status !== "pending") {
    body = (
      <>
        <h1>Parent or guardian approval</h1>
        <p className="lead">{CLOSED[info.status] ?? "This request is no longer open."}</p>
      </>
    );
  } else {
    body = (
      <>
        <div className="stack-12">
          <span className="mono muted">Parent or guardian approval</span>
          <h1>Permission for {info.student_email}</h1>
          <p className="lead">
            {info.student_email} was invited by a teacher to join MSEF. An account is only
            created if you approve.
          </p>
        </div>

        <div className="stack-12">
          <strong>What is MSEF?</strong>
          <p className="hint">{ABOUT}</p>
        </div>

        <div className="stack-8">
          <strong>What your student can do</strong>
          <ul className="consent-list">
            {STUDENT_CAN.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>

        <div className="stack-8">
          <strong>What information is kept</strong>
          <p className="hint">{DATA_KEPT}</p>
        </div>

        <div className="stack-8">
          <strong>Who can see it</strong>
          <p className="hint">{WHO_SEES}</p>
        </div>

        <div className="stack-12 consent-form">
          <div className="stack-8">
            <label htmlFor="parent-name">Your full name *</label>
            <input
              id="parent-name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <label className="check-row">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            <span>
              I am the parent or legal guardian of {info.student_email}, and I give permission
              for them to use MSEF as described above.
            </span>
          </label>
          {error && <p className="error">{error}</p>}
          <div className="stack-8">
            <button
              type="button"
              disabled={busy || name.trim().length < 2 || !confirmed}
              onClick={() => run(() => approveConsent(token, name.trim(), confirmed))}
            >
              {busy ? "Working…" : "Approve account"}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => run(() => declineConsent(token))}
            >
              No, don’t create an account
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="page">
      <header className="header">
        <img src={logo} alt="Massachusetts Science + Engineering Fair" />
      </header>
      <main className="main center">
        <section className="card wide stack-24">{body}</section>
      </main>
    </div>
  );
}
