import { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { getMe, getMentorProfile, getProfile } from "./api";
import AdminShell from "./components/AdminShell";
import MentorShell from "./components/MentorShell";
import StudentShell from "./components/StudentShell";
import AdminDashboard from "./pages/AdminDashboard";
import AdminConsentQueue from "./pages/AdminConsentQueue";
import AdminUsers from "./pages/AdminUsers";
import Availability from "./pages/Availability";
import Invites from "./pages/Invites";
import Join from "./pages/Join";
import Login from "./pages/Login";
import Meetings from "./pages/Meetings";
import MentorDetail from "./pages/MentorDetail";
import MentorProfileForm from "./pages/MentorProfileForm";
import MentorsSelect from "./pages/MentorsSelect";
import ProfileForm from "./pages/ProfileForm";
import Requests from "./pages/Requests";
import StudentMeetings from "./pages/StudentMeetings";
import Consent from "./pages/Consent";
import TeacherStudents from "./pages/TeacherStudents";

// roles that must fill in a profile, and how to load each one
const PROFILE_LOADERS = { student: getProfile, mentor: getMentorProfile };

function Loading() {
  return (
    <div className="page">
      <main className="main center">
        <p className="lead">Loading…</p>
      </main>
    </div>
  );
}

function Home({ me, profile, onLogout }) {
  const canInvite = me.role === "admin" || me.role === "teacher";
  const hasProfile = me.role in PROFILE_LOADERS;
  return (
    <div className="page">
      <main className="main center">
        <section className="card">
          <h1>
            {profile ? `Welcome, ${profile.first_name}` : "You’re logged in"}
          </h1>
          <p className="lead">
            {me.email} · {me.role === "mentor" ? "coach" : me.role}
          </p>
          {hasProfile && (
            <Link to="/profile" className="button-link">Edit my profile</Link>
          )}
          {canInvite && (
            <Link to="/invite-links" className="button-link">Manage invite links</Link>
          )}
          {me.role === "teacher" && (
            <Link to="/teacher/students" className="button-link">View joined students</Link>
          )}
          <button className="secondary" onClick={onLogout}>Log out</button>
        </section>
      </main>
    </div>
  );
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token"));
  const [me, setMe] = useState(null);
  // undefined = still loading, null = no profile (yet, or not needed)
  const [profile, setProfile] = useState(undefined);

  function handleLoggedIn(newToken) {
    localStorage.setItem("token", newToken);
    setToken(newToken);
  }

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    setToken(null);
    setMe(null);
    setProfile(undefined);
  }, []);

  useEffect(() => {
    if (!token) return;
    getMe(token)
      .then(setMe)
      .catch((err) => {
        if (err.status === 401) logout(); // token expired or invalid
      });
  }, [token, logout]);

  useEffect(() => {
    if (!me) return;
    const load = PROFILE_LOADERS[me.role];
    if (!load) {
      setProfile(null); // admins and teachers have no profile
      return;
    }
    load(token)
      .then(setProfile)
      .catch((err) => {
        if (err.status === 404) setProfile(null);
        else if (err.status === 401) logout();
      });
  }, [me, token, logout]);

  const ready = Boolean(token && me && profile !== undefined);
  const hasProfileRole = ready && me.role in PROFILE_LOADERS;
  const needsProfile = hasProfileRole && profile === null;

  const isMentor = ready && me.role === "mentor";
  const isAdmin = ready && me.role === "admin";
  const inShell = (title, content) => (
    <MentorShell me={me} profile={profile} title={title} onLogout={logout}>
      {content}
    </MentorShell>
  );

  const isStudent = ready && me.role === "student";
  const inStudentShell = (content) => (
    <StudentShell onLogout={logout}>{content}</StudentShell>
  );
  const inAdminShell = (title, content) => (
    <AdminShell me={me} title={title} onLogout={logout}>
      {content}
    </AdminShell>
  );

  let home;
  if (!token) home = <Login onLoggedIn={handleLoggedIn} />;
  else if (!ready) home = <Loading />;
  else if (needsProfile) home = <Navigate to="/profile" replace />;
  else if (isMentor) home = inShell("Meetings", <Meetings token={token} />);
  else if (isStudent) home = inStudentShell(<StudentMeetings token={token} />);
  else if (isAdmin) home = <Navigate to="/admin" replace />;
  else home = <Home me={me} profile={profile} onLogout={logout} />;

  let adminPage;
  if (!token) adminPage = <Navigate to="/" replace />;
  else if (!ready) adminPage = <Loading />;
  else if (me.role !== "admin") adminPage = <Navigate to="/" replace />;
  else {
    adminPage = inAdminShell(
      "Dashboard",
      <AdminDashboard token={token} onUnauthorized={logout} />
    );
  }

  let adminUsersPage;
  if (!token) adminUsersPage = <Navigate to="/" replace />;
  else if (!ready) adminUsersPage = <Loading />;
  else if (me.role !== "admin") adminUsersPage = <Navigate to="/" replace />;
  else {
    adminUsersPage = inAdminShell(
      "Members",
      <AdminUsers token={token} onUnauthorized={logout} />
    );
  }

  let adminConsentPage;
  if (!token) adminConsentPage = <Navigate to="/" replace />;
  else if (!ready) adminConsentPage = <Loading />;
  else if (me.role !== "admin") adminConsentPage = <Navigate to="/" replace />;
  else {
    adminConsentPage = inAdminShell(
      "Guardian consent",
      <AdminConsentQueue token={token} onUnauthorized={logout} />
    );
  }

  let teacherStudentsPage;
  if (!token) teacherStudentsPage = <Navigate to="/" replace />;
  else if (!ready) teacherStudentsPage = <Loading />;
  else if (me.role !== "teacher") teacherStudentsPage = <Navigate to="/" replace />;
  else {
    teacherStudentsPage = (
      <TeacherStudents token={token} onUnauthorized={logout} />
    );
  }

  let profilePage;
  if (!token) profilePage = <Navigate to="/" replace />;
  else if (!ready) profilePage = <Loading />;
  else if (!hasProfileRole) profilePage = <Navigate to="/" replace />;
  else if (me.role === "mentor") {
    const form = (
      <MentorProfileForm token={token} me={me} profile={profile} onSaved={setProfile} />
    );
    // first-time setup has no sidebar; editing later does
    profilePage = profile ? inShell("My profile", form) : form;
  } else {
    const form = (
      <ProfileForm token={token} me={me} profile={profile} onSaved={setProfile} />
    );
    // first-time setup has no navigation; editing later does
    profilePage = profile ? inStudentShell(form) : form;
  }

  let availabilityPage;
  if (!token) availabilityPage = <Navigate to="/" replace />;
  else if (!ready) availabilityPage = <Loading />;
  else if (me.role !== "mentor") availabilityPage = <Navigate to="/" replace />;
  else availabilityPage = inShell("Availability", <Availability token={token} me={me} />);

  let requestsPage;
  if (!token) requestsPage = <Navigate to="/" replace />;
  else if (!ready) requestsPage = <Loading />;
  else if (me.role !== "mentor") requestsPage = <Navigate to="/" replace />;
  else requestsPage = inShell("Student requests", <Requests token={token} />);

  // pages only students can see
  const studentOnly = (content) => {
    if (!token) return <Navigate to="/" replace />;
    if (!ready) return <Loading />;
    if (me.role !== "student") return <Navigate to="/" replace />;
    if (needsProfile) return <Navigate to="/profile" replace />;
    return inStudentShell(content);
  };

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/admin" element={adminPage} />
        <Route path="/admin/consent" element={adminConsentPage} />
        <Route path="/admin/members" element={adminUsersPage} />
        <Route path="/join" element={<Join />} />
        <Route path="/teacher/students" element={teacherStudentsPage} />
        <Route
          path="/invite-links"
          element={token ? <Invites token={token} me={me} /> : <Navigate to="/" />}
        />
        <Route path="/profile" element={profilePage} />
        <Route path="/availability" element={availabilityPage} />
        <Route path="/requests" element={requestsPage} />
        <Route path="/find-mentors" element={studentOnly(<MentorsSelect token={token} />)} />
        <Route path="/find-mentors/:id" element={studentOnly(<MentorDetail token={token} />)} />
        <Route path="*" element={home} />
        <Route path="/consent" element={<Consent />} />
      </Routes>
    </BrowserRouter>
  );
}
