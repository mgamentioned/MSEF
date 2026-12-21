const API =
  import.meta.env.VITE_API_URL ??
  (import.meta.env.DEV ? "http://127.0.0.1:8000" : window.location.origin);

async function request(path, { method = "GET", body, form, token } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      ...(body && { "Content-Type": "application/json" }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data?.detail;
    const error = new Error(
      typeof detail === "string" ? detail : "Please check what you entered."
    );
    error.status = res.status;
    throw error;
  }
  return data;
}

// login
export const requestCode = (email) =>
  request("/auth/request-code", { method: "POST", body: { email } });

export const verifyCode = (email, code) =>
  request("/auth/verify", { method: "POST", body: { email, code } });

export const getMe = (token) => request("/auth/me", { token });

// admin dashboard
export const getAdminDashboard = (token) => request("/admin/dashboard", { token });
export const getAdminConsentQueue = (token) =>
  request("/admin/consent-queue", { token });
export const getAdminMeetingHistory = (token, limit, offset) =>
  request(`/admin/meeting-history?limit=${limit}&offset=${offset}`, { token });
export const listAdminUsers = (token) => request("/admin/users", { token });
export const deleteAdminUser = (token, userId) =>
  request(`/admin/users/${userId}`, { method: "DELETE", token });

// invites
export const listInvites = (token) => request("/invites", { token });
export const listMyJoinedStudents = (token) =>
  request("/invites/students", { token });

export const createInvite = (token, body) =>
  request("/invites", { method: "POST", body, token });

export const checkInvite = (inviteToken) =>
  request(`/invites/check/${encodeURIComponent(inviteToken)}`);

export const joinWithInvite = (inviteToken, email) =>
  request("/invites/join", {
    method: "POST",
    body: { token: inviteToken, email },
  });

// student profile
export const getProfile = (token) => request("/profile/me", { token });

export const saveProfile = (token, body) =>
  request("/profile/me", { method: "PUT", body, token });

// mentor profile
export const getMentorProfile = (token) => request("/mentor-profile/me", { token });

export const saveMentorProfile = (token, body) =>
  request("/mentor-profile/me", { method: "PUT", body, token });

// mentor photo
export const photoSrc = (path) => (path ? API + path : null);

export const getMentorPhoto = (token) =>
  request("/mentor-profile/me/photo", { token });

export const uploadMentorPhoto = (token, file) => {
  const form = new FormData();
  form.append("file", file);
  return request("/mentor-profile/me/photo", { method: "PUT", form, token });
};

export const deleteMentorPhoto = (token) =>
  request("/mentor-profile/me/photo", { method: "DELETE", token });

// student mentor directory
export const listMentors = (token) =>
  request("/mentor-profile/mentors", { token });

export const getMentor = (token, mentorId) =>
  request(`/mentor-profile/mentors/${mentorId}`, { token });

// mentor availability
export const getAvailability = (token) => request("/availability/me", { token });

export const saveAvailability = (token, body) =>
  request("/availability/me", { method: "PUT", body, token });

export const getMentorSlots = (token, mentorId) =>
  request(`/availability/mentors/${mentorId}/slots`, { token });

// meeting requests
export const listMyRequests = (token) => request("/meeting-requests/mine", { token });

export const createRequest = (token, body) =>
  request("/meeting-requests", { method: "POST", body, token });

export const acceptRequest = (token, id, time, meetingLink) =>
  request(`/meeting-requests/${id}/accept`, {
    method: "POST",
    body: { time, meeting_link: meetingLink },
    token,
  });

export const declineRequest = (token, id) =>
  request(`/meeting-requests/${id}/decline`, { method: "POST", token });

// cancelling and rescheduling
export const cancelRequest = (token, id, reason) =>
  request(`/meeting-requests/${id}/cancel`, {
    method: "POST",
    body: { reason: reason || null },
    token,
  });

export const proposeReschedule = (token, id, body) =>
  request(`/meeting-requests/${id}/reschedule`, { method: "POST", body, token });

export const acceptReschedule = (token, id, time, meetingLink) =>
  request(`/meeting-requests/${id}/reschedule/accept`, {
    method: "POST",
    body: { time, meeting_link: meetingLink || null },
    token,
  });

export const declineReschedule = (token, id) =>
  request(`/meeting-requests/${id}/reschedule/decline`, { method: "POST", token });

export const withdrawReschedule = (token, id) =>
  request(`/meeting-requests/${id}/reschedule/withdraw`, { method: "POST", token });

// parent approval
export const joinInvite = (inviteToken, email, parentEmail) =>
  request("/invites/join", {
    method: "POST",
    body: { token: inviteToken, email, parent_email: parentEmail || null },
  });

export const getConsent = (consentToken) =>
  request(`/signups/consent/${encodeURIComponent(consentToken)}`);

export const approveConsent = (consentToken, parentName, confirmed) =>
  request(`/signups/consent/${encodeURIComponent(consentToken)}/approve`, {
    method: "POST",
    body: { parent_name: parentName, confirmed },
  });

export const declineConsent = (consentToken) =>
  request(`/signups/consent/${encodeURIComponent(consentToken)}/decline`, { method: "POST" });
