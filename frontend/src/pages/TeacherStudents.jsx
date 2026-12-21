import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listMyJoinedStudents } from "../api";

function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function TeacherStudents({ token, onUnauthorized }) {
  const [students, setStudents] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    listMyJoinedStudents(token)
      .then((data) => {
        if (active) setStudents(data);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401) onUnauthorized();
        setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [token, onUnauthorized]);

  return (
    <div className="page">
      <main className="main center">
        <section className="card wide">
          <div className="stack-12">
            <Link to="/" className="hint">← Back</Link>
            <h1>Students who joined</h1>
            <p className="lead">
              Students who created accounts using one of your class invite links.
            </p>
          </div>

          {error && <p className="error" role="alert">{error}</p>}
          {students === null && !error && <p className="hint">Loading students…</p>}
          {students?.length === 0 && (
            <div className="stack-12">
              <p className="hint">
                No students have joined through your invite links yet.
              </p>
              <Link to="/invite-links" className="button-link">
                Manage invite links
              </Link>
            </div>
          )}
          {students?.length > 0 && (
            <div className="stack-12">
              <p className="hint">{students.length} student{students.length === 1 ? "" : "s"}</p>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th scope="col">Student email</th>
                      <th scope="col">Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((student) => (
                      <tr key={student.id}>
                        <td>{student.email}</td>
                        <td>{formatDate(student.joined_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <Link to="/invite-links" className="hint">Manage invite links</Link>
        </section>
      </main>
    </div>
  );
}
