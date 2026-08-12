import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, Eye, EyeOff, Image, KeyRound, LockKeyhole, Save, Settings2, ShieldCheck, Users } from 'lucide-react';
import { adminApi } from '../api';
import { AdminPageHeader, QueryState } from '../components';
import type { AdminSettings } from '../types';

const settingRows: Array<{
  key: keyof Pick<AdminSettings, 'registrationEnabled' | 'maintenanceMode' | 'autoApproveSafeComments' | 'requirePhotoReview'>;
  title: string;
  description: string;
  icon: typeof Users;
}> = [
  { key: 'registrationEnabled', title: '允许新用户注册', description: '关闭后保留现有账号登录，但暂停创建新账号。', icon: Users },
  { key: 'maintenanceMode', title: '维护模式', description: '记录维护状态，便于运营人员统一控制网站公告和发布流程。', icon: LockKeyhole },
  { key: 'autoApproveSafeComments', title: '安全评论自动通过', description: '未发现敏感词、引流或异常格式的评论自动展示。', icon: ShieldCheck },
  { key: 'requirePhotoReview', title: '游客图片需要审核', description: '开启后，游客上传的地点图片经管理员审核后才公开。', icon: Image },
];

export function SettingsPage() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['admin', 'settings'], queryFn: adminApi.settings });
  const [draft, setDraft] = useState<AdminSettings | null>(null);
  const [saved, setSaved] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSaved, setPasswordSaved] = useState(false);
  useEffect(() => { if (query.data?.settings) setDraft(query.data.settings); }, [query.data?.settings]);
  const mutation = useMutation({
    mutationFn: () => adminApi.updateSettings(draft || {}),
    onSuccess: ({ settings }) => {
      setDraft(settings);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
      void client.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
  });
  const passwordMutation = useMutation({
    mutationFn: () => adminApi.changePassword(oldPassword, newPassword),
    onSuccess: () => {
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError('');
      setPasswordSaved(true);
      window.setTimeout(() => setPasswordSaved(false), 3000);
    },
  });
  const submitPassword = () => {
    setPasswordError('');
    if (!oldPassword) return setPasswordError('请输入当前密码');
    if (newPassword.length < 8) return setPasswordError('新密码至少需要 8 个字符');
    if (newPassword === oldPassword) return setPasswordError('新密码不能与当前密码相同');
    if (newPassword !== confirmPassword) return setPasswordError('两次输入的新密码不一致');
    passwordMutation.reset();
    passwordMutation.mutate();
  };

  return <QueryState loading={query.isLoading && !draft} error={query.error as Error | null} onRetry={() => void query.refetch()}>
    <AdminPageHeader eyebrow="SYSTEM SETTINGS" title="系统设置" description="管理平台开放状态、内容审核和默认规划参数" actions={<button className="admin-button primary" disabled={!draft || mutation.isPending} onClick={() => mutation.mutate()}><Save size={16} />{mutation.isPending ? '正在保存…' : '保存设置'}</button>} />
    {draft && <div className="admin-settings-layout">
      <section className="admin-panel admin-settings-card">
        <header><div><h2><Settings2 size={17} />站点基础信息</h2><p>这些信息会作为平台运行和运营展示的默认配置</p></div></header>
        <div className="admin-settings-form">
          <label><span>站点名称</span><input value={draft.siteName} maxLength={40} onChange={(event) => setDraft({ ...draft, siteName: event.target.value })} /></label>
          <label className="full"><span>站点公告</span><textarea value={draft.siteAnnouncement} maxLength={300} placeholder="没有公告时可以留空" onChange={(event) => setDraft({ ...draft, siteAnnouncement: event.target.value })} /></label>
        </div>
      </section>

      <section className="admin-panel admin-settings-card">
        <header><div><h2><ShieldCheck size={17} />权限与审核</h2><p>控制用户注册、评论自动审核和游客图片审核方式</p></div></header>
        <div className="admin-setting-switches">{settingRows.map(({ key, title, description, icon: Icon }) => <label key={key}><span className="admin-setting-icon"><Icon size={18} /></span><span><b>{title}</b><small>{description}</small></span><input type="checkbox" checked={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.checked })} /></label>)}</div>
      </section>

      <section className="admin-panel admin-settings-card">
        <header><div><h2><Database size={17} />内容与规划默认值</h2><p>限制上传大小并设置新行程的默认推荐参数</p></div></header>
        <div className="admin-settings-form three">
          <label><span>图片大小上限（MB）</span><input type="number" min={1} max={20} value={draft.maxUploadSizeMb} onChange={(event) => setDraft({ ...draft, maxUploadSizeMb: Number(event.target.value) })} /></label>
          <label><span>默认推荐天数</span><input type="number" min={1} max={15} value={draft.defaultRecommendedDays} onChange={(event) => setDraft({ ...draft, defaultRecommendedDays: Number(event.target.value) })} /></label>
          <label><span>默认预算类型</span><select value={draft.defaultBudgetLevel} onChange={(event) => setDraft({ ...draft, defaultBudgetLevel: event.target.value as AdminSettings['defaultBudgetLevel'] })}><option value="budget">穷游</option><option value="economy">经济</option><option value="premium">品质</option><option value="luxury">奢华</option></select></label>
        </div>
      </section>
      <section className="admin-panel admin-settings-card admin-password-card">
        <header><div><h2><KeyRound size={17} />管理员密码</h2><p>修改当前管理员账号的登录密码，保存后当前登录状态保持有效</p></div></header>
        <div className="admin-password-form">
          <label><span>当前密码</span><div><input type={showPasswords ? 'text' : 'password'} autoComplete="current-password" value={oldPassword} onChange={(event) => setOldPassword(event.target.value)} placeholder="请输入当前密码" /></div></label>
          <label><span>新密码</span><div><input type={showPasswords ? 'text' : 'password'} autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="至少 8 个字符" /></div></label>
          <label><span>确认新密码</span><div><input type={showPasswords ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="再次输入新密码" /><button type="button" aria-label={showPasswords ? '隐藏密码' : '显示密码'} onClick={() => setShowPasswords((visible) => !visible)}>{showPasswords ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
          <div className="admin-password-actions"><small>建议使用字母、数字和符号组合，不要与其他网站共用密码。</small><button className="admin-button primary" type="button" disabled={passwordMutation.isPending} onClick={submitPassword}><KeyRound size={16} />{passwordMutation.isPending ? '正在修改…' : '修改密码'}</button></div>
        </div>
        {(passwordError || passwordMutation.error) && <div className="admin-inline-error admin-password-message">{passwordError || (passwordMutation.error as Error).message}</div>}
        {passwordSaved && <div className="admin-inline-success admin-password-message"><ShieldCheck size={16} />密码修改成功，下次登录请使用新密码</div>}
      </section>
      {mutation.error && <div className="admin-inline-error">{(mutation.error as Error).message}</div>}
      {saved && <div className="admin-save-toast"><ShieldCheck size={16} />系统设置已保存并立即生效</div>}
    </div>}
  </QueryState>;
}
