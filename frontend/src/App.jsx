import { useEffect, useState } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes } from "react-router-dom";
import { getMe, getMentorProfile, getProfile } from "./api";
import MentorShell from "./components/MentorShell";
import StudentShell from "./components/StudentShell";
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
            {me.email} · {me.role}
          </p>
          {hasProfile && (
            <Link to="/profile" className="button-link">Edit my profile</Link>
          )}
          {canInvite && (
            <Link to="/invites" className="button-link">Manage invite links</Link>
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

  function logout() {
    localStorage.removeItem("token");
    setToken(null);
    setMe(null);
    setProfile(undefined);
  }

  useEffect(() => {
    if (!token) return;
    getMe(token)
      .then(setMe)
      .catch((err) => {
        if (err.status === 401) logout(); // token expired or invalid
      });
  }, [token]);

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
  }, [me]);

  const ready = Boolean(token && me && profile !== undefined);
  const hasProfileRole = ready && me.role in PROFILE_LOADERS;
  const needsProfile = hasProfileRole && profile === null;

  const isMentor = ready && me.role === "mentor";
  const inShell = (title, content) => (
    <MentorShell me={me} profile={profile} title={title} onLogout={logout}>
      {content}
    </MentorShell>
  );

  const isStudent = ready && me.role === "student";
  const inStudentShell = (content) => (
    <StudentShell onLogout={logout}>{content}</StudentShell>
  );

  let home;
  if (!token) home = <Login onLoggedIn={handleLoggedIn} />;
  else if (!ready) home = <Loading />;
  else if (needsProfile) home = <Navigate to="/profile" replace />;
  else if (isMentor) home = inShell("Meetings", <Meetings token={token} />);
  else if (isStudent) home = inStudentShell(<StudentMeetings token={token} />);
  else home = <Home me={me} profile={profile} onLogout={logout} />;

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
        <Route path="/join" element={<Join />} />
        <Route
          path="/invites"
          element={token ? <Invites token={token} me={me} /> : <Navigate to="/" />}
        />
        <Route path="/profile" element={profilePage} />
        <Route path="/availability" element={availabilityPage} />
        <Route path="/requests" element={requestsPage} />
        <Route path="/mentors" element={studentOnly(<MentorsSelect token={token} />)} />
        <Route path="/mentors/:id" element={studentOnly(<MentorDetail token={token} />)} />
        <Route path="*" element={home} />
        <Route path="/consent" element={<Consent />} />
      </Routes>
    </BrowserRouter>
  );
}
