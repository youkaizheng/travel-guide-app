import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, LockKeyhole, ShieldCheck, User } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';
import '../../admin/admin.css';

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { isLoggedIn, role, adminLogin } = useAuthStore();
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (isLoggedIn && role === 'admin') return <Navigate to="/admin" replace />;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!identity.trim() || !password) { setError('请输入管理员账号和密码'); return; }
    setBusy(true); setError('');
    const result = await adminLogin(identity.trim(), password);
    setBusy(false);
    if (result) { setError(result); return; }
    navigate('/admin', { replace: true });
  };

  return <main className="admin-login-page">
    <div className="admin-login-card">
      <div className="admin-login-mark"><ShieldCheck size={30} /></div>
      <p className="admin-login-eyebrow">TRAVEL OPERATIONS</p>
      <h1>管理员登录</h1>
      <p className="admin-login-description">仅限平台管理员使用。普通旅行用户请使用前台登录入口。</p>
      <form onSubmit={submit}>
        {error && <div className="admin-login-error">{error}</div>}
        <label><span>管理员账号 / 邮箱</span><div><User size={17} /><input autoComplete="username" value={identity} onChange={(event) => setIdentity(event.target.value)} placeholder="输入管理员账号" /></div></label>
        <label><span>密码</span><div><LockKeyhole size={17} /><input autoComplete="current-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="输入管理员密码" /><button type="button" onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
        <button className="admin-login-submit" disabled={busy}>{busy ? '正在验证…' : '进入管理后台'}</button>
      </form>
      <Link to="/auth"><ArrowLeft size={14} />返回普通用户登录</Link>
    </div>
  </main>;
}
