import React, { useMemo, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, Navigate } from 'react-router-dom';
import {
  User, Mail, MapPin, Heart, Settings, LogOut,
  ChevronRight, Calendar, Star, Shield, HelpCircle, Bell, X, Check, Camera, Upload, RefreshCw, ShieldCheck
} from 'lucide-react';
import { useAuthStore, AVATAR_PRESETS } from '../../stores/useAuthStore';
import { useGuideStore, type SavedGuide } from '../../stores/useGuideStore';
import { useFavoriteStore } from '../../stores/useFavoriteStore';
import { manualSync } from '../../hooks/useDataSync';
import { getCompletedPlaceIds, hasDisplayableSchedule } from '../../utils/guideStats';

const menuGroups = [
  {
    title: '旅行相关',
    items: [
      { icon: MapPin, label: '我的行程', path: '/trips', color: 'from-purple-500 to-indigo-500' },
      { icon: Heart, label: '我的收藏', path: '/favorites', color: 'from-pink-500 to-rose-500' },
      { icon: Calendar, label: '旅行日历', path: '/travel-calendar', color: 'from-cyan-500 to-blue-500' },
      { icon: Star, label: '我的评价', path: '/reviews', color: 'from-amber-500 to-orange-500' },
    ],
  },
  {
    title: '账号与设置',
    items: [
      { icon: Bell, label: '消息通知', path: '/notifications', color: 'from-green-500 to-emerald-500' },
      { icon: Settings, label: '账号设置', path: '/account-settings', color: 'from-gray-400 to-gray-500' },
      { icon: Shield, label: '隐私安全', path: '/privacy', color: 'from-blue-500 to-indigo-500' },
      { icon: HelpCircle, label: '帮助与反馈', path: '/help', color: 'from-teal-500 to-cyan-500' },
    ],
  },
];

export const ProfilePage: React.FC = () => {
  const navigate = useNavigate();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const username = useAuthStore((s) => s.currentUser);
  const email = useAuthStore((s) => s.email);
  const avatar = useAuthStore((s) => s.avatar);
  const role = useAuthStore((s) => s.role);
  const savedGuides = useGuideStore((s) => s.savedGuides);
  const generatedGuide = useGuideStore((s) => s.generatedGuide);
  const currentPoiStatuses = useGuideStore((s) => s.poiStatuses);
  const favorites = useFavoriteStore((s) => s.favorites);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const validSavedGuides = useMemo(
    () => savedGuides.filter(hasDisplayableSchedule),
    [savedGuides]
  );
  const completedPlaceCount = useMemo(() => {
    const guideProgressById = new Map<string, Pick<SavedGuide, 'guide' | 'poiStatuses'>>(
      validSavedGuides.map((savedGuide) => [savedGuide.guide.id, savedGuide])
    );

    // 当前行程可能还没有退出详情并保存，优先使用它的最新完成状态。
    if (generatedGuide) {
      guideProgressById.set(generatedGuide.id, {
        guide: generatedGuide,
        poiStatuses: currentPoiStatuses,
      });
    }

    return getCompletedPlaceIds(Array.from(guideProgressById.values())).size;
  }, [validSavedGuides, generatedGuide, currentPoiStatuses]);

  const isBase64Avatar = (val: string) => val.startsWith('data:image');

  // 手动同步数据
  const handleSync = async () => {
    setIsSyncing(true);
    try {
      const result = await manualSync();
      window.alert(
        result.success
          ? '数据同步成功'
          : `同步失败：${result.error || '请检查中央服务是否已启动'}`
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const openEdit = () => {
    setEditName(username);
    setEditAvatar(avatar);
    setIsEditing(true);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('请选择图片文件');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      alert('图片大小不能超过 2MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = ev.target?.result as string;
      if (base64) setEditAvatar(base64);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = async () => {
    if (editName.trim().length < 2) return;
    setIsSaving(true);
    const changes: { username?: string; avatar?: string } = {};
    if (editName.trim() !== username) changes.username = editName.trim();
    if (editAvatar !== avatar) changes.avatar = editAvatar;

    if (Object.keys(changes).length > 0) {
      const err = await updateProfile(changes);
      if (err) {
        alert(err);
      }
    }
    setIsSaving(false);
    setIsEditing(false);
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  if (!isLoggedIn) {
    return <Navigate to="/auth" replace />;
  }

  return (
    <div className="min-h-screen pb-24 pt-20 md:pt-24 px-4">
      {/* Profile Header Card */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-6 mb-6 shadow-[0_20px_60px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-center gap-4">
          {/* Avatar */}
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={openEdit}
            className="relative w-20 h-20 rounded-2xl bg-gradient-to-br from-purple-500 to-cyan-400 flex items-center justify-center shadow-[0_0_30px_rgba(124,58,237,0.3)] flex-shrink-0 group overflow-hidden"
          >
            {isBase64Avatar(avatar) ? (
              <img src={avatar} alt="avatar" className="w-full h-full object-cover" />
            ) : (
              <span className="text-4xl">{avatar}</span>
            )}
            <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <Camera size={20} className="text-white" />
            </div>
          </motion.button>

          {/* User Info */}
          <div className="flex-1 min-w-0">
            <motion.button
              whileTap={{ scale: 0.98 }}
              onClick={openEdit}
              className="text-left"
            >
              <h2 className="text-xl font-bold text-white truncate">{username}</h2>
            </motion.button>
            <div className="flex items-center gap-2 mt-1 text-white/50 text-sm">
              <Mail size={14} />
              <span className="truncate">{email}</span>
            </div>
            <div className="flex items-center gap-3 mt-2">
              <span className="px-2.5 py-0.5 bg-purple-500/20 text-purple-300 text-xs rounded-full border border-purple-500/30">
                {role === 'admin' ? '平台管理员' : '旅行达人'}
              </span>
            </div>
          </div>

          {/* Edit Button + Sync Button */}
          <div className="flex items-center gap-2">
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={handleSync}
              disabled={isSyncing}
              className="p-2.5 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 transition-colors disabled:opacity-50"
              title="同步数据"
            >
              <RefreshCw size={18} className={`text-white/50 ${isSyncing ? 'animate-spin' : ''}`} />
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.95 }}
              onClick={openEdit}
              className="p-2.5 bg-white/5 border border-white/10 rounded-xl hover:bg-white/10 transition-colors"
            >
              <User size={18} className="text-white/50" />
            </motion.button>
          </div>
        </div>

        {/* Stats Row */}
        <div className="flex items-center justify-around mt-6 pt-5 border-t border-white/10">
          {(() => {
            // 行程只统计包含实际日程的攻略；足迹统计已完成的去重地点（景点、酒店、餐厅等）。
            const tripCount = validSavedGuides.length;
            const reviewCount = validSavedGuides.reduce(
              (sum, sg) =>
                sum +
                Object.keys(sg.poiReviews || {}).length +
                (sg.tripReview ? 1 : 0),
              0
            );
            return [
              { label: '行程', value: String(tripCount) },
              { label: '收藏', value: String(favorites.length) },
              { label: '评价', value: String(reviewCount) },
              { label: '足迹', value: String(completedPlaceCount) },
            ];
          })().map((stat) => (
            <div key={stat.label} className="text-center">
              <div className="text-xl font-bold text-white">{stat.value}</div>
              <div className="text-xs text-white/40 mt-0.5">{stat.label}</div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Menu Groups */}
      {role === 'admin' && <motion.button initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.98 }} onClick={() => navigate('/admin')} className="mb-6 flex w-full items-center gap-4 rounded-2xl border border-cyan-400/25 bg-gradient-to-r from-cyan-500/15 to-purple-500/15 px-4 py-4 text-left shadow-[0_12px_35px_rgba(6,182,212,0.08)] hover:border-cyan-300/40"><span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-cyan-500 to-purple-500 text-white"><ShieldCheck size={21} /></span><span className="min-w-0 flex-1"><b className="block text-sm text-white">切换到管理后台</b><small className="mt-1 block text-xs text-white/40">管理用户、地点、内容审核与系统设置</small></span><ChevronRight size={17} className="text-cyan-200/60" /></motion.button>}
      {menuGroups.map((group, gi) => (
        <motion.div
          key={group.title}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: gi * 0.1 }}
          className="mb-6"
        >
          <h3 className="text-sm font-medium text-white/40 mb-2 px-1">{group.title}</h3>
          <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.2)]">
            {group.items.map((item, i) => (
              <motion.button
                key={item.label}
                whileTap={{ scale: 0.98 }}
                onClick={() => navigate(item.path)}
                className={`w-full flex items-center gap-4 px-4 py-3.5 hover:bg-white/5 transition-colors ${
                  i < group.items.length - 1 ? 'border-b border-white/5' : ''
                }`}
              >
                <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${item.color} flex items-center justify-center flex-shrink-0`}>
                  <item.icon size={18} className="text-white" />
                </div>
                <span className="flex-1 text-left text-sm text-white/80">{item.label}</span>
                <ChevronRight size={16} className="text-white/20" />
              </motion.button>
            ))}
          </div>
        </motion.div>
      ))}

      {/* Logout Button */}
      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={handleLogout}
        className="w-full py-3.5 bg-white/5 border border-white/10 rounded-2xl text-red-400/70 text-sm font-medium flex items-center justify-center gap-2 hover:bg-red-500/10 hover:border-red-500/20 transition-all mb-6"
      >
        <LogOut size={16} />
        退出登录
      </motion.button>

      {/* App Version */}
      <p className="text-center text-xs text-white/20 mb-4">旅行攻略 v1.0.0</p>

      {/* Edit Profile Modal */}
      <AnimatePresence>
        {isEditing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center px-4"
            onClick={() => setIsEditing(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-white/10 backdrop-blur-xl border border-white/10 rounded-3xl p-6 shadow-[0_20px_60px_rgba(0,0,0,0.5)]"
            >
              {/* Header */}
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-white">编辑资料</h3>
                <button
                  onClick={() => setIsEditing(false)}
                  className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
                >
                  <X size={18} className="text-white/50" />
                </button>
              </div>

              {/* Avatar Preview */}
              <div className="flex justify-center mb-4">
                <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-purple-500 to-cyan-400 flex items-center justify-center shadow-[0_0_30px_rgba(124,58,237,0.3)] overflow-hidden">
                  {isBase64Avatar(editAvatar) ? (
                    <img src={editAvatar} alt="preview" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-5xl">{editAvatar}</span>
                  )}
                </div>
              </div>

              {/* Upload Button */}
              <div className="flex justify-center mb-5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-sm text-white/60 hover:bg-white/10 hover:text-white/80 transition-all"
                >
                  <Upload size={14} />
                  上传图片
                </motion.button>
              </div>

              {/* Avatar Selection */}
              <p className="text-xs text-white/40 mb-2">或选择表情</p>
              <div className="grid grid-cols-8 gap-2 mb-5">
                {AVATAR_PRESETS.map((emoji) => (
                  <motion.button
                    key={emoji}
                    whileTap={{ scale: 0.85 }}
                    onClick={() => setEditAvatar(emoji)}
                    className={`aspect-square rounded-xl flex items-center justify-center text-xl transition-all ${
                      editAvatar === emoji && !isBase64Avatar(editAvatar)
                        ? 'bg-purple-500/30 border-2 border-purple-400 shadow-[0_0_15px_rgba(124,58,237,0.3)]'
                        : 'bg-white/5 border border-white/10 hover:bg-white/10'
                    }`}
                  >
                    {emoji}
                  </motion.button>
                ))}
              </div>

              {/* Username Input */}
              <p className="text-xs text-white/40 mb-2">昵称</p>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={16}
                className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder:text-white/30 outline-none focus:border-purple-500/50 focus:shadow-[0_0_20px_rgba(124,58,237,0.15)] transition-all mb-6"
              />

              {/* Actions */}
              <div className="flex gap-3">
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={() => setIsEditing(false)}
                  className="flex-1 py-3 bg-white/5 border border-white/10 rounded-xl text-white/60 text-sm font-medium hover:bg-white/10 transition-all"
                >
                  取消
                </motion.button>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={handleSave}
                  disabled={isSaving || editName.trim().length < 2}
                  className="flex-1 py-3 bg-gradient-to-r from-purple-500 to-cyan-500 rounded-xl text-white text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-[0_0_30px_rgba(124,58,237,0.3)] transition-all"
                >
                  {isSaving ? (
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <Check size={16} />
                      保存
                    </>
                  )}
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
