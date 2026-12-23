import { useEffect, useState } from "react";
import { Search, Trash2, UsersRound } from "lucide-react";
import { deleteAdminUser, listAdminUsers } from "../api";

const displayRole = (role) => (role === "mentor" ? "coach" : role);

export default function AdminUsers({ token, onUnauthorized }) {
  const [members, setMembers] = useState(null);
  const [memberToDelete, setMemberToDelete] = useState(null);
  const [adminConfirmEmail, setAdminConfirmEmail] = useState("");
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
    [
      member.name,
      member.email,
      displayRole(member.role),
      member.school,
      member.project_title,
    ]
      .filter(Boolean)
      .some((value) => value.toLowerCase().includes(normalizedSearch))
  );
  const removingAdmin = memberToDelete?.role === "admin";
  const adminEmailConfirmed =
    !removingAdmin ||
    adminConfirmEmail.trim().toLowerCase() === memberToDelete.email.toLowerCase();

  async function confirmDelete() {
    setError("");
    setDeleting(true);
    try {
      await deleteAdminUser(token, memberToDelete.id);
      if (removingAdmin) {
        setMembers((current) =>
          current.map((member) =>
            member.id === memberToDelete.id
              ? { ...member, is_active: false }
              : member
          )
        );
        setNotice(`Admin access for ${memberToDelete.email} was revoked.`);
      } else {
        setMembers((current) =>
          current.filter((member) => member.id !== memberToDelete.id)
        );
        setNotice(`${memberToDelete.name} was removed.`);
      }
      setMemberToDelete(null);
      setAdminConfirmEmail("");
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
          <p className="mono admin-eyebrow">
            {removingAdmin ? "REVOKE ADMIN ACCESS" : "REMOVE MEMBER"}
          </p>
          <h1 id="remove-member-title">
            {removingAdmin
              ? `Revoke admin access for ${memberToDelete.email}?`
              : `Are you sure you want to remove ${memberToDelete.name}?`}
          </h1>
          {removingAdmin ? (
            <>
              <p className="lead">
                Their account will be deactivated, preventing future logins. Their
                email and account history stay visible to admins; unused invite links
                they created will be disabled.
              </p>
              <p className="admin-confirm-warning">
                You can’t revoke your own access or deactivate the last active admin.
              </p>
              <label className="admin-confirm-email">
                Type {memberToDelete.email} to confirm.
                <input
                  type="email"
                  autoComplete="off"
                  value={adminConfirmEmail}
                  onChange={(event) => setAdminConfirmEmail(event.target.value)}
                />
              </label>
            </>
          ) : (
            <>
              <p className="lead">
                This deactivates their {displayRole(memberToDelete.role)} account,
                removes their profile details, and prevents further logins. Pending
                requests and future meetings are canceled. All meeting and reschedule
                records stay in the system for administrators; other participants will
                see them as a former{" "}
                {displayRole(memberToDelete.role)}.
              </p>
              <p className="admin-confirm-warning">
                The account will no longer be accessible. Meeting history will be retained.
              </p>
            </>
          )}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="admin-confirm-actions">
            <button
              type="button"
              className="secondary small"
              onClick={() => {
                setError("");
                setMemberToDelete(null);
                setAdminConfirmEmail("");
              }}
              disabled={deleting}
            >
              Keep account
            </button>
            <button
              type="button"
              className="danger-button small"
              onClick={confirmDelete}
              disabled={deleting || !adminEmailConfirmed}
            >
              {deleting
                ? "Removing…"
                : removingAdmin
                  ? "Revoke admin access"
                  : "Yes, remove account"}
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
          <p className="hint">Manage student, coach, and admin accounts.</p>
        </div>
      </header>

      {error && <p className="error admin-error" role="alert">{error}</p>}
      {notice && <p className="admin-notice" role="status">{notice}</p>}

      <section className="admin-section">
        <div className="admin-section-heading">
          <div>
            <h2>Students, coaches, and admins</h2>
            <p className="hint">
              Admins who lose access remain listed for accountability.
            </p>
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
            {members.length === 0 ? "No active accounts yet." : "No members match your search."}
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
                      <strong>
                        {member.role === "admin" ? member.email : member.name}
                      </strong>
                      {member.role !== "admin" && <span>{member.email}</span>}
                    </td>
                    <td>
                      <span className="status-pill ok">
                        {displayRole(member.role)}
                      </span>
                      {member.role === "admin" && !member.is_active && (
                        <span className="status-pill no">Deactivated</span>
                      )}
                    </td>
                    <td>
                      {member.role === "student"
                        ? [member.school, member.project_title].filter(Boolean).join(" · ") || "—"
                        : member.role === "mentor"
                          ? member.profession || "—"
                          : member.is_self
                            ? "Your admin account"
                            : "Administrator account"}
                    </td>
                    <td className="admin-member-action">
                      {member.role === "admin" && !member.is_active ? (
                        <span className="hint">Inactive</span>
                      ) : member.role === "admin" ? (
                        member.is_self ? (
                          <span className="hint">You</span>
                        ) : (
                          <button
                            type="button"
                            className="danger-link"
                            onClick={() => {
                              setNotice("");
                              setError("");
                              setAdminConfirmEmail("");
                              setMemberToDelete(member);
                            }}
                            aria-label={`Revoke admin access for ${member.email}`}
                          >
                            <Trash2 size={15} /> Revoke access
                          </button>
                        )
                      ) : (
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
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {members !== null && members.length > 0 && (
          <p className="note">
            <UsersRound size={14} /> Another admin can revoke access. The last active
            admin cannot be deactivated, and deactivated admins remain listed.
          </p>
        )}
      </section>
    </main>
  );
}
