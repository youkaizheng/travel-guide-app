import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  ChevronLeft,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { ReportModal } from './ReportModal';

const navigation = [
  { to: '/admin', label: '运营总览', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: '用户管理', icon: Users },
  { to: '/admin/locations', label: '城市与地点', icon: Building2 },
  { to: '/admin/moderation', label: '评论与图片审核', icon: Images },
];

const pageTitles: Record<string, string> = {
  '/admin': '运营总览',
  '/admin/users': '用户管理',
  '/admin/locations': '城市与地点管理',
  '/admin/moderation': '评论与图片审核',
  '/admin/settings': '系统设置',
};

export function AdminShell() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { currentUser, avatar, logout } = useAuthStore();
  const title = pageTitles[location.pathname] || '管理后台';

  const handleLogout = () => {
    logout();
    navigate('/auth');
  };

  return (
    <div className="admin-root">
      {sidebarOpen && <button className="admin-sidebar-overlay" aria-label="关闭导航" onClick={() => setSidebarOpen(false)} />}
      <aside className={`admin-sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="后台主导航">
        <div className="admin-brand">
          <div className="admin-brand-mark"><ShieldCheck size={21} /></div>
          <div>
            <strong>旅迹管理台</strong>
            <span>Travel Operations</span>
          </div>
          <button className="admin-icon-button admin-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="关闭导航"><X size={19} /></button>
        </div>

        <button className="admin-new-report" type="button" onClick={() => { setReportOpen(true); setSidebarOpen(false); }}><span>＋</span> 新建运营报告</button>

        <nav className="admin-nav-list">
          <p>管理工作台</p>
          {navigation.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={() => setSidebarOpen(false)} className={({ isActive }) => isActive ? 'active' : ''}>
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
          <p>系统</p>
          <NavLink to="/admin/settings" onClick={() => setSidebarOpen(false)} className={({ isActive }) => isActive ? 'active' : ''}><Settings size={18} /><span>系统设置</span></NavLink>
        </nav>

        <div className="admin-sidebar-footer">
          <button type="button" onClick={() => navigate('/')}><ChevronLeft size={17} />返回前台</button>
          <button type="button" onClick={handleLogout}><LogOut size={17} />退出登录</button>
        </div>
      </aside>

      <div className="admin-workspace">
        <header className="admin-topbar">
          <div className="admin-topbar-title">
            <button className="admin-icon-button admin-menu-button" onClick={() => setSidebarOpen(true)} aria-label="打开导航"><Menu size={20} /></button>
            <div><span>旅行攻略平台</span><strong>{title}</strong></div>
          </div>
          <label className="admin-global-search">
            <Search size={16} />
            <input placeholder="全局搜索用户、地点或内容" aria-label="全局搜索" />
            <kbd>⌘ K</kbd>
          </label>
          <div className="admin-topbar-actions">
            <button className="admin-icon-button" aria-label="通知"><Bell size={18} /><i /></button>
            <div className="admin-profile">
              <span>{avatar}</span>
              <div><strong>{currentUser || '管理员'}</strong><small>超级管理员</small></div>
            </div>
          </div>
        </header>
        <main className="admin-main"><Outlet /></main>
      </div>
      {reportOpen && <ReportModal onClose={() => setReportOpen(false)} />}
    </div>
  );
}
