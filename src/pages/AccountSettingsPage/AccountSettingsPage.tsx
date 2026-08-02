import React, { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Lock,
  Camera,
  Check,
  LogOut,
  Upload,
  X,
  Eye,
  EyeOff,
  Mail,
  type LucideIcon,
} from 'lucide-react';
import { useAuthStore, AVATAR_PRESETS } from '../../stores/useAuthStore';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';
import { apiUrl } from '../../api/config';

/** 检查头像是否为上传的 base64 图片 */
const isBase64Avatar = (val: string) => val.startsWith('data:image');

type StatusType = 'success' | 'error';

const StatusMsg: React.FC<{ type: StatusType; children: React.ReactNode }> = ({ type, children }) => (
  <motion.div
    initial={{ opacity: 0, y: -4 }}
    animate={{ opacity: 1, y: 0 }}
    className={`flex items-center gap-1.5 text-xs mt-3 ${
      type === 'success' ? 'text-emerald-400' : 'text-red-400'
    }`}
  >
    {children}
  </motion.div>
);

/** 密码输入框：带显隐切换，定义在模块作用域以避免每次渲染重挂载导致失焦 */
const PasswordInput: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  show: boolean;
  onToggle: () => void;
}> = ({ value, onChange, placeholder, show, onToggle }) => (
  <div className="relative">
    <input
      type={show ? 'text' : 'password'}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full pl-4 pr-11 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder:text-white/30 outline-none focus:border-purple-500/50 focus:shadow-[0_0_20px_rgba(124,58,237,0.15)] transition-all"
    />
    <button
      type="button"
      onClick={onToggle}
      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white/70 transition-colors"
    >
      {show ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  </div>
);

/** 设置分组卡片：统一图标 + 标题 + 描述 + 内容区，glassmorphism 风格 */
const SectionCard: React.FC<{
  icon: LucideIcon;
  title: string;
  desc?: string;
  delay?: number;
  children: React.ReactNode;
}> = ({ icon: Icon, title, desc, delay = 0, children }) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay, duration: 0.4 }}
    className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-5 shadow-[0_10px_30px_rgba(0,0,0,0.2)]"
  >
    <div className="flex items-center gap-3 mb-4">
      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-cyan-400 flex items-center justify-center flex-shrink-0 shadow-[0_0_20px_rgba(124,58,237,0.25)]">
        <Icon size={18} className="text-white" />
      </div>
      <div className="min-w-0">
        <h3 className="text-base font-bold text-white">{title}</h3>
        {desc && <p className="text-xs text-white/40 mt-0.5 truncate">{desc}</p>}
      </div>
    </div>
    {children}
  </motion.div>
);

export const AccountSettingsPage: React.FC = () => {
  const navigate = useNavigate();

  // 账号信息与操作
  const currentUser = useAuthStore((s) => s.currentUser);
  const email = useAuthStore((s) => s.email);
  const avatar = useAuthStore((s) => s.avatar);
  const userId = useAuthStore((s) => s.userId);
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);

  // 昵称相关
  const [nickname, setNickname] = useState(currentUser);
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameMsg, setNameMsg] = useState<{ type: StatusType; text: string } | null>(null);

  // 头像相关
  const [selectedAvatar, setSelectedAvatar] = useState(avatar);
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<{ type: StatusType; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 密码相关
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [pwdMsg, setPwdMsg] = useState<{ type: StatusType; text: string } | null>(null);

  // 未登录直接跳转登录页
  if (!isLoggedIn) {
    navigate('/auth');
    return null;
  }

  /** 修改昵称 */
  const handleSaveNickname = async () => {
    const trimmed = nickname.trim();
    setNameMsg(null);
    if (trimmed.length < 2) {
      setNameMsg({ type: 'error', text: '昵称至少 2 个字符' });
      return;
    }
    if (trimmed === currentUser) {
      setNameMsg({ type: 'error', text: '昵称未变化' });
      return;
    }
    setIsSavingName(true);
    const err = await updateProfile({ username: trimmed });
    setIsSavingName(false);
    if (err) {
      setNameMsg({ type: 'error', text: err });
    } else {
      setNameMsg({ type: 'success', text: '昵称修改成功' });
    }
  };

  /** 上传头像图片（base64） */
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarMsg({ type: 'error', text: '请选择图片文件' });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarMsg({ type: 'error', text: '图片大小不能超过 2MB' });
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const base64 = ev.target?.result as string;
      if (base64) {
        setSelectedAvatar(base64);
        setAvatarMsg(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  /** 保存头像 */
  const handleSaveAvatar = async () => {
    setAvatarMsg(null);
    if (selectedAvatar === avatar) {
      setAvatarMsg({ type: 'error', text: '头像未变化' });
      return;
    }
    setIsSavingAvatar(true);
    const err = await updateProfile({ avatar: selectedAvatar });
    setIsSavingAvatar(false);
    if (err) {
      setAvatarMsg({ type: 'error', text: err });
    } else {
      setAvatarMsg({ type: 'success', text: '头像修改成功' });
    }
  };

  /** 修改密码：先校验旧密码，再 PATCH 新密码 */
  const handleChangePassword = async () => {
    setPwdMsg(null);

    if (!userId) {
      setPwdMsg({ type: 'error', text: '未登录，无法修改密码' });
      return;
    }
    if (!oldPassword) {
      setPwdMsg({ type: 'error', text: '请输入旧密码' });
      return;
    }
    if (newPassword.length < 6) {
      setPwdMsg({ type: 'error', text: '新密码至少 6 位' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdMsg({ type: 'error', text: '两次输入的新密码不一致' });
      return;
    }

    setIsChangingPassword(true);
    try {
      // 1. 校验旧密码
      const checkResp = await fetch(apiUrl(`/users/${userId}`));
      if (!checkResp.ok) {
        setPwdMsg({ type: 'error', text: '获取用户信息失败' });
        setIsChangingPassword(false);
        return;
      }
      const user = await checkResp.json();
      if (user.password !== oldPassword) {
        setPwdMsg({ type: 'error', text: '旧密码错误' });
        setIsChangingPassword(false);
        return;
      }
      if (user.password === newPassword) {
        setPwdMsg({ type: 'error', text: '新密码不能与旧密码相同' });
        setIsChangingPassword(false);
        return;
      }

      // 2. 提交新密码
      const patchResp = await fetch(apiUrl(`/users/${userId}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword }),
      });
      if (!patchResp.ok) {
        setPwdMsg({ type: 'error', text: '密码修改失败，请稍后重试' });
      } else {
        setPwdMsg({ type: 'success', text: '密码修改成功' });
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }
    } catch {
      setPwdMsg({ type: 'error', text: '网络错误，请稍后重试' });
    } finally {
      setIsChangingPassword(false);
    }
  };

  /** 退出登录 */
  const handleLogout = () => {
    logout();
    navigate('/');
  };

  // 各保存按钮的可用状态
  const canSaveName = nickname.trim().length >= 2 && nickname.trim() !== currentUser && !isSavingName;
  const canSaveAvatar = selectedAvatar !== avatar && !isSavingAvatar;
  const canChangePassword =
    !!oldPassword &&
    newPassword.length >= 6 &&
    newPassword === confirmPassword &&
    !isChangingPassword;

  return (
    <PageContainer>
      <Header showBack title="账号设置" />

      <div className="pt-16 pb-24 space-y-5">
        {/* 账号概览 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-5 shadow-[0_10px_30px_rgba(0,0,0,0.2)] flex items-center gap-4"
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500 to-cyan-400 flex items-center justify-center shadow-[0_0_30px_rgba(124,58,237,0.3)] flex-shrink-0 overflow-hidden">
            {isBase64Avatar(avatar) ? (
              <img src={avatar} alt="avatar" className="w-full h-full object-cover" />
            ) : (
              <span className="text-3xl">{avatar}</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold text-white truncate">{currentUser}</h2>
            <div className="flex items-center gap-1.5 mt-1 text-white/50 text-sm">
              <Mail size={14} />
              <span className="truncate">{email}</span>
            </div>
          </div>
        </motion.div>

        {/* 昵称设置 */}
        <SectionCard icon={User} title="修改昵称" desc="设置你的展示名称" delay={0.05}>
          <div className="flex gap-3">
            <input
              type="text"
              value={nickname}
              onChange={(e) => {
                setNickname(e.target.value);
                setNameMsg(null);
              }}
              maxLength={16}
              placeholder="输入新昵称"
              className="flex-1 px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder:text-white/30 outline-none focus:border-purple-500/50 focus:shadow-[0_0_20px_rgba(124,58,237,0.15)] transition-all"
            />
            <motion.button
              whileTap={{ scale: 0.97 }}
              onClick={handleSaveNickname}
              disabled={!canSaveName}
              className="px-5 py-3 bg-gradient-to-r from-purple-500 to-cyan-500 rounded-xl text-white text-sm font-medium flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-[0_0_30px_rgba(124,58,237,0.3)] transition-all flex-shrink-0"
            >
              {isSavingName ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  <Check size={16} />
                  保存
                </>
              )}
            </motion.button>
          </div>
          {nameMsg && (
            <StatusMsg type={nameMsg.type}>
              {nameMsg.type === 'success' ? <Check size={12} /> : <X size={12} />}
              {nameMsg.text}
            </StatusMsg>
          )}
        </SectionCard>

        {/* 头像设置 */}
        <SectionCard icon={Camera} title="修改头像" desc="选择表情或上传图片" delay={0.1}>
          {/* 预览 + 上传 */}
          <div className="flex items-center gap-4 mb-4">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-purple-500 to-cyan-400 flex items-center justify-center shadow-[0_0_30px_rgba(124,58,237,0.3)] flex-shrink-0 overflow-hidden">
              {isBase64Avatar(selectedAvatar) ? (
                <img src={selectedAvatar} alt="preview" className="w-full h-full object-cover" />
              ) : (
                <span className="text-4xl">{selectedAvatar}</span>
              )}
            </div>
            <div className="flex-1">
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
                className="flex items-center gap-2 px-4 py-2.5 bg-white/5 border border-white/10 rounded-xl text-sm text-white/70 hover:bg-white/10 hover:text-white transition-all"
              >
                <Upload size={14} />
                上传图片
              </motion.button>
              <p className="text-xs text-white/30 mt-2">支持 JPG / PNG，不超过 2MB</p>
            </div>
          </div>

          {/* 预设表情 */}
          <p className="text-xs text-white/40 mb-2">或选择表情</p>
          <div className="grid grid-cols-8 gap-2 mb-4">
            {AVATAR_PRESETS.map((emoji) => (
              <motion.button
                key={emoji}
                whileTap={{ scale: 0.85 }}
                onClick={() => {
                  setSelectedAvatar(emoji);
                  setAvatarMsg(null);
                }}
                className={`aspect-square rounded-xl flex items-center justify-center text-xl transition-all ${
                  selectedAvatar === emoji && !isBase64Avatar(selectedAvatar)
                    ? 'bg-purple-500/30 border-2 border-purple-400 shadow-[0_0_15px_rgba(124,58,237,0.3)]'
                    : 'bg-white/5 border border-white/10 hover:bg-white/10'
                }`}
              >
                {emoji}
              </motion.button>
            ))}
          </div>

          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={handleSaveAvatar}
            disabled={!canSaveAvatar}
            className="w-full py-3 bg-gradient-to-r from-purple-500 to-cyan-500 rounded-xl text-white text-sm font-medium flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-[0_0_30px_rgba(124,58,237,0.3)] transition-all"
          >
            {isSavingAvatar ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Check size={16} />
                保存头像
              </>
            )}
          </motion.button>
          {avatarMsg && (
            <StatusMsg type={avatarMsg.type}>
              {avatarMsg.type === 'success' ? <Check size={12} /> : <X size={12} />}
              {avatarMsg.text}
            </StatusMsg>
          )}
        </SectionCard>

        {/* 密码设置 */}
        <SectionCard icon={Lock} title="修改密码" desc="定期更换以保障账号安全" delay={0.15}>
          <div className="space-y-3">
            <PasswordInput
              value={oldPassword}
              onChange={(v) => {
                setOldPassword(v);
                setPwdMsg(null);
              }}
              placeholder="旧密码"
              show={showOld}
              onToggle={() => setShowOld((s) => !s)}
            />
            <PasswordInput
              value={newPassword}
              onChange={(v) => {
                setNewPassword(v);
                setPwdMsg(null);
              }}
              placeholder="新密码（至少 6 位）"
              show={showNew}
              onToggle={() => setShowNew((s) => !s)}
            />
            <PasswordInput
              value={confirmPassword}
              onChange={(v) => {
                setConfirmPassword(v);
                setPwdMsg(null);
              }}
              placeholder="确认新密码"
              show={showConfirm}
              onToggle={() => setShowConfirm((s) => !s)}
            />
          </div>

          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={handleChangePassword}
            disabled={!canChangePassword}
            className="w-full mt-4 py-3 bg-gradient-to-r from-purple-500 to-cyan-500 rounded-xl text-white text-sm font-medium flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-[0_0_30px_rgba(124,58,237,0.3)] transition-all"
          >
            {isChangingPassword ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <Lock size={16} />
                修改密码
              </>
            )}
          </motion.button>
          {pwdMsg && (
            <StatusMsg type={pwdMsg.type}>
              {pwdMsg.type === 'success' ? <Check size={12} /> : <X size={12} />}
              {pwdMsg.text}
            </StatusMsg>
          )}
        </SectionCard>

        {/* 退出登录 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.4 }}
        >
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={handleLogout}
            className="w-full py-3.5 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl text-red-400/80 text-sm font-medium flex items-center justify-center gap-2 hover:bg-red-500/10 hover:border-red-500/20 transition-all"
          >
            <LogOut size={16} />
            退出登录
          </motion.button>
        </motion.div>

        <p className="text-center text-xs text-white/20">旅行攻略 v1.0.0</p>
      </div>
    </PageContainer>
  );
};

export default AccountSettingsPage;
