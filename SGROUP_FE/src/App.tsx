import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { AppLayout } from '@/components/app-layout'
import { EmptyState } from '@/components/common'
import { useAuth } from '@/lib/auth'
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, VerifyEmailPage } from '@/pages/auth-pages'
import { DashboardPage } from '@/pages/dashboard'
import { ClassesPage } from '@/pages/classes'
import { GradebookPage } from '@/pages/gradebook'
import { LeaderboardPage } from '@/pages/leaderboard'
import { StatsPage } from '@/pages/stats'
import { GradingPage } from '@/pages/grading'
import { ClassDetailPage } from '@/pages/class-detail'
import { LessonDetailPage, LessonsPage } from '@/pages/lessons'
import { AssignmentDetailPage, AssignmentsPage } from '@/pages/assignments'
import { ProfilePage, UsersPage } from '@/pages/users'

function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="loading-screen" aria-busy="true">
        <span className="row"><Loader2 size={22} className="spin" aria-hidden /> Đang tải…</span>
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}

function RequireAdmin() {
  const { isAdmin } = useAuth()
  return isAdmin ? <Outlet /> : <EmptyState title="Bạn không có quyền truy cập trang này" />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="classes" element={<ClassesPage />} />
          <Route path="classes/:id" element={<ClassDetailPage />} />
          <Route path="classes/:id/gradebook" element={<GradebookPage />} />
          <Route path="lessons" element={<LessonsPage />} />
          <Route path="lessons/:id" element={<LessonDetailPage />} />
          <Route path="assignments" element={<AssignmentsPage />} />
          <Route path="assignments/:id" element={<AssignmentDetailPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="leaderboard" element={<LeaderboardPage />} />
          <Route path="stats" element={<StatsPage />} />
          <Route path="grading" element={<GradingPage />} />
          <Route element={<RequireAdmin />}>
            <Route path="users" element={<UsersPage />} />
          </Route>
          <Route path="*" element={<EmptyState title="Không tìm thấy trang" />} />
        </Route>
      </Route>
    </Routes>
  )
}
