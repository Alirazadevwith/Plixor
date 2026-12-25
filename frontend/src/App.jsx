import { lazy, Suspense, useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AppProvider, useApp } from "./hooks/useApp";
import { ThemeProvider } from "./hooks/useTheme";
import ThemePalettePanel from "./components/ThemePalettePanel";
import { LoadingState } from "./components/ui";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Layout from "./components/Layout";
import ErrorBoundary from "./components/ErrorBoundary";

const loadDashboard = () => import("./pages/Dashboard");
const loadAdminDashboard = () => import("./pages/AdminDashboard");
const loadSections = () => import("./pages/Sections");
const loadExams = () => import("./pages/Exams");
const loadTakeExam = () => import("./pages/TakeExam");
const loadResults = () => import("./pages/Results");
const loadAnalytics = () => import("./pages/Analytics");
const loadAssignments = () => import("./pages/Assignments");
const loadAssignmentDetail = () => import("./pages/AssignmentDetail");
const loadFlashcards = () => import("./pages/Flashcards");
const loadProfile = () => import("./pages/Profile");

const Dashboard = lazy(loadDashboard);
const AdminDashboard = lazy(loadAdminDashboard);
const Sections = lazy(loadSections);
const Exams = lazy(loadExams);
const TakeExam = lazy(loadTakeExam);
const Results = lazy(loadResults);
const Analytics = lazy(loadAnalytics);
const Assignments = lazy(loadAssignments);
const AssignmentDetail = lazy(loadAssignmentDetail);
const Flashcards = lazy(loadFlashcards);
const Profile = lazy(loadProfile);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      retry: 1,
    },
  },
});

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, loading } = useApp();

  if (loading) {
    return <LoadingState label="Preparing your workspace..." fullScreen />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

const PublicRoute = ({ children }) => {
  const { user, loading } = useApp();

  if (loading) {
    return null;
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

const RouteFallback = () => (
  <LoadingState label="Loading page..." fullScreen />
);

const DashboardEntry = () => {
  const { isAdmin } = useApp();
  if (isAdmin) return <Navigate to="/admin" replace />;
  return <Dashboard />;
};

const AppContent = () => {
  const { user } = useApp();

  useEffect(() => {
    if (!user) return;
    const warmChunks = () => {
      loadDashboard();
      loadExams();
      loadAssignments();
      loadResults();
      loadProfile();
      if (user.role === "student") {
        loadFlashcards();
        loadTakeExam();
      } else {
        loadSections();
        loadAnalytics();
      }
      if (user.role === "admin") {
        loadAdminDashboard();
      }
      loadAssignmentDetail();
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(warmChunks, { timeout: 1500 });
      return () => window.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warmChunks, 800);
    return () => window.clearTimeout(timer);
  }, [user]);

  return (
    <BrowserRouter>
      <ThemePalettePanel />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<Landing />} />

          <Route
            path="/login"
            element={
              <PublicRoute>
                <Login />
              </PublicRoute>
            }
          />

          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardEntry />} />
            <Route path="/profile" element={<Profile />} />

            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={["admin"]}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/sections"
              element={
                <ProtectedRoute allowedRoles={["teacher", "admin"]}>
                  <Sections />
                </ProtectedRoute>
              }
            />

            <Route
              path="/exams"
              element={
                <ProtectedRoute allowedRoles={["teacher", "admin", "student"]}>
                  <Exams />
                </ProtectedRoute>
              }
            />

            <Route
              path="/flashcards"
              element={
                <ProtectedRoute allowedRoles={["student"]}>
                  <Flashcards />
                </ProtectedRoute>
              }
            />

            <Route path="/assignments" element={<Assignments />} />
            <Route path="/assignments/:id" element={<AssignmentDetail />} />

            <Route
              path="/submissions"
              element={
                <ProtectedRoute allowedRoles={["teacher", "admin"]}>
                  <Results />
                </ProtectedRoute>
              }
            />
            <Route path="/results" element={<Results />} />
            <Route path="/results/:id" element={<Results />} />

            <Route
              path="/analytics/:id"
              element={
                <ProtectedRoute allowedRoles={["teacher", "admin"]}>
                  <Analytics />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route
            path="/exam/:id"
            element={
              <ProtectedRoute allowedRoles={["student"]}>
                <TakeExam />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
};

const App = () => {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AppProvider>
            <AppContent />
          </AppProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;
