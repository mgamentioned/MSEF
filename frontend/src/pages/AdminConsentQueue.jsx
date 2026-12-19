import { useEffect, useState } from "react";
import { ClipboardCheck, RefreshCw } from "lucide-react";
import { getAdminConsentQueue } from "../api";

function formatDate(value) {
  return new Date(value).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function AdminConsentQueue({ token, onUnauthorized }) {
  const [signups, setSignups] = useState(null);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    getAdminConsentQueue(token)
      .then((data) => {
        if (active) setSignups(data);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) onUnauthorized();
        setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [token, refreshKey, onUnauthorized]);

  const waiting = (signups ?? []).filter((signup) => signup.status === "pending");
  const expired = (signups ?? []).filter((signup) => signup.status === "expired");

  return (
    <main className="admin-dashboard">
      <header className="admin-heading">
        <div>
          <p className="mono admin-eyebrow">STUDENT ONBOARDING</p>
          <h1>Guardian consent</h1>
          <p className="hint">
            Track student signups waiting for a parent or guardian to respond.
          </p>
        </div>
        <button
          type="button"
          className="secondary small admin-refresh"
          onClick={() => {
            setError("");
            setRefreshKey((key) => key + 1);
          }}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </header>

      {error && <p className="error admin-error" role="alert">{error}</p>}
      {signups === null && !error && <p className="hint">Loading consent requests…</p>}

      {signups !== null && (
        <>
          <section className="admin-stats" aria-label="Guardian consent summary">
            <article className="admin-stat">
              <div className="admin-stat-icon amber"><ClipboardCheck size={19} /></div>
              <div>
                <p className="admin-stat-label">Awaiting response</p>
                <strong className="admin-stat-value">{waiting.length}</strong>
                <p className="admin-stat-detail">Approval links not yet expired</p>
              </div>
            </article>
            <article className="admin-stat">
              <div className="admin-stat-icon coral"><ClipboardCheck size={19} /></div>
              <div>
                <p className="admin-stat-label">Expired</p>
                <strong className="admin-stat-value">{expired.length}</strong>
                <p className="admin-stat-detail">Student needs to submit again</p>
              </div>
            </article>
          </section>

          <section className="admin-section">
            <div className="admin-section-heading">
              <div>
                <h2>Consent requests</h2>
                <p className="hint">
                  Approval links are emailed to guardians. Admins can monitor status here.
                </p>
              </div>
              <span className="admin-count">{signups.length}</span>
            </div>

            {signups.length === 0 ? (
              <p className="admin-empty">There are no pending guardian consent requests.</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table admin-consent-table">
                  <thead>
                    <tr>
                      <th scope="col">Student email</th>
                      <th scope="col">Parent / guardian email</th>
                      <th scope="col">Requested</th>
                      <th scope="col">Approval link expires</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {signups.map((signup) => (
                      <tr key={signup.id}>
                        <td>{signup.student_email}</td>
                        <td>{signup.parent_email}</td>
                        <td>{formatDate(signup.created_at)}</td>
                        <td>{formatDate(signup.expires_at)}</td>
                        <td>
                          {signup.status === "expired" ? (
                            <span className="status-pill no">Expired</span>
                          ) : (
                            <span className="status-pill pending">Awaiting response</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
