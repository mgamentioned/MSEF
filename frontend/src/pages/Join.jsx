import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { checkInvite, joinInvite } from "../api";
import logo from "../assets/logo.png";

export default function Join() {
  const [params] = useSearchParams();
  const token = params.get("token");

  const [status, setStatus] = useState("checking"); // checking | valid | invalid | done
  const [role, setRole] = useState("");
  const [email, setEmail] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const isStudent = role === "student";

  useEffect(() => {
    if (!token) {
      setStatus("invalid");
      return;
    }
    checkInvite(token)
      .then((invite) => {
        setRole(invite.role);
        setStatus("valid");
      })
      .catch(() => setStatus("invalid"));
  }, [token]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await joinInvite(token, email.trim(), isStudent ? parentEmail.trim() : null);
      setResult(response);
      setStatus("done");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page">
      <header className="header">
        <img src={logo} alt="Massachusetts Science + Engineering Fair" />
      </header>

      <main className="main center">
        <section className="card">
          {status === "checking" && <p className="lead">Checking your invite…</p>}

          {status === "invalid" && (
            <>
              <h1>This link isn’t valid</h1>
              <p className="lead">
                The invite may have expired or already been used. Ask the person
                who invited you for a new link.
              </p>
            </>
          )}

          {status === "valid" && (
            <form className="stack-24" onSubmit={handleSubmit}>
              <div className="stack-12">
                <span className="mono muted">You’re invited</span>
                <h1>Join as a {role === "mentor" ? "coach" : role}</h1>
                <p className="lead">
                  Enter your email to create your MSEF account. You’ll log in
                  with a 6-digit code sent to this email.
                </p>
              </div>

              <div className="stack-8">
                <label htmlFor="email">{isStudent ? "Your email *" : "Email"}</label>
                <input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              {isStudent && (
                <div className="stack-8">
                  <label htmlFor="parent-email">Parent or guardian’s email *</label>
                  <input
                    id="parent-email"
                    type="email"
                    placeholder="parent@example.com"
                    value={parentEmail}
                    onChange={(e) => setParentEmail(e.target.value)}
                    required
                  />
                  <p className="hint">
                    A parent or guardian needs to approve your account before you can
                    use MSEF. We’ll email them a link to review and approve it. Please
                    use their own email address, not yours.
                  </p>
                </div>
              )}

              <div className="stack-12">
                <button type="submit" disabled={loading}>
                  {loading
                    ? "Working…"
                    : isStudent
                    ? "Ask my parent to approve"
                    : "Create account"}
                </button>
                {error && <p className="error">{error}</p>}
              </div>
            </form>
          )}

          {status === "done" && result?.needs_parent_approval && (
            <>
              <h1>Now ask your parent or guardian</h1>
              <p className="lead">
                We emailed {result.parent_email_hint} to ask for their permission. Your
                account is created as soon as they approve, and we’ll email you at {email}.
              </p>
              <p className="hint">
                Their link works for 7 days. If the email doesn’t arrive, ask them to check
                their spam folder, or send a new one.
              </p>
              <button type="button" className="secondary" onClick={() => setStatus("valid")}>
                Send a new email
              </button>
            </>
          )}

          {status === "done" && !result?.needs_parent_approval && (
            <>
              <h1>You’re all set</h1>
              <p className="lead">
                Your account is ready. Log in with {email} to get started.
              </p>
              <Link to="/" className="button-link">Go to sign in</Link>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
