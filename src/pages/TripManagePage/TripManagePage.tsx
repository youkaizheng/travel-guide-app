import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Copy, Link2, LoaderCircle, Shield, Trash2, UserPlus, Users, X } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';
import { Button } from '../../components/ui/Button';
import { apiUrl } from '../../api/config';
import { useGuideStore } from '../../stores/useGuideStore';

type Member = { userId: number; role: 'editor' | 'viewer'; user: { username: string; email: string; avatar?: string } };
type Notice = { tone: 'success' | 'error'; text: string } | null;

export const TripManagePage: React.FC = () => {
  const { tripId = '' } = useParams();
  const navigate = useNavigate();
  const saved = useGuideStore((state) => state.savedGuides.find((item) => item.guide.id === tripId));
  const isLoadingGuides = useGuideStore((state) => state.isLoadingFromServer);
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'editor' | 'viewer'>('editor');
  const [shareUrl, setShareUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [pendingRemoveId, setPendingRemoveId] = useState<number | null>(null);
  const isOwner = !saved?.collaboration;

  const loadMembers = async () => {
    const response = await fetch(apiUrl(`/trips/${encodeURIComponent(tripId)}/members`));
    if (!response.ok) throw new Error('协作成员读取失败');
    setMembers(await response.json());
  };

  const loadShare = async () => {
    const response = await fetch(apiUrl(`/trips/${encodeURIComponent(tripId)}/share`));
    if (!response.ok) throw new Error('分享设置读取失败');
    const payload = await response.json();
    setShareUrl(payload.url ? `${window.location.origin}${payload.url}` : '');
  };

  useEffect(() => {
    if (!saved) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([loadMembers(), ...(isOwner ? [loadShare()] : [])])
      .catch((error) => {
        if (!cancelled) setNotice({ tone: 'error', text: error instanceof Error ? error.message : '分享协作信息读取失败' });
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [tripId, isOwner, Boolean(saved)]);

  const copyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setNotice({ tone: 'success', text: '分享链接已复制' });
    } catch {
      setNotice({ tone: 'error', text: '复制失败，请长按或选中链接手动复制' });
    }
  };

  const createShare = async () => {
    setBusy(true); setNotice(null);
    try {
      const response = await fetch(apiUrl(`/trips/${encodeURIComponent(tripId)}/share`), { method: 'POST' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || '创建分享失败');
      const url = `${window.location.origin}${payload.url}`;
      setShareUrl(url);
      await navigator.clipboard.writeText(url).catch(() => undefined);
      setNotice({ tone: 'success', text: '分享链接已生成并复制；退出后重新进入仍会保留' });
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : '创建分享失败' });
    } finally { setBusy(false); }
  };

  const closeShare = async () => {
    setBusy(true); setNotice(null);
    try {
      const response = await fetch(apiUrl(`/trips/${encodeURIComponent(tripId)}/share`), { method: 'DELETE' });
      if (!response.ok) throw new Error('关闭分享失败');
      setShareUrl(''); setConfirmClose(false);
      setNotice({ tone: 'success', text: '公开分享已关闭，原链接已经失效' });
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : '关闭分享失败' });
    } finally { setBusy(false); }
  };

  const invite = async () => {
    if (!email.trim()) return;
    setBusy(true); setNotice(null);
    try {
      const response = await fetch(apiUrl(`/trips/${encodeURIComponent(tripId)}/members`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), role }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || '邀请失败');
      setEmail(''); await loadMembers();
      setNotice({ tone: 'success', text: `已邀请 ${payload.user?.username || '好友'}，成员信息会在下次进入时自动恢复` });
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : '邀请失败' });
    } finally { setBusy(false); }
  };

  const removeMember = async (userId: number) => {
    setBusy(true); setNotice(null);
    try {
      const response = await fetch(apiUrl(`/trips/${encodeURIComponent(tripId)}/members/${userId}`), { method: 'DELETE' });
      if (!response.ok) throw new Error('移除成员失败');
      setPendingRemoveId(null); await loadMembers();
      setNotice({ tone: 'success', text: '协作成员已移除' });
    } catch (error) {
      setNotice({ tone: 'error', text: error instanceof Error ? error.message : '移除成员失败' });
    } finally { setBusy(false); }
  };

  if (!saved && isLoadingGuides) return <div className="relative z-10 grid min-h-screen place-items-center text-white/60"><LoaderCircle className="animate-spin" /></div>;
  if (!saved) return <div className="relative z-10 grid min-h-screen place-items-center text-white/60">行程不存在</div>;

  return <PageContainer><Header showBack onBack={() => navigate(`/trips/${tripId}`)} title="分享与协作" /><div className="pt-20 pb-24">
    {notice && <div className={`mb-4 rounded-xl border px-4 py-3 text-sm ${notice.tone === 'success' ? 'border-emerald-300/20 bg-emerald-300/10 text-emerald-100' : 'border-red-300/20 bg-red-300/10 text-red-100'}`}>{notice.text}</div>}

    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl">
      <div className="flex items-center gap-2"><Link2 className="text-cyan-300" size={20} /><h2 className="font-bold text-white">只读分享</h2></div>
      <p className="mt-2 text-xs text-white/45">收到链接的人可以查看完整行程和多日路线地图，但不能修改原行程。已经生成的链接会自动保存。</p>
      {loading ? <div className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-white/5 py-4 text-xs text-white/45"><LoaderCircle size={15} className="animate-spin" />正在恢复分享设置…</div> : isOwner ? <>
        {shareUrl ? <div className="mt-4 flex gap-2"><input readOnly value={shareUrl} className="min-w-0 flex-1 rounded-xl bg-black/25 px-3 text-xs text-white/70" /><button onClick={copyShare} className="rounded-xl bg-white/10 p-3 text-white" title="复制链接"><Copy size={16} /></button><button onClick={() => setConfirmClose(true)} className="rounded-xl bg-red-500/15 p-3 text-red-300" title="关闭分享"><X size={16} /></button></div> : <Button className="mt-4 w-full" onClick={createShare} disabled={busy}>{busy ? <LoaderCircle className="animate-spin" size={17} /> : <Link2 size={17} />}生成并复制分享链接</Button>}
        {confirmClose && <div className="mt-3 rounded-xl border border-red-300/20 bg-red-300/[0.07] p-3"><p className="text-xs text-red-100/80">关闭后原分享链接将立即失效，确定继续吗？</p><div className="mt-3 flex gap-2"><Button className="flex-1" onClick={closeShare} disabled={busy}>确认关闭</Button><Button variant="secondary" className="flex-1" onClick={() => setConfirmClose(false)} disabled={busy}>取消</Button></div></div>}
      </> : <p className="mt-4 rounded-xl bg-white/5 p-3 text-xs text-white/45">只有行程所有者可以创建或关闭公开分享。</p>}
    </div>

    <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl">
      <div className="flex items-center gap-2"><Users className="text-purple-300" size={20} /><h2 className="font-bold text-white">共同编辑成员</h2></div>
      <p className="mt-2 text-xs text-white/45">协作成员保存在账号中，退出行程或更换设备后仍会自动恢复。</p>
      {isOwner && <div className="mt-4 grid grid-cols-[1fr_auto] gap-2 md:grid-cols-[1fr_130px_auto]"><input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="好友注册邮箱" className="rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white outline-none" /><select value={role} onChange={(event) => setRole(event.target.value as 'editor' | 'viewer')} className="rounded-xl border border-white/10 bg-slate-900 px-3 text-sm text-white"><option value="editor">可编辑</option><option value="viewer">仅查看</option></select><Button onClick={invite} disabled={busy || !email.trim()}><UserPlus size={17} />邀请</Button></div>}
      <div className="mt-4 space-y-2">{loading ? <div className="rounded-xl border border-dashed border-white/10 py-7 text-center text-xs text-white/35">正在恢复协作成员…</div> : <>{members.map((member) => <div key={member.userId} className="rounded-xl bg-white/5 p-3"><div className="flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-purple-500 to-cyan-400">{member.user.avatar || member.user.username.slice(0, 1)}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-white">{member.user.username}</p><p className="text-xs text-white/35">{member.role === 'editor' ? '可以编辑行程' : '只能查看行程'}</p></div><Shield size={15} className={member.role === 'editor' ? 'text-cyan-300' : 'text-white/30'} />{isOwner && <button onClick={() => setPendingRemoveId(member.userId)} className="rounded-lg p-2 text-red-300 hover:bg-red-500/10"><Trash2 size={15} /></button>}</div>{pendingRemoveId === member.userId && <div className="mt-3 flex items-center justify-end gap-2 border-t border-white/10 pt-3"><span className="mr-auto text-xs text-red-100/70">确定移除这位成员？</span><button onClick={() => setPendingRemoveId(null)} className="rounded-lg px-3 py-1.5 text-xs text-white/55">取消</button><button onClick={() => removeMember(member.userId)} disabled={busy} className="rounded-lg bg-red-500/20 px-3 py-1.5 text-xs text-red-200">确认移除</button></div>}</div>)}{members.length === 0 && <div className="rounded-xl border border-dashed border-white/10 py-7 text-center text-xs text-white/35">还没有协作成员</div>}</>}</div>
    </div>
  </div></PageContainer>;
};
