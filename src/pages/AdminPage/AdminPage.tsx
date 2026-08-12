import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { LockKeyhole, LogIn } from 'lucide-react';
import { AdminShell } from '../../admin/AdminShell';
import { LocationsPage } from '../../admin/pages/LocationsPage';
import { ModerationPage } from '../../admin/pages/ModerationPage';
import { OverviewPage } from '../../admin/pages/OverviewPage';
import { UsersPage } from '../../admin/pages/UsersPage';
import { SettingsPage } from '../../admin/pages/SettingsPage';
import { useAuthStore } from '../../stores/useAuthStore';
import '../../admin/admin.css';

export function AdminPage() {
  const navigate = useNavigate();
  const { isLoggedIn, role } = useAuthStore();

  if (!isLoggedIn) return <Navigate to="/admin/login" replace />;
  if (role !== 'admin') {
    return <div className="admin-access-denied"><div><span><LockKeyhole size={28} /></span><h1>无法进入管理后台</h1><p>当前账号没有管理员权限。请使用管理员账号登录。</p><button className="admin-button primary" onClick={() => navigate('/auth')}><LogIn size={17} />切换账号</button><button className="admin-text-button" onClick={() => navigate('/')}>返回网站首页</button></div></div>;
  }

  return (
    <Routes>
      <Route element={<AdminShell />}>
        <Route index element={<OverviewPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="locations" element={<LocationsPage />} />
        <Route path="moderation" element={<ModerationPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
}
