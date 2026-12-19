import { useEffect, useState } from "react";
import { Search, Trash2, UsersRound } from "lucide-react";
import { deleteAdminUser, listAdminUsers } from "../api";

export default function AdminUsers({ token, onUnauthorized }) {
  const [members, setMembers] = useState(null);
  const [memberToDelete, setMemberToDelete] = useState(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    listAdminUsers(token)
      .then((data) => {
        if (active) setMembers(data);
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

  const normalizedSearch = search.trim().toLowerCase();
  const filteredMembers = (members ?? []).filter((member) =>
    [member.name, member.email, member.role, member.school, member.project_title]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(normalizedSearch))
  );

  async function confirmDelete() {
    setError("");
    setDeleting(true);
    try {
      await deleteAdminUser(token, memberToDelete.id);
      setMembers((current) =>
        current.filter((member) => member.id !== memberToDelete.id)
      );
      setNotice(`${memberToDelete.name} was removed.`);
      setMemberToDelete(null);
    } catch (err) {
      if (err.status === 401) onUnauthorized();
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  if (memberToDelete) {
    return (
      <main className="admin-dashboard">
        <section className="admin-confirm-screen" aria-labelledby="remove-member-title">
          <div className="admin-confirm-icon"><Trash2 size={22} /></div>
          <p className="mono admin-eyebrow">REMOVE MEMBER</p>
          <h1 id="remove-member-title">Are you sure you want to remove {memberToDelete.name}?</h1>
          <p className="lead">
            This deactivates their {memberToDelete.role} account, removes their profile
            details, and prevents further logins. Pending requests and future meetings
            are canceled. All meeting and reschedule records stay in the system for
            administrators; other participants will see them as a former{" "}
            {memberToDelete.role}.
          </p>
          <p className="admin-confirm-warning">
            The account will no longer be accessible. Meeting history will be retained.
          </p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="admin-confirm-actions">
            <button
              type="button"
              className="secondary small"
              onClick={() => {
                setError("");
                setMemberToDelete(null);
              }}
              disabled={deleting}
            >
              Keep account
            </button>
            <button
              type="button"
              className="danger-button small"
              onClick={confirmDelete}
              disabled={deleting}
            >
              {deleting ? "Removing…" : "Yes, remove account"}
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-dashboard">
      <header className="admin-heading">
        <div>
          <p className="mono admin-eyebrow">ACCOUNT MANAGEMENT</p>
          <h1>Members</h1>
          <p className="hint">Manage student and mentor accounts.</p>
        </div>
      </header>

      {error && <p className="error admin-error" role="alert">{error}</p>}
      {notice && <p className="admin-notice" role="status">{notice}</p>}

      <section className="admin-section">
        <div className="admin-section-heading">
          <div>
            <h2>Students and mentors</h2>
            <p className="hint">Removing an account preserves its meeting history for administrators.</p>
          </div>
          <span className="admin-count">{members?.length ?? 0}</span>
        </div>
        <label className="admin-search">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Search members</span>
          <input
            type="search"
            placeholder="Search by name, email, role, or school"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        {members === null && !error && <p className="hint">Loading members…</p>}
        {members !== null && filteredMembers.length === 0 && (
          <p className="admin-empty">
            {members.length === 0 ? "No students or mentors yet." : "No members match your search."}
          </p>
        )}
        {filteredMembers.length > 0 && (
          <div className="admin-table-wrap">
            <table className="admin-table admin-members-table">
              <thead>
                <tr>
                  <th scope="col">Member</th>
                  <th scope="col">Role</th>
                  <th scope="col">Details</th>
                  <th scope="col"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {filteredMembers.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <strong>{member.name}</strong>
                      <span>{member.email}</span>
                    </td>
                    <td><span className="status-pill ok">{member.role}</span></td>
                    <td>
                      {member.role === "student"
                        ? [member.school, member.project_title].filter(Boolean).join(" · ") || "—"
                        : member.profession || "—"}
                    </td>
                    <td className="admin-member-action">
                      <button
                        type="button"
                        className="danger-link"
                        onClick={() => {
                          setNotice("");
                          setError("");
                          setMemberToDelete(member);
                        }}
                        aria-label={`Delete ${member.name}`}
                      >
                        <Trash2 size={15} /> Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {members !== null && members.length > 0 && (
          <p className="note"><UsersRound size={14} /> Only student and mentor accounts can be deleted here.</p>
        )}
      </section>
    </main>
  );
}
