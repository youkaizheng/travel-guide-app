import React, { useState, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield,
  Smartphone,
  Trash2,
  Download,
  FileText,
  ChevronDown,
  MapPin,
  Sparkles,
  Search,
  Monitor,
  Check,
  Loader2,
  type LucideIcon,
} from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';

const STORAGE_KEY = 'travel-privacy-settings';

interface PrivacySettings {
  /** 位置信息开关 */
  location: boolean;
  /** 个性化推荐开关 */
  personalized: boolean;
  /** 搜索历史记录开关 */
  searchHistory: boolean;
}

const DEFAULT_SETTINGS: PrivacySettings = {
  location: true,
  personalized: true,
  searchHistory: true,
};

/** 从 localStorage 读取隐私设置，失败时回退到默认值 */
const loadSettings = (): PrivacySettings => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

/** 将隐私设置持久化到 localStorage */
const saveSettings = (settings: PrivacySettings) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* 存储不可用时静默忽略 */
  }
};

/** 解析当前设备信息（操作系统 + 浏览器） */
const getDeviceInfo = () => {
  const ua = navigator.userAgent;
  let os = '未知设备';
  if (/Windows/i.test(ua)) os = 'Windows 设备';
  else if (/Macintosh|Mac OS/i.test(ua)) os = 'Mac 设备';
  else if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = 'Android 设备';

  let browser = '浏览器';
  if (/Edg/i.test(ua)) browser = 'Edge';
  else if (/Chrome/i.test(ua)) browser = 'Chrome';
  else if (/Firefox/i.test(ua)) browser = 'Firefox';
  else if (/Safari/i.test(ua)) browser = 'Safari';

  return { os, browser };
};

/* ========================================================================
 * 自定义 Toggle 开关组件（不依赖第三方库，framer-motion 弹簧动画）
 * ====================================================================== */
interface ToggleProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  ariaLabel?: string;
}

const Toggle: React.FC<ToggleProps> = ({ checked, onChange, ariaLabel }) => {
  // 轨道 w-12(48px) h-7(28px)，滑块 w-5(20px)，左右各留 4px 间距
  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      whileTap={{ scale: 0.9 }}
      onClick={() => onChange(!checked)}
      className={`relative w-12 h-7 rounded-full transition-colors duration-300 flex-shrink-0 border ${
        checked
          ? 'bg-gradient-to-r from-purple-500 to-cyan-500 border-transparent shadow-[0_0_15px_rgba(124,58,237,0.4)]'
          : 'bg-white/10 border-white/10'
      }`}
    >
      <motion.span
        animate={{ x: checked ? 24 : 4 }}
        transition={{ type: 'spring', stiffness: 500, damping: 32 }}
        className="absolute top-1 left-0 w-5 h-5 rounded-full bg-white shadow-md"
      />
    </motion.button>
  );
};

/* ========================================================================
 * 分区卡片：图标 + 标题 + 内容（glassmorphism）
 * ====================================================================== */
interface SectionCardProps {
  icon: LucideIcon;
  title: string;
  iconBg?: string;
  iconColor?: string;
  delay?: number;
  children: React.ReactNode;
}

const SectionCard: React.FC<SectionCardProps> = ({
  icon: Icon,
  title,
  iconBg = 'bg-purple-500/20',
  iconColor = 'text-purple-400',
  delay = 0,
  children,
}) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ delay }}
    className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.2)]"
  >
    <div className="flex items-center gap-2.5 px-4 pt-4 pb-2">
      <div
        className={`w-8 h-8 rounded-lg flex items-center justify-center ${iconBg}`}
      >
        <Icon size={16} className={iconColor} />
      </div>
      <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
    </div>
    <div className="px-2 pb-2">{children}</div>
  </motion.div>
);

/* ========================================================================
 * 开关行：图标 + 标题 + 描述 + Toggle
 * ====================================================================== */
interface ToggleRowProps {
  icon: LucideIcon;
  label: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  iconBg?: string;
  iconColor?: string;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  icon: Icon,
  label,
  description,
  checked,
  onChange,
  iconBg = 'bg-white/5',
  iconColor = 'text-text-secondary',
}) => (
  <div className="flex items-center gap-3 px-3 py-3 border-b border-white/5 last:border-b-0">
    <div
      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${iconBg}`}
    >
      <Icon size={17} className={iconColor} />
    </div>
    <div className="flex-1 min-w-0">
      <div className="text-sm font-medium text-text-primary">{label}</div>
      <div className="text-xs text-text-muted mt-0.5 leading-relaxed">
        {description}
      </div>
    </div>
    <Toggle checked={checked} onChange={onChange} ariaLabel={label} />
  </div>
);

/* ========================================================================
 * 操作行：图标 + 标题 + 描述 + 按钮
 * ====================================================================== */
interface ActionRowProps {
  icon: LucideIcon;
  label: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  iconBg?: string;
  iconColor?: string;
  loading?: boolean;
  danger?: boolean;
}

const ActionRow: React.FC<ActionRowProps> = ({
  icon: Icon,
  label,
  description,
  actionLabel,
  onAction,
  iconBg = 'bg-white/5',
  iconColor = 'text-text-secondary',
  loading = false,
  danger = false,
}) => (
  <div className="flex items-center gap-3 px-3 py-3 border-b border-white/5 last:border-b-0">
    <div
      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${iconBg}`}
    >
      <Icon size={17} className={iconColor} />
    </div>
    <div className="flex-1 min-w-0">
      <div className="text-sm font-medium text-text-primary">{label}</div>
      <div className="text-xs text-text-muted mt-0.5 leading-relaxed">
        {description}
      </div>
    </div>
    <motion.button
      whileTap={{ scale: 0.95 }}
      onClick={onAction}
      disabled={loading}
      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all flex items-center gap-1 disabled:opacity-50 whitespace-nowrap ${
        danger
          ? 'bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20'
          : 'bg-white/5 border-white/10 text-text-secondary hover:bg-white/10 hover:text-text-primary'
      }`}
    >
      {loading ? <Loader2 size={13} className="animate-spin" /> : actionLabel}
    </motion.button>
  </div>
);

/* ========================================================================
 * 当前设备展示行
 * ====================================================================== */
const DeviceRow: React.FC<{ device: { os: string; browser: string } }> = ({
  device,
}) => (
  <div className="flex items-center gap-3 px-3 py-3.5 border-b border-white/5">
    <div className="w-9 h-9 rounded-xl bg-cyan-500/15 flex items-center justify-center flex-shrink-0">
      <Monitor size={17} className="text-cyan-400" />
    </div>
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-text-primary truncate">
          {device.os}
        </span>
        <span className="px-1.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 text-[10px] font-medium whitespace-nowrap">
          当前设备
        </span>
      </div>
      <div className="text-xs text-text-muted mt-0.5 truncate">
        {device.browser}
      </div>
    </div>
    <div className="flex items-center gap-1.5 flex-shrink-0">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
      <span className="text-xs text-emerald-400">在线</span>
    </div>
  </div>
);

/* ========================================================================
 * 可展开行：点击展开/收起内容
 * ====================================================================== */
interface ExpandableRowProps {
  icon: LucideIcon;
  label: string;
  content: string;
  defaultOpen?: boolean;
}

const ExpandableRow: React.FC<ExpandableRowProps> = ({
  icon: Icon,
  label,
  content,
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-white/5 last:border-b-0">
      <motion.button
        whileTap={{ scale: 0.98 }}
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-3 px-3 py-3.5"
      >
        <div className="w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center flex-shrink-0">
          <Icon size={17} className="text-text-secondary" />
        </div>
        <span className="flex-1 text-left text-sm font-medium text-text-primary">
          {label}
        </span>
        <motion.div
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.25 }}
        >
          <ChevronDown size={16} className="text-text-muted" />
        </motion.div>
      </motion.button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-4">
              <p className="pl-12 text-xs text-text-secondary leading-relaxed whitespace-pre-line">
                {content}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ========================================================================
 * 协议与政策文案
 * ====================================================================== */
const USER_AGREEMENT = `欢迎使用旅行攻略应用（以下简称"本应用"）。在使用本应用前，请您仔细阅读并同意以下条款：

1. 服务内容：本应用为您提供目的地推荐、行程规划、景点收藏及评价等旅行相关服务。

2. 用户责任：您应保证所提供的信息真实有效，不得利用本应用从事任何违法违规活动。

3. 知识产权：本应用内的文字、图片、音频、视频等内容版权归原作者或本应用所有，未经授权不得转载或商用。

4. 服务变更：本应用有权根据运营需要调整或终止部分服务，并将通过应用内通知告知您。

5. 免责声明：本应用提供的攻略及推荐仅供参考，因实际出行产生的损失由用户自行承担。

如对本协议有任何疑问，请通过应用内"帮助与反馈"联系我们。`;

const PRIVACY_POLICY = `我们深知个人信息对您的重要性，本隐私政策说明我们如何收集、使用和保护您的数据：

1. 信息收集：我们会收集您主动提供的账号信息，以及在您授权后获取的位置、搜索及偏好数据，用于提供个性化服务。

2. 信息使用：您的数据仅用于改善使用体验，例如推荐目的地、保存行程与收藏，绝不会出售给第三方。

3. 信息存储：数据存储于本地设备及安全的服务器，我们采取合理的技术手段保障数据安全。

4. 您的权利：您可随时在"隐私安全"中关闭位置、个性化推荐及搜索历史，也可清除缓存或导出您的数据。

5. 信息删除：当您注销账号或主动清除数据时，我们将在合理期限内删除您的个人信息。

我们将持续优化隐私保护措施，保障您的合法权益。`;

/* ========================================================================
 * 主组件
 * ====================================================================== */
export const PrivacySecurityPage: React.FC = () => {
  // 开关状态：从 localStorage 初始化
  const [settings, setSettings] = useState<PrivacySettings>(() =>
    loadSettings()
  );

  // 操作进行中状态
  const [clearingCache, setClearingCache] = useState(false);
  const [clearingLogin, setClearingLogin] = useState(false);

  // 轻量 toast 反馈
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2000);
  }, []);

  const device = useMemo(() => getDeviceInfo(), []);

  /** 更新单个开关并持久化 */
  const updateSetting = useCallback(
    (key: keyof PrivacySettings, value: boolean) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value };
        saveSettings(next);
        return next;
      });
    },
    []
  );

  /** 清除缓存（模拟） */
  const handleClearCache = () => {
    setClearingCache(true);
    window.setTimeout(() => {
      setClearingCache(false);
      showToast('缓存已清除');
    }, 800);
  };

  /** 清除登录记录（模拟） */
  const handleClearLogin = () => {
    setClearingLogin(true);
    window.setTimeout(() => {
      setClearingLogin(false);
      showToast('登录记录已清除');
    }, 800);
  };

  /** 导出我的数据：聚合 localStorage 为 JSON 文件下载 */
  const handleExportData = () => {
    const data: Record<string, unknown> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key);
      try {
        data[key] = val ? JSON.parse(val) : val;
      } catch {
        data[key] = val;
      }
    }
    const payload = JSON.stringify(
      { exportedAt: new Date().toISOString(), data },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `travel-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('数据已导出');
  };

  return (
    <PageContainer>
      <Header showBack title="隐私安全" />

      <div className="pt-16 pb-24 space-y-4">
        {/* 顶部说明 */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-purple-500/15 to-cyan-500/15 border border-purple-500/20 backdrop-blur-xl rounded-2xl p-4 flex items-start gap-3"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500/30 to-cyan-500/30 flex items-center justify-center flex-shrink-0">
            <Shield size={20} className="text-purple-400" />
          </div>
          <div>
            <h2 className="text-base font-bold text-text-primary">
              保护你的隐私安全
            </h2>
            <p className="text-xs text-text-muted mt-1 leading-relaxed">
              在这里管理你的隐私设置、账号安全与个人数据，一切由你掌控。
            </p>
          </div>
        </motion.div>

        {/* 隐私设置 */}
        <SectionCard icon={Shield} title="隐私设置" delay={0.05}>
          <ToggleRow
            icon={MapPin}
            label="位置信息"
            description="允许应用获取你的地理位置，用于推荐附近的目的地"
            checked={settings.location}
            onChange={(v) => updateSetting('location', v)}
            iconBg="bg-cyan-500/15"
            iconColor="text-cyan-400"
          />
          <ToggleRow
            icon={Sparkles}
            label="个性化推荐"
            description="根据你的偏好和浏览记录，提供更贴心的内容推荐"
            checked={settings.personalized}
            onChange={(v) => updateSetting('personalized', v)}
            iconBg="bg-purple-500/15"
            iconColor="text-purple-400"
          />
          <ToggleRow
            icon={Search}
            label="搜索历史记录"
            description="保存你的搜索记录，方便快速回溯查找"
            checked={settings.searchHistory}
            onChange={(v) => updateSetting('searchHistory', v)}
            iconBg="bg-amber-500/15"
            iconColor="text-amber-400"
          />
        </SectionCard>

        {/* 账号安全 */}
        <SectionCard
          icon={Smartphone}
          title="账号安全"
          iconBg="bg-blue-500/20"
          iconColor="text-blue-400"
          delay={0.1}
        >
          <DeviceRow device={device} />
          <ActionRow
            icon={Trash2}
            label="清除登录记录"
            description="移除其他设备的登录痕迹，仅保留当前设备"
            actionLabel="清除"
            onAction={handleClearLogin}
            loading={clearingLogin}
            danger
            iconBg="bg-red-500/15"
            iconColor="text-red-400"
          />
        </SectionCard>

        {/* 数据管理 */}
        <SectionCard
          icon={Download}
          title="数据管理"
          iconBg="bg-emerald-500/20"
          iconColor="text-emerald-400"
          delay={0.15}
        >
          <ActionRow
            icon={Trash2}
            label="清除缓存"
            description="清理应用产生的临时文件，释放存储空间"
            actionLabel="清除"
            onAction={handleClearCache}
            loading={clearingCache}
            iconBg="bg-orange-500/15"
            iconColor="text-orange-400"
          />
          <ActionRow
            icon={Download}
            label="导出我的数据"
            description="将你的本地数据导出为 JSON 文件，方便备份"
            actionLabel="导出"
            onAction={handleExportData}
            iconBg="bg-cyan-500/15"
            iconColor="text-cyan-400"
          />
        </SectionCard>

        {/* 关于 */}
        <SectionCard
          icon={FileText}
          title="关于"
          iconBg="bg-gray-500/20"
          iconColor="text-gray-400"
          delay={0.2}
        >
          <ExpandableRow
            icon={FileText}
            label="用户协议"
            content={USER_AGREEMENT}
          />
          <ExpandableRow icon={Shield} label="隐私政策" content={PRIVACY_POLICY} />
        </SectionCard>
      </div>

      {/* Toast 反馈 */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 20, x: '-50%' }}
            className="fixed bottom-24 left-1/2 z-50 px-4 py-2.5 bg-white/10 backdrop-blur-xl border border-white/15 rounded-xl shadow-lg flex items-center gap-2"
          >
            <Check size={15} className="text-emerald-400" />
            <span className="text-sm text-text-primary">{toast}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </PageContainer>
  );
};

export default PrivacySecurityPage;
