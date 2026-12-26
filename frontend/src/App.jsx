import { Navigate, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { RequireAuth } from './components/RequireAuth';
import { useAuth } from './hooks/useAuth';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AttemptResultPage } from './pages/AttemptResultPage';
import { HomePage } from './pages/HomePage';
import { LeaderboardPage, LeaderboardsPage } from './pages/LeaderboardPage';
import { LoginPage } from './pages/LoginPage';
import { MessagesPage } from './pages/MessagesPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import { AvailableQuizzesPage } from './pages/student/AvailableQuizzesPage';
import { MyAttemptsPage } from './pages/student/MyAttemptsPage';
import { QuizStartPage } from './pages/student/QuizStartPage';
import { StudentDashboard } from './pages/student/StudentDashboard';
import { TakeQuizPage } from './pages/student/TakeQuizPage';
import { NewQuizPage } from './pages/teacher/NewQuizPage';
import { QuizEditorPage } from './pages/teacher/QuizEditorPage';
import { QuizStatsPage } from './pages/teacher/QuizStatsPage';
import { TeacherDashboard } from './pages/teacher/TeacherDashboard';
import { TeacherQuizzesPage } from './pages/teacher/TeacherQuizzesPage';
import { homePathFor } from './utils/routes';

/** "/": the public home page for visitors, their own dashboard for logged-in users. */
function Home() {
  const { user } = useAuth();
  return user ? <Navigate to={homePathFor(user)} replace /> : <HomePage />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="privacy" element={<PrivacyPage />} />

        {/* Every role */}
        <Route
          path="profile"
          element={
            <RequireAuth>
              <ProfilePage />
            </RequireAuth>
          }
        />

        {/* Students and teachers */}
        {['messages', 'messages/:userId'].map((path) => (
          <Route
            key={path}
            path={path}
            element={
              <RequireAuth role={['student', 'teacher']}>
                <MessagesPage />
              </RequireAuth>
            }
          />
        ))}

        {/* Students */}
        <Route
          path="student"
          element={
            <RequireAuth role="student">
              <StudentDashboard />
            </RequireAuth>
          }
        />
        <Route
          path="student/quizzes"
          element={
            <RequireAuth role="student">
              <AvailableQuizzesPage />
            </RequireAuth>
          }
        />
        <Route
          path="student/attempts"
          element={
            <RequireAuth role="student">
              <MyAttemptsPage />
            </RequireAuth>
          }
        />
        <Route
          path="quizzes/:quizId/start"
          element={
            <RequireAuth role="student">
              <QuizStartPage />
            </RequireAuth>
          }
        />
        <Route
          path="attempts/:attemptId"
          element={
            <RequireAuth role="student">
              <TakeQuizPage />
            </RequireAuth>
          }
        />

        {/* Teachers */}
        <Route
          path="teacher"
          element={
            <RequireAuth role="teacher">
              <TeacherDashboard />
            </RequireAuth>
          }
        />
        <Route
          path="teacher/quizzes"
          element={
            <RequireAuth role="teacher">
              <TeacherQuizzesPage />
            </RequireAuth>
          }
        />
        <Route
          path="teacher/quizzes/new"
          element={
            <RequireAuth role="teacher">
              <NewQuizPage />
            </RequireAuth>
          }
        />
        <Route
          path="teacher/quizzes/:quizId"
          element={
            <RequireAuth role="teacher">
              <QuizEditorPage />
            </RequireAuth>
          }
        />
        <Route
          path="teacher/quizzes/:quizId/stats"
          element={
            <RequireAuth role="teacher">
              <QuizStatsPage />
            </RequireAuth>
          }
        />

        {/* Administrators */}
        <Route
          path="admin"
          element={
            <RequireAuth role="admin">
              <AdminUsersPage />
            </RequireAuth>
          }
        />

        {/* Both roles */}
        <Route
          path="attempts/:attemptId/result"
          element={
            <RequireAuth>
              <AttemptResultPage />
            </RequireAuth>
          }
        />
        <Route
          path="leaderboards"
          element={
            <RequireAuth role={['student', 'teacher']}>
              <LeaderboardsPage />
            </RequireAuth>
          }
        />
        <Route
          path="quizzes/:quizId/leaderboard"
          element={
            <RequireAuth>
              <LeaderboardPage />
            </RequireAuth>
          }
        />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
