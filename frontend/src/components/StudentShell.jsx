import { NavLink } from "react-router-dom";
import logo from "../assets/logo.png";

const linkClass = ({ isActive }) => "student-link" + (isActive ? " active" : "");

export default function StudentShell({ onLogout, children }) {
  return (
    <div className="student-shell">
      <header className="student-nav">
        <img src={logo} alt="Massachusetts Science + Engineering Fair" />
        <div className="student-nav-right">
          <span className="mono muted">Student workspace</span>
          <nav className="student-nav-links">
            <NavLink to="/profile" className={linkClass}>Profile</NavLink>
            <NavLink to="/" end className={linkClass}>Meetings</NavLink>
            <NavLink to="/find-mentors" className={linkClass}>Mentor profiles</NavLink>
          </nav>
          <button type="button" className="link inline" onClick={onLogout}>Log out</button>
        </div>
      </header>

      <div className="student-body">{children}</div>

      <footer className="footer">
        <span>Massachusetts Science + Engineering Fair</span>
        <span>Inspiring inquiry. Supporting discovery.</span>
      </footer>
    </div>
  );
}
