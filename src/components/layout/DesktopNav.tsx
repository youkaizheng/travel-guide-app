import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, Search, Map, Heart, Compass, User, LogOut } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';

const navItems = [
  { path: '/', icon: Home, label: '首页', requireAuth: false },
  { path: '/search', icon: Search, label: '搜索', requireAuth: true },
  { path: '/guide', icon: Map, label: '攻略', requireAuth: true },
  { path: '/favorites', icon: Heart, label: '收藏', requireAuth: true },
];

export const DesktopNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const username = useAuthStore((s) => s.currentUser);
  const avatar = useAuthStore((s) => s.avatar);
  const logout = useAuthStore((s) => s.logout);

  const handleNav = (path: string, requireAuth: boolean) => {
    if (requireAuth && !isLoggedIn) {
      navigate('/auth');
      return;
    }
    navigate(path);
  };

  return (
    <header className="hidden md:block fixed top-0 left-0 right-0 z-50 bg-black/60 backdrop-blur-xl border-b border-white/10">
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center">
        {/* Logo / Brand */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 flex-shrink-0"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500 to-cyan-400 flex items-center justify-center shadow-glow">
            <Compass size={20} className="text-white" />
          </div>
          <span className="text-lg font-bold text-white">
            旅行攻略
          </span>
        </motion.button>

        {/* Navigation Links */}
        <nav className="flex items-center justify-between flex-1 mx-16">
          {navItems.map((item) => {
            const isActive =
              item.path === '/'
                ? location.pathname === '/'
                : location.pathname.startsWith(item.path);

            return (
              <motion.button
                key={item.path}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => handleNav(item.path, item.requireAuth)}
                className="relative flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-300 outline-none focus:outline-none focus-visible:outline-none"
                style={{ color: isActive ? 'rgb(34,211,238)' : 'rgba(255,255,255,0.6)' }}
              >
                <item.icon size={18} strokeWidth={isActive ? 2.5 : 2} />
                <span>{item.label}</span>
              </motion.button>
            );
          })}
        </nav>

        {/* Auth Button / User Info */}
        {isLoggedIn ? (
          <div className="flex items-center gap-3">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => navigate('/profile')}
              className="flex items-center gap-2 px-3 py-1.5 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 transition-colors"
            >
              <div className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-500 to-cyan-400 flex items-center justify-center text-sm overflow-hidden">
                {avatar.startsWith('data:image') ? (
                  <img src={avatar} alt="avatar" className="w-full h-full object-cover" />
                ) : (
                  avatar
                )}
              </div>
              <span className="text-sm text-white/80 font-medium">{username}</span>
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                logout();
                navigate('/');
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-white/40 hover:text-white/70 text-sm transition-colors"
              >
              <LogOut size={14} />
              <span>退出</span>
            </motion.button>
          </div>
        ) : (
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => navigate('/auth')}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-500 to-cyan-500 rounded-xl text-white text-sm font-medium shadow-[0_0_20px_rgba(124,58,237,0.2)]"
          >
            <User size={16} />
            <span>登录</span>
          </motion.button>
        )}
      </div>
    </header>
  );
};
