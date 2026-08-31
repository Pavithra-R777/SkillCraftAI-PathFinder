import React, { useState, useEffect } from "react";
import axios from "axios";
import { 
  Sparkles, BookOpen, CheckCircle2, Award, User, LogOut, Compass, 
  Layers, CheckSquare, Square, ChevronRight, Play, RefreshCw, AlertCircle, 
  Check, Lock, Unlock, BarChart3, Target, ShieldCheck, Flame, Trophy, Zap, Star, Trash2
} from "lucide-react";
import { toast, Toaster } from "sonner";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;

const apiError = (error, fallback) => {
  const detail = error.response?.data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((item) => item?.msg || String(item)).join(" ");
  return fallback;
};

export default function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem("skillcraft_token") || "");
  const [loading, setLoading] = useState(true);
  
  // Auth state
  const [authMode, setAuthMode] = useState("login"); // login, register
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");

  // App navigation state: "dashboard", "roadmap", "browse", "profile"
  const [activeTab, setActiveTab] = useState("browse");

  // Dashboard & Roadmap state
  const [progressData, setProgressData] = useState(null);
  const [allPaths, setAllPaths] = useState([]);
  const [selectedBrowsePath, setSelectedBrowsePath] = useState(null);

  // Profile setup state
  const [userSkills, setUserSkills] = useState(["JavaScript", "HTML", "CSS"]);
  const [newSkillInput, setNewSkillInput] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("Beginner");
  const [goal, setGoal] = useState("Become a full-stack engineer");

  // Quiz Modal State
  const [activeQuizCourse, setActiveQuizCourse] = useState(null);
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizResult, setQuizResult] = useState(null);
  const [quizSubmitting, setQuizSubmitting] = useState(false);

  // Assistant chat state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [chatSending, setChatSending] = useState(false);
  const [interests, setInterests] = useState("");

  const askAssistant = async (message) => {
    const text = (message || "").trim();
    if (!text || chatSending) return;
    setChatMessages((m) => [...m, { role: "user", text }]);
    setChatInput("");
    setChatSending(true);
    try {
      const res = await axios.post(`${API}/assistant/ask`, { message: text });
      setChatMessages((m) => [...m, { role: "assistant", text: res.data.reply }]);
    } catch (e) {
      setChatMessages((m) => [...m, { role: "assistant", text: apiError(e, "Assistant is unavailable right now.") }]);
    } finally {
      setChatSending(false);
    }
  };

  useEffect(() => {
    if (token) {
      axios.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      axios.defaults.withCredentials = true;
      fetchUserData();
      fetchAllPaths();
    } else {
      setLoading(false);
    }
  }, [token]);

  const fetchUserData = async () => {
    try {
      const res = await axios.get(`${API}/user/progress`);
      setProgressData(res.data);
      setUser(res.data.user);
      if (res.data.user.skills) {
        setUserSkills(res.data.user.skills);
      }
      if (res.data.user.experienceLevel) {
        setExperienceLevel(res.data.user.experienceLevel);
      }
      if (res.data.user.goal) {
        setGoal(res.data.user.goal);
      }
      if (typeof res.data.user.interests === "string") {
        setInterests(res.data.user.interests);
      }
    } catch (e) {
      console.error(e);
      if (e.response?.status === 401) {
        handleLogout();
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchAllPaths = async () => {
    try {
      const res = await axios.get(`${API}/paths`);
      setAllPaths(res.data);
    } catch (e) {
      console.error(e);
    }
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    try {
      const endpoint = authMode === "login" ? `${API}/auth/login` : `${API}/auth/register`;
      const payload = authMode === "login" ? { email, password } : { email, password, name: name || "Learner" };
      const res = await axios.post(endpoint, payload);
      const newToken = res.data.token;
      localStorage.setItem("skillcraft_token", newToken);
      setToken(newToken);
      axios.defaults.headers.common["Authorization"] = `Bearer ${newToken}`;
      setUser(res.data.user);
      toast.success(authMode === "login" ? "Welcome back!" : "Account created successfully!");
      fetchUserData();
      fetchAllPaths();
    } catch (e) {
      toast.error(apiError(e, "Authentication failed"));
    }
  };

  const handleLogout = () => {
    axios.post(`${API}/auth/logout`).catch(() => {});
    localStorage.removeItem("skillcraft_token");
    setToken("");
    setUser(null);
    setProgressData(null);
    delete axios.defaults.headers.common["Authorization"];
    toast.info("Logged out successfully");
  };

  const handleSaveProfileAndRecommend = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API}/user/profile`, {
        skills: userSkills,
        experienceLevel,
        goal,
        interests
      });
      toast.success("Profile updated & best learning path recommended!");
      fetchUserData();
      setActiveTab("roadmap");
    } catch (e) {
      toast.error(apiError(e, "Failed to update profile"));
    }
  };

  const handleActivatePath = async (pathId) => {
    try {
      await axios.post(`${API}/user/activate-path/${pathId}`);
      toast.success("Learning path activated successfully!");
      fetchUserData();
      setActiveTab("roadmap");
    } catch (e) {
      toast.error("Failed to activate path");
    }
  };

  const handleToggleSkip = async (courseId, isCurrentlySkipped) => {
    try {
      const newStatus = isCurrentlySkipped ? "reset" : "skipped";
      const res = await axios.post(`${API}/user/course-status`, {
        courseId,
        status: newStatus
      });
      const msg = isCurrentlySkipped ? "Course un-skipped" : `Course marked KNOWN — NOT MANDATORY (+${res.data.xpDelta || 0} XP)`;
      toast.info(msg);
      (res.data.newBadges || []).forEach((b) => toast.success(`🏅 Badge Unlocked — ${b.label}`));
      fetchUserData();
    } catch (e) {
      toast.error(apiError(e, "Failed to update course status"));
    }
  };

  const handleUnenroll = async (pathId) => {
    try {
      await axios.post(`${API}/user/unenroll/${pathId}`);
      toast.info("Un-enrolled from path");
      fetchUserData();
    } catch (e) {
      toast.error(apiError(e, "Failed to un-enroll"));
    }
  };

  const openQuizModal = async (course) => {
    setActiveQuizCourse(course);
    setQuizAnswers({});
    setQuizResult(null);
    try {
      const activePathId = progressData?.activePath?.id || "path_01";
      const res = await axios.get(`${API}/quiz/${activePathId}/${course.id}`);
      setQuizQuestions(res.data.questions);
    } catch (e) {
      toast.error(apiError(e, "Failed to load quiz"));
    }
  };

  const handleAnswerSelect = (qIdx, optIdx) => {
    setQuizAnswers({ ...quizAnswers, [qIdx]: optIdx });
  };

  const submitQuizAnswers = async () => {
    if (Object.keys(quizAnswers).length < quizQuestions.length) {
      toast.error("Please answer all questions before submitting.");
      return;
    }
    setQuizSubmitting(true);
    try {
      const activePathId = progressData?.activePath?.id || "path_01";
      const answersArr = quizQuestions.map((_, idx) => quizAnswers[idx] ?? 0);
      const res = await axios.post(`${API}/quiz/submit/${activePathId}/${activeQuizCourse.id}`, {
        answers: answersArr
      });
      setQuizResult(res.data);
      if (res.data.passed) {
        toast.success(`🎉 Quiz Passed! +${res.data.xpDelta || 0} XP`);
        if (res.data.pathBonus > 0) toast.success(`🏆 Path Complete Bonus: +${res.data.pathBonus} XP`);
        (res.data.newBadges || []).forEach((b) => toast.success(`🏅 Badge Unlocked — ${b.label}`));
        fetchUserData();
      } else {
        toast.error("❌ Quiz Failed. You need at least 2/3 correct to pass.");
      }
    } catch (e) {
      toast.error(apiError(e, "Failed to submit quiz"));
    } finally {
      setQuizSubmitting(false);
    }
  };

  const addSkill = () => {
    if (newSkillInput.trim() && !userSkills.includes(newSkillInput.trim())) {
      setUserSkills([...userSkills, newSkillInput.trim()]);
      setNewSkillInput("");
    }
  };

  const removeSkill = (skillToRemove) => {
    setUserSkills(userSkills.filter(s => s !== skillToRemove));
  };

  // Check course prerequisite completion or skipped status
  const isCourseUnlocked = (course, allCourses, completed, skipped) => {
    if (!course.prerequisites || course.prerequisites.length === 0) return true;
    return course.prerequisites.every(reqId => completed.includes(reqId) || skipped.includes(reqId));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-indigo-500 mx-auto"></div>
          <p className="text-slate-400 font-medium">Loading SkillCraft AI Learning Platform...</p>
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-900/30 via-slate-950 to-slate-950">
        <Toaster position="top-right" richColors duration={2500} offset="80px" />
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
          <div className="inline-flex items-center justify-center p-3 bg-indigo-600/20 border border-indigo-500/30 rounded-2xl mb-4 text-indigo-400 shadow-[0_0_20px_rgba(99,102,241,0.2)]">
            <Sparkles className="h-8 w-8" />
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight text-white">SkillCraft AI</h2>
          <p className="mt-2 text-sm text-slate-400">Personalized Learning Paths & Skill Gap Intelligence</p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-slate-900/80 backdrop-blur-xl py-8 px-4 shadow-2xl border border-slate-800 sm:rounded-2xl sm:px-10">
            <div className="flex rounded-lg bg-slate-950 p-1 mb-6 border border-slate-800">
              <button
                data-testid="auth-mode-login-tab"
                type="button"
                className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${authMode === 'login' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
                onClick={() => setAuthMode('login')}
              >
                Sign In
              </button>
              <button
                data-testid="auth-mode-register-tab"
                type="button"
                className={`flex-1 py-2 text-sm font-medium rounded-md transition-all ${authMode === 'register' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
                onClick={() => setAuthMode('register')}
              >
                Register
              </button>
            </div>

            <form className="space-y-5" onSubmit={handleAuth}>
              {authMode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Full Name</label>
                  <input
                    data-testid="auth-name-input"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                    placeholder="Alex Turner"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Email Address</label>
                <input
                  data-testid="auth-email-input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  placeholder="alex@example.com"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1">Password</label>
                <input
                  data-testid="auth-password-input"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  placeholder="••••••••"
                />
              </div>

              <button
                data-testid="auth-submit-btn"
                type="submit"
                className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl transition-all shadow-[0_0_20px_rgba(99,102,241,0.4)] text-sm flex items-center justify-center space-x-2"
              >
                <span>{authMode === 'login' ? 'Sign In to SkillCraft' : 'Create Account & Start'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const activePath = progressData?.activePath;
  const stats = progressData?.stats || { totalCourses: 0, completedCount: 0, skippedCount: 0, completedHours: 0, totalHours: 0, progressPercentage: 0 };
  const completedCourses = progressData?.completedCourses || [];
  const skippedCourses = progressData?.skippedCourses || [];
  const skillGap = progressData?.skillGap || { acquired_skills: [], missing_skills: [], gap_percentage: 0 };
  const enrollments = progressData?.enrollments || [];
  const xp = progressData?.analytics?.xp ?? 0;
  const badges = progressData?.analytics?.badges ?? [];
  const enrolledPathIds = new Set(enrollments.map((e) => e.pathId));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-indigo-500 selection:text-white">
      <Toaster position="top-right" richColors duration={2500} offset="80px" />

      {/* Top Navbar */}
      <header className="sticky top-0 z-50 bg-slate-900/80 backdrop-blur-xl border-b border-slate-800/80 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-indigo-600/20 border border-indigo-500/30 rounded-xl text-indigo-400">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white tracking-tight">SkillCraft AI</h1>
            <p className="text-xs text-slate-400">Intelligent Learning & Roadmap Studio</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="hidden md:flex items-center space-x-1 bg-slate-950/60 p-1.5 rounded-xl border border-slate-800">
          <button
            data-testid="nav-tab-dashboard"
            onClick={() => setActiveTab("dashboard")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center space-x-2 ${activeTab === 'dashboard' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Dashboard</span>
          </button>
          <button
            data-testid="nav-tab-roadmap"
            onClick={() => setActiveTab("roadmap")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center space-x-2 ${activeTab === 'roadmap' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
          >
            <Compass className="w-4 h-4" />
            <span>My Roadmap</span>
          </button>
          <button
            data-testid="nav-tab-browse"
            onClick={() => setActiveTab("browse")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center space-x-2 ${activeTab === 'browse' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
          >
            <Layers className="w-4 h-4" />
            <span>Browse 20 Paths</span>
          </button>
          <button
            data-testid="nav-tab-profile"
            onClick={() => setActiveTab("profile")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center space-x-2 ${activeTab === 'profile' ? 'bg-indigo-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
          >
            <User className="w-4 h-4" />
            <span>Skills & Goal</span>
          </button>
        </nav>

        {/* User Menu & Logout */}
        <div className="flex items-center space-x-3">
          <div data-testid="header-xp" className="hidden md:flex items-center space-x-2 px-3 py-1.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-300">
            <Zap className="w-4 h-4" />
            <span className="text-sm font-bold">{xp} XP</span>
          </div>
          <div data-testid="header-badges" className="hidden md:flex items-center space-x-2 px-3 py-1.5 bg-purple-500/10 border border-purple-500/30 rounded-xl text-purple-300">
            <Trophy className="w-4 h-4" />
            <span className="text-sm font-bold">{badges.length} Badge{badges.length === 1 ? "" : "s"}</span>
          </div>
          <div className="hidden lg:block text-right">
            <p className="text-sm font-medium text-white">{user?.name || user?.email}</p>
            <p className="text-xs text-indigo-400 font-mono">{user?.email}</p>
          </div>
          <button
            data-testid="logout-btn"
            onClick={handleLogout}
            className="p-2.5 bg-slate-800 hover:bg-red-600/20 hover:text-red-400 text-slate-300 rounded-xl transition-all border border-slate-700/60"
            title="Log Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Subheader Nav */}
      <div className="md:hidden flex items-center justify-around bg-slate-900 border-b border-slate-800 p-2">
        <button data-testid="mobile-nav-dashboard" onClick={() => setActiveTab("dashboard")} className={`p-2 text-xs font-medium ${activeTab === 'dashboard' ? 'text-indigo-400 border-b-2 border-indigo-500' : 'text-slate-400'}`}>Dashboard</button>
        <button data-testid="mobile-nav-roadmap" onClick={() => setActiveTab("roadmap")} className={`p-2 text-xs font-medium ${activeTab === 'roadmap' ? 'text-indigo-400 border-b-2 border-indigo-500' : 'text-slate-400'}`}>Roadmap</button>
        <button data-testid="mobile-nav-browse" onClick={() => setActiveTab("browse")} className={`p-2 text-xs font-medium ${activeTab === 'browse' ? 'text-indigo-400 border-b-2 border-indigo-500' : 'text-slate-400'}`}>Browse Paths</button>
        <button data-testid="mobile-nav-profile" onClick={() => setActiveTab("profile")} className={`p-2 text-xs font-medium ${activeTab === 'profile' ? 'text-indigo-400 border-b-2 border-indigo-500' : 'text-slate-400'}`}>Skills</button>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* TAB 1: DASHBOARD */}
        {activeTab === "dashboard" && (
          <div data-testid="dashboard-view" className="space-y-8 animate-fadeIn">
            {/* Hero Welcome Card */}
            <div className="relative overflow-hidden bg-gradient-to-r from-indigo-900/40 via-purple-900/30 to-slate-900 border border-indigo-500/20 rounded-3xl p-8 shadow-2xl">
              <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>
              <div className="relative z-10 max-w-2xl">
                <div className="inline-flex items-center space-x-2 px-3 py-1 bg-indigo-500/10 border border-indigo-500/30 rounded-full text-indigo-300 text-xs font-semibold mb-4">
                  <Flame className="w-3.5 h-3.5" />
                  <span>Active Learning Journey</span>
                </div>
                <h2 className="text-3xl font-extrabold text-white sm:text-4xl tracking-tight">
                  Welcome back, {user?.name || "Learner"}!
                </h2>
                <p className="mt-3 text-slate-300 text-base leading-relaxed">
                  Your current active learning path is <span className="font-semibold text-indigo-400">{activePath?.title}</span>. Follow your personalized sequential roadmap, skip courses you already know, and complete quizzes to unlock advanced modules.
                </p>
                <div className="mt-6 flex flex-wrap gap-4">
                  <button
                    data-testid="goto-roadmap-btn"
                    onClick={() => setActiveTab("roadmap")}
                    className="px-6 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl shadow-[0_0_20px_rgba(99,102,241,0.4)] transition-all flex items-center space-x-2 text-sm"
                  >
                    <Compass className="w-4 h-4" />
                    <span>View Sequential Roadmap</span>
                  </button>
                  <button
                    data-testid="goto-profile-btn"
                    onClick={() => setActiveTab("profile")}
                    className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-xl border border-slate-700 transition-all text-sm flex items-center space-x-2"
                  >
                    <Target className="w-4 h-4" />
                    <span>Update Skills & Goal</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Metrics & Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-lg relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Overall Progress</p>
                  <div className="p-2 bg-indigo-600/20 text-indigo-400 rounded-xl"><BarChart3 className="w-5 h-5" /></div>
                </div>
                <div className="mt-4 flex items-baseline justify-between">
                  <h3 data-testid="stat-progress-pct" className="text-3xl font-extrabold text-white">{stats.progressPercentage}%</h3>
                  <span className="text-xs text-indigo-400 font-medium">{stats.completedCount + stats.skippedCount} / {stats.totalCourses} courses</span>
                </div>
                <div className="mt-3 w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                  <div className="bg-indigo-500 h-full rounded-full transition-all duration-500" style={{ width: `${stats.progressPercentage}%` }}></div>
                </div>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-lg relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Completed Courses</p>
                  <div className="p-2 bg-emerald-600/20 text-emerald-400 rounded-xl"><CheckCircle2 className="w-5 h-5" /></div>
                </div>
                <div className="mt-4 flex items-baseline justify-between">
                  <h3 data-testid="stat-completed-count" className="text-3xl font-extrabold text-white">{completedCourses.length}</h3>
                  <span className="text-xs text-emerald-400 font-medium">Verified by Quiz</span>
                </div>
                <p className="mt-2 text-xs text-slate-400">Passed 3-question mastery gates</p>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-lg relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Learning Hours</p>
                  <div className="p-2 bg-purple-600/20 text-purple-400 rounded-xl"><BookOpen className="w-5 h-5" /></div>
                </div>
                <div className="mt-4 flex items-baseline justify-between">
                  <h3 data-testid="stat-completed-hours" className="text-3xl font-extrabold text-white">{stats.completedHours}h</h3>
                  <span className="text-xs text-purple-400 font-medium">of {stats.totalHours}h total</span>
                </div>
                <p className="mt-2 text-xs text-slate-400">Accumulated mastery time</p>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-lg relative overflow-hidden">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Skipped (Known)</p>
                  <div className="p-2 bg-amber-600/20 text-amber-400 rounded-xl"><ShieldCheck className="w-5 h-5" /></div>
                </div>
                <div className="mt-4 flex items-baseline justify-between">
                  <h3 data-testid="stat-skipped-count" className="text-3xl font-extrabold text-white">{skippedCourses.length}</h3>
                  <span className="text-xs text-amber-400 font-medium">Prereqs Satisfied</span>
                </div>
                <p className="mt-2 text-xs text-slate-400">Fast-tracked known skills</p>
              </div>
            </div>

            {/* Skill Gap Analysis Section */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-8 shadow-xl">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-xl font-bold text-white flex items-center space-x-2">
                    <Target className="w-5 h-5 text-indigo-400" />
                    <span>Skill-Gap Analysis for {activePath?.title}</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">Comparison between your current skills and path requirements</p>
                </div>
                <span className="px-3 py-1 bg-indigo-500/10 border border-indigo-500/30 rounded-full text-indigo-300 font-mono text-xs">
                  {skillGap.gap_percentage}% Skill Gap
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-3 flex items-center space-x-2">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Acquired Skills ({skillGap.acquired_skills.length})</span>
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {skillGap.acquired_skills.length > 0 ? (
                      skillGap.acquired_skills.map((skill, i) => (
                        <span key={i} className="px-3 py-1 bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 rounded-lg text-xs font-medium">
                          {skill}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">None yet. Update your skills in profile!</span>
                    )}
                  </div>
                </div>

                <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-3 flex items-center space-x-2">
                    <AlertCircle className="w-4 h-4" />
                    <span>Target Missing Skills ({skillGap.missing_skills.length})</span>
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {skillGap.missing_skills.length > 0 ? (
                      skillGap.missing_skills.map((skill, i) => (
                        <span key={i} className="px-3 py-1 bg-amber-950/40 border border-amber-500/30 text-amber-300 rounded-lg text-xs font-medium">
                          {skill}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-emerald-400">All path skills acquired! Master craftsman level.</span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Achievements: XP + Badges */}
            <div data-testid="achievements-panel" className="bg-slate-900/80 border border-slate-800 rounded-3xl p-8 shadow-xl">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-xl font-bold text-white flex items-center space-x-2">
                    <Trophy className="w-5 h-5 text-amber-400" />
                    <span>Achievements & Rewards</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">Earn XP by completing courses and unlock badges as you level up.</p>
                </div>
                <div className="flex items-center space-x-2 px-4 py-2 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-300">
                  <Zap className="w-5 h-5" />
                  <span data-testid="dashboard-xp-total" className="text-xl font-extrabold">{xp} XP</span>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                {["first-course","first-path","5-courses","10-courses","skill-master","speed-learner"].map((code) => {
                  const earned = badges.find((b) => b.code === code);
                  const meta = {
                    "first-course": { label: "First Course", desc: "Complete 1 course" },
                    "first-path": { label: "First Path", desc: "Complete a path" },
                    "5-courses": { label: "5 Courses", desc: "Complete 5 courses" },
                    "10-courses": { label: "10 Courses", desc: "Complete 10 courses" },
                    "skill-master": { label: "Skill Master", desc: "All path skills" },
                    "speed-learner": { label: "Speed Learner", desc: "5 in 24 hours" },
                  }[code];
                  return (
                    <div
                      key={code}
                      data-testid={`badge-${code}`}
                      className={`p-4 rounded-2xl border text-center transition-all ${earned ? "bg-amber-500/10 border-amber-500/40 text-amber-200 shadow-[0_0_15px_rgba(245,158,11,0.15)]" : "bg-slate-950 border-slate-800 text-slate-500"}`}
                    >
                      <div className={`mx-auto w-12 h-12 flex items-center justify-center rounded-xl ${earned ? "bg-amber-500/20 text-amber-300" : "bg-slate-900 text-slate-600"}`}>
                        <Star className="w-6 h-6" />
                      </div>
                      <p className="text-xs font-bold mt-2">{meta.label}</p>
                      <p className="text-[10px] mt-1 opacity-80">{meta.desc}</p>
                      {earned ? (
                        <span className="mt-2 inline-block text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/30">Unlocked</span>
                      ) : (
                        <span className="mt-2 inline-block text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 border border-slate-700">Locked</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* My Enrolled Paths */}
            {enrollments.length > 0 && (
              <div data-testid="enrollments-panel" className="bg-slate-900/80 border border-slate-800 rounded-3xl p-8 shadow-xl">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-xl font-bold text-white flex items-center space-x-2">
                      <Layers className="w-5 h-5 text-indigo-400" />
                      <span>My Enrolled Paths ({enrollments.length})</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">Switch between paths — progress is preserved per path.</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {enrollments.map((e) => {
                    const isActive = e.pathId === activePath?.id;
                    return (
                      <div
                        key={e.pathId}
                        data-testid={`enrollment-card-${e.pathId}`}
                        className={`bg-slate-950 border rounded-2xl p-5 transition-all ${isActive ? "border-indigo-500 shadow-[0_0_15px_rgba(99,102,241,0.2)]" : "border-slate-800 hover:border-slate-700"}`}
                      >
                        <div className="flex items-start justify-between mb-2">
                          <span className="px-2 py-0.5 bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 rounded text-[10px] font-semibold">{e.category}</span>
                          {isActive && <span className="px-2 py-0.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded text-[10px] font-bold">Active</span>}
                        </div>
                        <h4 className="text-sm font-bold text-white leading-snug">{e.title}</h4>
                        <div className="mt-3 w-full bg-slate-900 rounded-full h-1.5 overflow-hidden border border-slate-800">
                          <div className="bg-indigo-500 h-full rounded-full transition-all" style={{ width: `${e.progressPercentage}%` }}></div>
                        </div>
                        <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-slate-400">
                          <span>{e.completedCount}✓ / {e.skippedCount}⇥ / {e.totalCourses}</span>
                          <span>{e.progressPercentage}%</span>
                        </div>
                        <div className="mt-3 flex gap-2">
                          <button
                            data-testid={`switch-path-${e.pathId}`}
                            disabled={isActive}
                            onClick={() => handleActivatePath(e.pathId)}
                            className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${isActive ? "bg-slate-800 text-slate-500 cursor-default" : "bg-indigo-600 hover:bg-indigo-500 text-white"}`}
                          >
                            {isActive ? "Active" : "Switch"}
                          </button>
                          <button
                            data-testid={`unenroll-btn-${e.pathId}`}
                            onClick={() => handleUnenroll(e.pathId)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-red-600/20 hover:text-red-400 text-slate-400 border border-slate-800 transition-all"
                            title="Un-enroll (progress is deleted)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
        {activeTab === "roadmap" && (
          <div data-testid="roadmap-view" className="space-y-8 animate-fadeIn">
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-8 shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-6">
              <div>
                <span className="px-3 py-1 bg-indigo-500/10 border border-indigo-500/30 rounded-full text-indigo-300 text-xs font-semibold">
                  {activePath?.category}
                </span>
                <h2 className="text-3xl font-extrabold text-white mt-2">{activePath?.title}</h2>
                <p className="text-slate-400 text-sm mt-1 max-w-2xl">{activePath?.description}</p>
              </div>
              <div className="flex items-center space-x-4 bg-slate-950 p-4 rounded-2xl border border-slate-800">
                <div>
                  <p className="text-xs text-slate-400 uppercase tracking-wider">Estimated Time</p>
                  <p className="text-xl font-bold text-white">{activePath?.totalHours} Hours</p>
                </div>
                <div className="h-8 w-px bg-slate-800"></div>
                <div>
                  <p className="text-xs text-slate-400 uppercase tracking-wider">Total Courses</p>
                  <p className="text-xl font-bold text-indigo-400">{activePath?.courses.length}</p>
                </div>
              </div>
            </div>

            {/* Sequential Courses List */}
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-white flex items-center space-x-2">
                <Compass className="w-5 h-5 text-indigo-400" />
                <span>Sequential Learning Roadmap & Prerequisites</span>
              </h3>

              <div className="space-y-4">
                {activePath?.courses.map((course, idx) => {
                  const isCompleted = completedCourses.includes(course.id);
                  const isSkipped = skippedCourses.includes(course.id);
                  const unlocked = isCourseUnlocked(course, activePath.courses, completedCourses, skippedCourses);

                  return (
                    <div
                      key={course.id}
                      data-testid={`course-card-${course.id}`}
                      className={`bg-slate-900/90 border rounded-2xl p-6 transition-all ${
                        isCompleted
                          ? "border-emerald-500/40 bg-emerald-950/10"
                          : isSkipped
                          ? "border-amber-500/40 bg-amber-950/10"
                          : unlocked
                          ? "border-indigo-500/30 shadow-[0_0_15px_rgba(99,102,241,0.1)]"
                          : "border-slate-800 opacity-60 bg-slate-950/60"
                      }`}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-2 flex-1">
                          <div className="flex items-center space-x-3">
                            <span className="w-8 h-8 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center text-xs font-mono font-bold text-indigo-400">
                              #{idx + 1}
                            </span>
                            <h4 className="text-lg font-bold text-white">{course.title}</h4>
                            
                            {/* Status Badges */}
                            {isCompleted && (
                              <span data-testid={`badge-completed-${course.id}`} className="px-3 py-0.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded-full text-xs font-semibold flex items-center space-x-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Completed</span>
                              </span>
                            )}
                            {isSkipped && (
                              <span data-testid={`badge-skipped-${course.id}`} className="px-3 py-0.5 bg-amber-500/20 border border-amber-500/40 text-amber-300 rounded-full text-xs font-semibold flex items-center space-x-1">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>KNOWN — NOT MANDATORY</span>
                              </span>
                            )}
                            {!unlocked && !isCompleted && !isSkipped && (
                              <span data-testid={`badge-locked-${course.id}`} className="px-3 py-0.5 bg-slate-800 border border-slate-700 text-slate-400 rounded-full text-xs font-semibold flex items-center space-x-1">
                                <Lock className="w-3.5 h-3.5" />
                                <span>Locked (Prerequisites needed)</span>
                              </span>
                            )}
                          </div>

                          <p className="text-sm text-slate-400 pl-11">{course.description}</p>

                          <div className="pl-11 flex flex-wrap items-center gap-2 pt-1">
                            <span className="text-xs text-slate-500 font-mono">Skills:</span>
                            {course.skills.map((s, si) => (
                              <span key={si} className="px-2 py-0.5 bg-slate-950 border border-slate-800 text-slate-300 rounded-md text-xs">
                                {s}
                              </span>
                            ))}
                            <span className="text-xs text-slate-500 font-mono ml-4">Duration: {course.hours}h</span>
                          </div>

                          {course.prerequisites.length > 0 && (
                            <div className="pl-11 pt-1 flex items-center space-x-2 text-xs text-slate-500 font-mono">
                              <span>Prerequisites:</span>
                              {course.prerequisites.map(reqId => {
                                const reqCourse = activePath.courses.find(c => c.id === reqId);
                                const reqDone = completedCourses.includes(reqId) || skippedCourses.includes(reqId);
                                return (
                                  <span key={reqId} className={`px-2 py-0.5 rounded border ${reqDone ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-400' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>
                                    {reqCourse?.title || reqId} {reqDone ? '✓' : ''}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center space-x-3 self-end md:self-center pl-11 md:pl-0">
                          {/* Skip / Known Toggle */}
                          <button
                            data-testid={`skip-btn-${course.id}`}
                            onClick={() => handleToggleSkip(course.id, isSkipped)}
                            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
                              isSkipped 
                                ? 'bg-amber-600 text-white border-amber-500 shadow'
                                : 'bg-slate-950 hover:bg-slate-800 text-slate-300 border-slate-800'
                            }`}
                          >
                            {isSkipped ? 'Unskip Course' : 'Mark Known / Skip'}
                          </button>

                          {/* Take Quiz / Complete Button */}
                          <button
                            data-testid={`quiz-btn-${course.id}`}
                            disabled={!unlocked && !isCompleted && !isSkipped}
                            onClick={() => openQuizModal(course)}
                            className={`px-5 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center space-x-2 shadow ${
                              !unlocked && !isCompleted && !isSkipped
                                ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                                : isCompleted
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500'
                                : 'bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-500 shadow-[0_0_15px_rgba(99,102,241,0.3)]'
                            }`}
                          >
                            <BookOpen className="w-4 h-4" />
                            <span>{isCompleted ? 'Retake Quiz' : 'Take 3-Q Quiz'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: BROWSE ALL 20 PATHS */}
        {activeTab === "browse" && (
          <div data-testid="browse-view" className="space-y-8 animate-fadeIn">
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-8 shadow-xl">
              <h2 className="text-3xl font-extrabold text-white">Browse All 20 Learning Paths</h2>
              <p className="text-slate-400 text-sm mt-2">
                Explore our comprehensive catalog of 20 expert-crafted learning paths. Select any path to instantly activate it and update your personalized roadmap.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {allPaths.map((path) => {
                const isActive = activePath?.id === path.id;
                return (
                  <div
                    key={path.id}
                    data-testid={`path-card-${path.id}`}
                    className={`bg-slate-900/90 border rounded-3xl p-6 flex flex-col justify-between transition-all hover:border-indigo-500/50 ${
                      isActive ? 'border-indigo-500 shadow-[0_0_25px_rgba(99,102,241,0.2)] bg-indigo-950/10' : 'border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="px-3 py-1 bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 rounded-full text-xs font-semibold">
                          {path.category}
                        </span>
                        {isActive ? (
                          <span className="px-2.5 py-1 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded-full text-xs font-bold">
                            Active Path
                          </span>
                        ) : enrolledPathIds.has(path.id) && (
                          <span className="px-2.5 py-1 bg-indigo-500/20 border border-indigo-500/40 text-indigo-200 rounded-full text-xs font-bold">
                            Enrolled
                          </span>
                        )}
                      </div>
                      <h3 className="text-xl font-bold text-white mb-2">{path.title}</h3>
                      <p className="text-slate-400 text-xs leading-relaxed line-clamp-3 mb-4">{path.description}</p>
                      
                      <div className="flex flex-wrap gap-1.5 mb-6">
                        {path.skills.slice(0, 4).map((skill, si) => (
                          <span key={si} className="px-2 py-0.5 bg-slate-950 border border-slate-800 text-slate-300 rounded text-xs">
                            {skill}
                          </span>
                        ))}
                        {path.skills.length > 4 && (
                          <span className="px-2 py-0.5 text-slate-500 text-xs">+{path.skills.length - 4} more</span>
                        )}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
                      <div className="text-xs text-slate-400 font-mono">
                        <span>{path.courses.length} courses</span> • <span>{path.totalHours}h</span>
                      </div>
                      <button
                        data-testid={`activate-path-btn-${path.id}`}
                        onClick={() => handleActivatePath(path.id)}
                        className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                          isActive
                            ? 'bg-slate-800 text-slate-400 cursor-default border border-slate-700'
                            : enrolledPathIds.has(path.id)
                            ? 'bg-indigo-600/80 hover:bg-indigo-500 text-white shadow'
                            : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow'
                        }`}
                      >
                        {isActive ? 'Active Path' : enrolledPathIds.has(path.id) ? 'Switch to Path' : 'Enroll & Activate'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: SKILLS & GOAL (PROFILE) */}
        {activeTab === "profile" && (
          <div data-testid="profile-view" className="max-w-3xl mx-auto space-y-8 animate-fadeIn">
            <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-8 shadow-xl">
              <h2 className="text-2xl font-extrabold text-white">Your Skills & Learning Goal</h2>
              <p className="text-slate-400 text-sm mt-1">
                Update your skills and objective to instantly run TF-IDF recommendation and customize your roadmap.
              </p>

              <form onSubmit={handleSaveProfileAndRecommend} className="mt-8 space-y-6">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Learning Goal / Objective</label>
                  <input
                    data-testid="profile-goal-input"
                    type="text"
                    required
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                    placeholder="e.g. Master Full-Stack Development or Artificial Intelligence"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Experience Level</label>
                  <select
                    data-testid="profile-experience-select"
                    value={experienceLevel}
                    onChange={(e) => setExperienceLevel(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                  >
                    <option value="Beginner">Beginner (Starting out)</option>
                    <option value="Intermediate">Intermediate (Some professional experience)</option>
                    <option value="Advanced">Advanced (Senior / Expert practitioner)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Interests <span className="text-slate-500 font-normal normal-case">(optional — helps the AI assistant personalize answers)</span></label>
                  <input
                    data-testid="profile-interests-input"
                    type="text"
                    value={interests}
                    onChange={(e) => setInterests(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                    placeholder="e.g. NLP, healthcare, fintech, generative AI"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Your Current Skills</label>
                  <div className="flex gap-2 mb-3">
                    <input
                      data-testid="new-skill-input"
                      type="text"
                      value={newSkillInput}
                      onChange={(e) => setNewSkillInput(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addSkill(); }}}
                      className="flex-1 px-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
                      placeholder="Type a skill (e.g. React, Python, Docker) and press Add"
                    />
                    <button
                      data-testid="add-skill-btn"
                      type="button"
                      onClick={addSkill}
                      className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm transition-all"
                    >
                      Add Skill
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2 p-4 bg-slate-950 border border-slate-800 rounded-xl min-h-[80px]">
                    {userSkills.map((skill, index) => (
                      <span
                        key={index}
                        className="inline-flex items-center space-x-2 px-3 py-1 bg-indigo-950/60 border border-indigo-500/30 text-indigo-300 rounded-lg text-sm font-medium"
                      >
                        <span>{skill}</span>
                        <button
                          type="button"
                          onClick={() => removeSkill(skill)}
                          className="text-indigo-400 hover:text-red-400 font-bold ml-1"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    {userSkills.length === 0 && (
                      <span className="text-slate-500 text-sm italic">No skills added yet. Add skills above!</span>
                    )}
                  </div>
                </div>

                <button
                  data-testid="save-profile-btn"
                  type="submit"
                  className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl shadow-[0_0_20px_rgba(99,102,241,0.4)] transition-all flex items-center justify-center space-x-2 text-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Update Profile & Get AI Recommendation</span>
                </button>
              </form>
            </div>
          </div>
        )}

      </main>

      {/* QUIZ MODAL */}
      {activeQuizCourse && (
        <div data-testid="quiz-modal" className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-xl w-full p-8 shadow-2xl relative animate-scaleIn max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-6">
              <div>
                <span className="text-xs text-indigo-400 font-mono uppercase tracking-wider">Mastery Assessment Gate</span>
                <h3 className="text-xl font-bold text-white mt-1">{activeQuizCourse.title}</h3>
              </div>
              <button
                data-testid="close-quiz-modal"
                onClick={() => setActiveQuizCourse(null)}
                className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-950 border border-slate-800"
              >
                ✕
              </button>
            </div>

            {quizResult ? (
              <div className="space-y-6 text-center py-6">
                <div className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${quizResult.passed ? 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-400' : 'bg-red-600/20 border border-red-500/40 text-red-400'}`}>
                  {quizResult.passed ? <CheckCircle2 className="w-8 h-8" /> : <AlertCircle className="w-8 h-8" />}
                </div>
                <div>
                  <h4 className="text-2xl font-extrabold text-white">
                    {quizResult.passed ? "Quiz Passed Successfully! 🎉" : "Quiz Failed ❌"}
                  </h4>
                  <p className="text-slate-400 text-sm mt-2">
                    Score: <span className="font-bold text-white">{quizResult.score} / {quizResult.total}</span> (Required: at least 2/3 correct)
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{quizResult.message}</p>
                </div>

                <div className="pt-4 flex gap-4">
                  <button
                    data-testid="retake-quiz-btn"
                    onClick={() => { setQuizResult(null); setQuizAnswers({}); }}
                    className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-sm transition-all border border-slate-700"
                  >
                    Retake Quiz
                  </button>
                  <button
                    data-testid="close-quiz-result-btn"
                    onClick={() => setActiveQuizCourse(null)}
                    className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl text-sm transition-all shadow"
                  >
                    Continue Roadmap
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                <p className="text-xs text-slate-400">
                  Answer the following 3 questions. You must score at least 2/3 correct to pass and mark this course completed.
                </p>

                {quizQuestions.map((q, qIdx) => (
                  <div key={qIdx} className="bg-slate-950 p-5 rounded-2xl border border-slate-800 space-y-3">
                    <p className="text-sm font-semibold text-white">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="space-y-2">
                      {q.options.map((opt, optIdx) => (
                        <label
                          key={optIdx}
                          data-testid={`quiz-q${qIdx}-opt-${optIdx}`}
                          className={`flex items-center space-x-3 p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                            quizAnswers[qIdx] === optIdx
                              ? 'bg-indigo-600/20 border-indigo-500 text-white font-medium'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`question-${qIdx}`}
                            checked={quizAnswers[qIdx] === optIdx}
                            onChange={() => handleAnswerSelect(qIdx, optIdx)}
                            className="text-indigo-600 focus:ring-indigo-500 h-4 w-4 bg-slate-950 border-slate-800"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}

                <button
                  data-testid="submit-quiz-btn"
                  disabled={quizSubmitting}
                  onClick={submitQuizAnswers}
                  className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl shadow-[0_0_20px_rgba(99,102,241,0.4)] transition-all flex items-center justify-center space-x-2 text-sm"
                >
                  {quizSubmitting ? (
                    <div className="animate-spin rounded-full h-5 w-5 border-t-2 border-white"></div>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Submit Quiz Answers</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ASK SKILLCRAFT AI — floating chat */}
      <button
        data-testid="assistant-toggle-btn"
        onClick={() => setChatOpen((v) => !v)}
        className="fixed bottom-6 right-6 z-40 h-14 w-14 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white shadow-[0_0_25px_rgba(99,102,241,0.5)] border border-indigo-400/40 flex items-center justify-center transition-all"
        title="Ask SkillCraft AI"
      >
        <Sparkles className="w-6 h-6" />
      </button>
      {chatOpen && (
        <div data-testid="assistant-panel" className="fixed bottom-24 right-6 z-40 w-[calc(100vw-3rem)] sm:w-96 max-h-[70vh] bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/60">
            <div className="flex items-center space-x-2">
              <div className="p-1.5 bg-indigo-600/20 border border-indigo-500/30 rounded-lg text-indigo-400">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-white">Ask SkillCraft AI</p>
                <p className="text-[10px] text-slate-400">Personalized to your goal &amp; progress</p>
              </div>
            </div>
            <button
              data-testid="assistant-close-btn"
              onClick={() => setChatOpen(false)}
              className="text-slate-400 hover:text-white p-1 rounded-lg"
            >
              ✕
            </button>
          </div>
          <div data-testid="assistant-messages" className="flex-1 overflow-y-auto p-4 space-y-3">
            {chatMessages.length === 0 && (
              <div className="text-xs text-slate-400 space-y-2">
                <p>Hi{user?.name ? `, ${user.name}` : ""}! Ask me anything about your learning journey — or tap a quick prompt below.</p>
              </div>
            )}
            {chatMessages.map((m, i) => (
              <div
                key={i}
                data-testid={`assistant-msg-${m.role}-${i}`}
                className={`text-sm px-3 py-2 rounded-2xl whitespace-pre-wrap leading-relaxed ${
                  m.role === "user"
                    ? "bg-indigo-600/20 border border-indigo-500/30 text-indigo-100 ml-8"
                    : "bg-slate-950 border border-slate-800 text-slate-200 mr-8"
                }`}
              >
                {m.text}
              </div>
            ))}
            {chatSending && (
              <div className="text-sm px-3 py-2 rounded-2xl bg-slate-950 border border-slate-800 text-slate-500 mr-8 flex items-center space-x-2">
                <div className="w-2 h-2 bg-indigo-400 rounded-full animate-pulse"></div>
                <span>Thinking…</span>
              </div>
            )}
          </div>
          <div className="px-4 pb-2 flex flex-wrap gap-1.5 border-t border-slate-800 pt-3 bg-slate-950/40">
            {[
              "Why this path?",
              "What should I learn next?",
              "What are my skill gaps?",
              "Can I skip this course?",
            ].map((q) => (
              <button
                key={q}
                data-testid={`assistant-quick-${q.toLowerCase().replace(/[^a-z]+/g,'-').replace(/^-|-$/g,'')}`}
                disabled={chatSending}
                onClick={() => askAssistant(q)}
                className="text-[11px] px-2.5 py-1 bg-slate-900 hover:bg-indigo-600/20 hover:text-indigo-200 text-slate-300 border border-slate-800 rounded-full transition-all disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => { e.preventDefault(); askAssistant(chatInput); }}
            className="p-3 flex items-center gap-2 border-t border-slate-800 bg-slate-950/60"
          >
            <input
              data-testid="assistant-input"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              disabled={chatSending}
              placeholder="Ask about your path, skills, quiz, or progress…"
              className="flex-1 px-3 py-2 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-xs"
            />
            <button
              data-testid="assistant-send-btn"
              type="submit"
              disabled={chatSending || !chatInput.trim()}
              className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Send
            </button>
          </form>
        </div>
      )}

    </div>
  );
}
