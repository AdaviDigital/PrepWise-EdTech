/* ==========================================================
   PrepWise — API Client
   Talks to the PrepWise backend (see /backend in the full-stack
   delivery, or https://github.com/your-org/prepwise-backend).

   Change API_BASE_URL below to point at your deployed backend.
   Everything else in the site degrades gracefully to its built-in
   offline/demo behaviour if the API is unreachable or the user
   isn't logged in — see js/script.js for the fallback logic.
   ========================================================== */
(function (global) {
  "use strict";

  // 🔧 CONFIGURE THIS for your deployment (e.g. "https://api.prepwise.ng/api/v1")
  const API_BASE_URL = (global.PREPWISE_API_BASE_URL || "http://localhost:4000/api/v1");

  const ACCESS_TOKEN_KEY = "prepwise_access_token";
  const USER_KEY = "prepwise_user";

  /* ---------------- Token / session storage ---------------- */

  function getToken() {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  }
  function setToken(token) {
    if (token) localStorage.setItem(ACCESS_TOKEN_KEY, token);
    else localStorage.removeItem(ACCESS_TOKEN_KEY);
  }
  function getUser() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || "null");
    } catch {
      return null;
    }
  }
  function setUser(user) {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  }
  function isLoggedIn() {
    return !!getToken();
  }
  function clearSession() {
    setToken(null);
    setUser(null);
  }

  /* ---------------- Core request helper ---------------- */

  let refreshInFlight = null;

  /**
   * Performs a fetch against the API, attaching the access token if present.
   * On a 401, attempts exactly one silent token refresh (via the httpOnly
   * refresh cookie) before retrying once. Always resolves to
   * { ok, status, data } — never throws for HTTP-level errors, so callers
   * can handle failures without try/catch boilerplate.
   */
  async function request(path, { method = "GET", body, headers = {}, auth = true, isForm = false } = {}) {
    const doFetch = async () => {
      const finalHeaders = Object.assign({}, headers);
      if (!isForm) finalHeaders["Content-Type"] = "application/json";
      if (auth && getToken()) finalHeaders["Authorization"] = "Bearer " + getToken();

      let res;
      try {
        res = await fetch(API_BASE_URL + path, {
          method,
          headers: finalHeaders,
          credentials: "include",
          body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
        });
      } catch (networkErr) {
        return { ok: false, status: 0, data: { success: false, message: "Could not reach the PrepWise API. Is the backend running?" } };
      }

      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      return { ok: res.ok, status: res.status, data };
    };

    let result = await doFetch();

    // One silent refresh-and-retry on 401 (expired access token)
    if (result.status === 401 && auth && getToken()) {
      if (!refreshInFlight) {
        refreshInFlight = request("/auth/refresh", { method: "POST", auth: false }).finally(() => {
          refreshInFlight = null;
        });
      }
      const refreshed = await refreshInFlight;
      if (refreshed.ok && refreshed.data?.data?.accessToken) {
        setToken(refreshed.data.data.accessToken);
        result = await doFetch();
      } else {
        clearSession();
      }
    }

    return result;
  }

  const get = (path, opts) => request(path, Object.assign({ method: "GET" }, opts));
  const post = (path, body, opts) => request(path, Object.assign({ method: "POST", body }, opts));
  const patch = (path, body, opts) => request(path, Object.assign({ method: "PATCH", body }, opts));
  const del = (path, opts) => request(path, Object.assign({ method: "DELETE" }, opts));

  /* ---------------- Domain-specific helpers ---------------- */

  const Auth = {
    async register(payload) {
      const r = await post("/auth/register", payload, { auth: false });
      if (r.ok) {
        setToken(r.data.data.accessToken);
        setUser(r.data.data.user);
      }
      return r;
    },
    async login(payload) {
      const r = await post("/auth/login", payload, { auth: false });
      if (r.ok && r.data?.data?.accessToken) {
        setToken(r.data.data.accessToken);
        setUser(r.data.data.user);
      }
      return r;
    },
    async logout() {
      await post("/auth/logout", {}, { auth: false });
      clearSession();
    },
    async me() {
      const r = await get("/auth/me");
      if (r.ok) setUser(r.data.data);
      return r;
    },
    forgotPassword: (email) => post("/auth/forgot-password", { email }, { auth: false }),
    resetPassword: (token, newPassword) => post("/auth/reset-password", { token, newPassword }, { auth: false }),
  };

  const AI = {
    chat: (prompt, history) => post("/ai/chat", { prompt, history }),
    homeworkHelp: (formData) => post("/ai/homework-help", formData, { isForm: true }),
    essayCheck: (essay, examBody) => post("/ai/essay-check", { essay, examBody }),
    flashcards: (topic, count) => post("/ai/flashcards", { topic, count }),
    noteSummary: (text, title) => post("/ai/note-summary", { text, title }),
    studyPlan: (payload) => post("/ai/study-plan", payload),
    examPredictor: (examBody) => get("/ai/exam-predictor/" + encodeURIComponent(examBody)),
  };

  const Exams = {
    list: (params) => get("/exams" + toQuery(params)),
    get: (id) => get("/exams/" + id),
    start: (id) => post("/exams/" + id + "/start", {}),
    answer: (attemptId, payload) => post(`/exams/attempts/${attemptId}/answer`, payload),
    submit: (attemptId) => post(`/exams/attempts/${attemptId}/submit`, {}),
    review: (attemptId) => get(`/exams/attempts/${attemptId}/review`),
    myAttempts: () => get("/exams/attempts/me"),
    leaderboard: (examId) => get(`/exams/leaderboard/${examId}`),
  };

  const Questions = {
    search: (params) => get("/questions" + toQuery(params)),
    answer: (id, selectedAnswer) => post(`/questions/${id}/answer`, { selectedAnswer }),
    aiGenerate: (payload) => post("/questions/ai-generate", payload),
  };

  const Subjects = { list: (level) => get("/subjects" + toQuery({ level })) };

  const Library = {
    list: (params) => get("/library" + toQuery(params)),
    download: (id) => post(`/library/${id}/download`, {}),
  };

  const Videos = { list: (params) => get("/videos" + toQuery(params)) };

  const Notes = {
    list: () => get("/notes"),
    create: (payload) => post("/notes", payload),
    decks: () => get("/notes/flashcard-decks"),
  };

  const StudyPlans = {
    list: () => get("/study-plans"),
    addTask: (planId, payload) => post(`/study-plans/${planId}/tasks`, payload),
    updateTask: (taskId, payload) => patch(`/study-plans/tasks/${taskId}`, payload),
  };

  const Gamification = {
    me: () => get("/gamification/me"),
    leaderboard: (params) => get("/gamification/leaderboard" + toQuery(params)),
    checkin: () => post("/gamification/checkin", {}),
  };

  const Community = {
    posts: (params) => get("/community/posts" + toQuery(params)),
    groups: () => get("/community/groups"),
  };

  const Blog = {
    list: (params) => get("/blog" + toQuery(params)),
    get: (slug) => get("/blog/" + slug),
  };

  const Billing = {
    plans: () => get("/billing/plans", { auth: false }),
    checkout: (payload) => post("/billing/checkout", payload),
    verify: (payload) => post("/billing/verify", payload),
    subscription: () => get("/billing/subscription"),
    history: () => get("/billing/history"),
  };

  const Support = {
    createPublic: (payload) => post("/support/public", payload, { auth: false }),
  };

  const Schools = {
    dashboard: (id) => get(`/schools/${id}/dashboard`),
  };

  const Teachers = {
    myStudents: () => get("/teachers/me/students"),
    myAnalytics: () => get("/teachers/me/analytics"),
    myAssignments: () => get("/teachers/me/assignments"),
  };

  const Parents = {
    children: () => get("/users/me/children"),
    childOverview: (studentId) => get(`/parents/children/${studentId}/overview`),
  };

  const Users = {
    profile: () => get("/users/me/profile"),
    updateProfile: (payload) => patch("/users/me/profile", payload),
  };

  function toQuery(params) {
    if (!params) return "";
    const usable = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "");
    if (usable.length === 0) return "";
    return "?" + new URLSearchParams(usable).toString();
  }

  global.PrepWiseAPI = {
    API_BASE_URL,
    request, get, post, patch, delete: del,
    getToken, setToken, getUser, setUser, isLoggedIn, clearSession,
    Auth, AI, Exams, Questions, Subjects, Library, Videos, Notes,
    StudyPlans, Gamification, Community, Blog, Billing, Support,
    Schools, Teachers, Parents, Users,
  };
})(window);
