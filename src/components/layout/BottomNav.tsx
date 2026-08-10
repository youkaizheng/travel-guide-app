import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, Compass, Map, Heart, User } from 'lucide-react';
import { useAuthStore } from '../../stores/useAuthStore';

const navItems = [
  { path: '/', icon: Home, label: '首页', requireAuth: false },
  { path: '/trips', icon: Map, label: '行程', requireAuth: true },
  { path: '/search', icon: Compass, label: '探索', requireAuth: true },
  { path: '/favorites', icon: Heart, label: '收藏', requireAuth: true },
  { path: '/profile', icon: User, label: '我的', requireAuth: true },
];

export const BottomNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);

  const handleNav = (path: string, requireAuth: boolean) => {
    if (requireAuth && !isLoggedIn) {
      navigate('/auth');
      return;
    }
    navigate(path);
  };

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-black/70 backdrop-blur-xl border-t border-white/10 pb-safe md:hidden">
      <div className="flex items-center justify-around px-2 py-2">
        {navItems.map((item) => {
          const isActive = item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path);
          return (
            <motion.button
              key={item.path}
              whileTap={{ scale: 0.9 }}
              onClick={() => handleNav(item.path, item.requireAuth)}
              className={`relative flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl transition-colors outline-none focus:outline-none focus-visible:outline-none ${
                isActive ? 'text-cyan-400' : 'text-white/40'
              }`}
            >
              <item.icon size={22} strokeWidth={isActive ? 2.5 : 2} />
              <span className="text-[10px] font-medium">{item.label}</span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
};
