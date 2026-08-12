import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { Mail, Lock, User, Eye, EyeOff, ArrowRight, Globe, Sparkles, ShieldCheck } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';

type AuthMode = 'login' | 'register';

export const AuthPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const authLogin = useAuthStore((s) => s.login);
  const authRegister = useAuthStore((s) => s.register);
  const [mode, setMode] = useState<AuthMode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    username: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');

  const isLogin = mode === 'login';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    // Validation
    if (mode === 'register') {
      if (formData.username.length < 2) {
        setError('用户名至少 2 个字符');
        return;
      }
      if (!formData.email) {
        setError('请填写邮箱地址');
        return;
      }
      if (formData.password !== formData.confirmPassword) {
        setError('两次输入的密码不一致');
        return;
      }
      if (formData.password.length < 6) {
        setError('密码长度至少 6 位');
        return;
      }
    }

    // Login validation
    if (mode === 'login') {
      if (!formData.username) {
        setError('请输入用户名');
        return;
      }
      if (!formData.password) {
        setError('请输入密码');
        return;
      }
    }

    setIsLoading(true);

    if (mode === 'login') {
      const loginError = await authLogin(formData.username, formData.password);
      setIsLoading(false);
      if (loginError) {
        setError(loginError);
        return;
      }
    } else {
      const regError = await authRegister(formData.username, formData.email, formData.password);
      setIsLoading(false);
      if (regError) {
        setError(regError);
        return;
      }
    }

    const returnTo = searchParams.get('return');
    navigate(returnTo?.startsWith('/') && !returnTo.startsWith('//') ? returnTo : '/');
  };

  const switchMode = () => {
    setMode(isLogin ? 'register' : 'login');
    setError('');
    setFormData({ email: '', password: '', username: '', confirmPassword: '' });
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 relative z-10">
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
        className="w-full max-w-md"
      >
        {/* Logo / Brand */}
        <div className="text-center mb-8">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-cyan-400 flex items-center justify-center mx-auto mb-4 shadow-[0_0_40px_rgba(124,58,237,0.3)]"
          >
            <Globe size={32} className="text-white" />
          </motion.div>
          <h1 className="text-2xl font-bold text-white mb-1">
            {isLogin ? '欢迎回来' : '创建账号'}
          </h1>
          <p className="text-white/50 text-sm">
            {isLogin ? '登录你的旅行攻略账号' : '开启你的旅行规划之旅'}
          </p>
        </div>

        {/* Form Card */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-6 shadow-[0_20px_60px_rgba(0,0,0,0.3)]">
          <form onSubmit={handleSubmit} className="space-y-4">
            <AnimatePresence mode="wait">
              {error && (
                <motion.div
                  key="error"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 text-red-400 text-sm"
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Username — always visible */}
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" size={18} />
              <input
                type="text"
                placeholder={isLogin ? '用户名 / 邮箱' : '设置用户名'}
                value={formData.username}
                onChange={(e) => setFormData(prev => ({ ...prev, username: e.target.value }))}
                className="w-full pl-12 pr-4 py-3.5 bg-white/5 border border-white/10 rounded-xl text-white placeholder:text-white/30 outline-none focus:border-purple-500/50 focus:shadow-[0_0_20px_rgba(124,58,237,0.15)] transition-all"
              />
            </div>

            {/* Email (register only) */}
            <AnimatePresence>
              {!isLogin && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" size={18} />
                    <input
                      type="email"
                      placeholder="邮箱地址"
                      value={formData.email}
                      onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                      className="w-full pl-12 pr-4 py-3.5 bg-white/5 border border-white/10 rounded-xl text-white placeholder:text-white/30 outline-none focus:border-purple-500/50 focus:shadow-[0_0_20px_rgba(124,58,237,0.15)] transition-all"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Password */}
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" size={18} />
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="密码"
                value={formData.password}
                onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                className="w-full pl-12 pr-12 py-3.5 bg-white/5 border border-white/10 rounded-xl text-white placeholder:text-white/30 outline-none focus:border-purple-500/50 focus:shadow-[0_0_20px_rgba(124,58,237,0.15)] transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70 transition-colors"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {/* Confirm Password (register only) */}
            <AnimatePresence>
              {!isLogin && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" size={18} />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      placeholder="确认密码"
                      value={formData.confirmPassword}
                      onChange={(e) => setFormData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                      className="w-full pl-12 pr-4 py-3.5 bg-white/5 border border-white/10 rounded-xl text-white placeholder:text-white/30 outline-none focus:border-purple-500/50 focus:shadow-[0_0_20px_rgba(124,58,237,0.15)] transition-all"
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Forgot password (login only) */}
            {isLogin && (
              <div className="text-right">
                <Link to="/forgot-password" className="text-sm text-purple-400/70 hover:text-purple-400 transition-colors">
                  忘记密码？
                </Link>
              </div>
            )}

            {/* Submit Button */}
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="submit"
              disabled={isLoading}
              className="w-full py-3.5 bg-gradient-to-r from-purple-500 to-cyan-500 rounded-xl text-white font-medium flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-[0_0_30px_rgba(124,58,237,0.3)] transition-all"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  {isLogin ? '登录' : '注册'}
                  <ArrowRight size={18} />
                </>
              )}
            </motion.button>
          </form>

          {/* Switch Mode — inside card so it's always visible */}
          <p className="text-center mt-5 text-sm text-white/50">
            {isLogin ? '还没有账号？' : '已有账号？'}
            <button
              onClick={switchMode}
              className="text-purple-400 hover:text-purple-300 font-medium ml-1 transition-colors"
            >
              {isLogin ? '立即注册' : '去登录'}
            </button>
          </p>
        </div>

        {/* Back to home */}
        <div className="text-center mt-6">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs text-white/30 hover:text-white/50 transition-colors"
          >
            <Sparkles size={12} />
            返回首页探索旅行攻略
          </Link>
          <span className="mx-3 text-white/15">·</span>
          <Link to="/admin/login" className="inline-flex items-center gap-1 text-xs text-cyan-300/60 hover:text-cyan-200 transition-colors"><ShieldCheck size={12} />管理员登录</Link>
        </div>
      </motion.div>
    </div>
  );
};
