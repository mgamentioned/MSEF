import { NavLink } from "react-router-dom";
import {
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  LogOut,
  Send,
  UsersRound,
} from "lucide-react";
import logo from "../assets/logo.png";

const NAV = [
  { to: "/admin", label: "Dashboard", icon: CalendarDays, end: true },
  { to: "/admin/consent", label: "Guardian consent", icon: ClipboardCheck },
  { to: "/admin/members", label: "Members", icon: UsersRound },
  { to: "/invite-links", label: "Invite links", icon: Send },
];

export default function AdminShell({ me, title, onLogout, children }) {
  const initials = me.email.slice(0, 1).toUpperCase();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img src={logo} alt="Massachusetts Science + Engineering Fair" />
        </div>

        <nav>
          <p className="side-label">ADMIN WORKSPACE</p>
          <div className="nav-list">
            {NAV.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => "nav-item" + (isActive ? " active" : "")}
              >
                <Icon size={18} strokeWidth={1.75} />
                {label}
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="side-spacer" />

        <div className="account">
          <div className="avatar-initials">{initials}</div>
          <div className="account-text">
            <div className="account-name">{me.email}</div>
            <div className="account-role">MSEF administrator</div>
          </div>
          <button className="icon-btn" onClick={onLogout} aria-label="Log out" title="Log out">
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <div className="workspace">
        <div className="workspace-bar">
          <span className="muted">MSEF admin workspace</span>
          <ChevronRight size={12} />
          <strong>{title}</strong>
        </div>
        <div className="workspace-body">{children}</div>
      </div>
    </div>
  );
}
