import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Copy, Link2, LoaderCircle, Shield, Trash2, UserPlus, Users, X } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';
import { Button } from '../../components/ui/Button';
import { apiUrl } from '../../api/config';
import { useGuideStore } from '../../stores/useGuideStore';

type Member = { userId: number; role: 'editor' | 'viewer'; user: { username: string; email: string; avatar?: string } };

export const TripManagePage: React.FC = () => {
  const { tripId = '' } = useParams();
  const navigate = useNavigate();
  const saved = useGuideStore((state) => state.savedGuides.find((item) => item.guide.id === tripId));
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'editor' | 'viewer'>('editor');
  const [shareUrl, setShareUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const isOwner = !saved?.collaboration;

  const loadMembers = async () => {
    const response = await fetch(apiUrl(`/trips/${encodeURIComponent(tripId)}/members`));
    if (response.ok) setMembers(await response.json());
  };
  useEffect(() => { loadMembers().catch(() => undefined); }, [tripId]);

  const createShare = async () => {
    setBusy(true);
    try {
      const response = await fetch(apiUrl(`/trips/${encodeURIComponent(tripId)}/share`), { method: 'POST' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || '创建分享失败');
      const url = `${window.location.origin}${payload.url}`;
      setShareUrl(url);
      await navigator.clipboard.writeText(url).catch(() => undefined);
    } catch (error) { window.alert(error instanceof Error ? error.message : '创建分享失败'); }
    finally { setBusy(false); }
  };

  const closeShare = async () => {
    if (!window.confirm('关闭后，原分享链接将立即失效。确定继续吗？')) return;
    const response = await fetch(apiUrl(`/trips/${encodeURIComponent(tripId)}/share`), { method: 'DELETE' });
    if (response.ok) setShareUrl(''); else window.alert('关闭分享失败');
  };

  const invite = async () => {
    if (!email.trim()) return;
    setBusy(true);
    try {
      const response = await fetch(apiUrl(`/trips/${encodeURIComponent(tripId)}/members`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), role }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || '邀请失败');
      setEmail(''); await loadMembers();
    } catch (error) { window.alert(error instanceof Error ? error.message : '邀请失败'); }
    finally { setBusy(false); }
  };

  const removeMember = async (userId: number) => {
    if (!window.confirm('确定移除这位协作成员吗？')) return;
    const response = await fetch(apiUrl(`/trips/${encodeURIComponent(tripId)}/members/${userId}`), { method: 'DELETE' });
    if (response.ok) await loadMembers();
  };

  if (!saved) return <div className="relative z-10 grid min-h-screen place-items-center text-white/60">行程不存在</div>;
  return <PageContainer><Header showBack onBack={() => navigate(`/trips/${tripId}`)} title="分享与协作" /><div className="pt-20 pb-24">
    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl"><div className="flex items-center gap-2"><Link2 className="text-cyan-300" size={20} /><h2 className="font-bold text-white">只读分享</h2></div><p className="mt-2 text-xs text-white/45">收到链接的人可以查看完整行程和多日路线地图，但不能修改原行程。</p>{isOwner ? <>{shareUrl ? <div className="mt-4 flex gap-2"><input readOnly value={shareUrl} className="min-w-0 flex-1 rounded-xl bg-black/25 px-3 text-xs text-white/70" /><button onClick={() => navigator.clipboard.writeText(shareUrl)} className="rounded-xl bg-white/10 p-3 text-white"><Copy size={16} /></button><button onClick={closeShare} className="rounded-xl bg-red-500/15 p-3 text-red-300"><X size={16} /></button></div> : <Button className="mt-4 w-full" onClick={createShare} disabled={busy}>{busy ? <LoaderCircle className="animate-spin" size={17} /> : <Link2 size={17} />}生成并复制分享链接</Button>}</> : <p className="mt-4 rounded-xl bg-white/5 p-3 text-xs text-white/45">只有行程所有者可以创建或关闭公开分享。</p>}</div>

    <div className="mt-5 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl"><div className="flex items-center gap-2"><Users className="text-purple-300" size={20} /><h2 className="font-bold text-white">共同编辑成员</h2></div>{isOwner && <div className="mt-4 grid grid-cols-[1fr_auto] gap-2 md:grid-cols-[1fr_130px_auto]"><input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="好友注册邮箱" className="rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white outline-none" /><select value={role} onChange={(event) => setRole(event.target.value as 'editor' | 'viewer')} className="rounded-xl border border-white/10 bg-slate-900 px-3 text-sm text-white"><option value="editor">可编辑</option><option value="viewer">仅查看</option></select><Button onClick={invite} disabled={busy || !email.trim()}><UserPlus size={17} />邀请</Button></div>}
      <div className="mt-4 space-y-2">{members.map((member) => <div key={member.userId} className="flex items-center gap-3 rounded-xl bg-white/5 p-3"><div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-purple-500 to-cyan-400">{member.user.avatar || member.user.username.slice(0, 1)}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-white">{member.user.username}</p><p className="text-xs text-white/35">{member.role === 'editor' ? '可以编辑行程' : '只能查看行程'}</p></div><Shield size={15} className={member.role === 'editor' ? 'text-cyan-300' : 'text-white/30'} />{isOwner && <button onClick={() => removeMember(member.userId)} className="rounded-lg p-2 text-red-300 hover:bg-red-500/10"><Trash2 size={15} /></button>}</div>)}{members.length === 0 && <div className="rounded-xl border border-dashed border-white/10 py-7 text-center text-xs text-white/35">还没有协作成员</div>}</div>
    </div>
  </div></PageContainer>;
};
