import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CalendarDays, Copy, ExternalLink, LoaderCircle, Map, MapPin, Wallet } from 'lucide-react';
import { apiUrl } from '../../api/config';
import { Button } from '../../components/ui/Button';
import { useGuideStore, type SavedGuide } from '../../stores/useGuideStore';
import { formatPrice } from '../../utils/price';
import { useAuthStore } from '../../stores/useAuthStore';

type SharedPayload = SavedGuide & { owner?: { username: string; avatar?: string }; readOnly: true };

export const SharedTripPage: React.FC = () => {
  const { shareToken } = useParams();
  const navigate = useNavigate();
  const [payload, setPayload] = useState<SharedPayload | null>(null);
  const [error, setError] = useState('');
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);

  useEffect(() => {
    fetch(apiUrl(`/shares/${encodeURIComponent(shareToken || '')}`)).then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '读取分享失败');
      return data;
    }).then(setPayload).catch((reason) => setError(reason.message));
  }, [shareToken]);

  if (error) return <div className="relative z-10 grid min-h-screen place-items-center px-4 text-center text-white"><div><MapPin size={42} className="mx-auto mb-3 text-white/30" /><p>{error}</p></div></div>;
  if (!payload) return <div className="relative z-10 grid min-h-screen place-items-center text-white"><LoaderCircle className="animate-spin" /></div>;
  const guide = payload.guide;
  const openMap = () => { useGuideStore.getState().setGeneratedGuide(guide); navigate(`/share/${shareToken}/map`); };
  const copyTrip = () => {
    if (!isLoggedIn) { navigate(`/auth?return=${encodeURIComponent(`/share/${shareToken}`)}`); return; }
    const now = new Date().toISOString();
    const copy = { ...guide, id: `guide-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, title: `${guide.title || `${guide.cityName}${guide.days}天行程`}（复制）`, createdAt: now, updatedAt: now, version: 1 };
    useGuideStore.getState().setGeneratedGuide(copy);
    useGuideStore.getState().saveCurrentGuide();
    navigate(`/trips/${copy.id}`);
  };
  return <main className="relative z-10 min-h-screen px-4 pb-16 pt-8 text-white"><div className="mx-auto max-w-3xl">
    <div className="rounded-3xl border border-white/10 bg-black/45 p-6 backdrop-blur-xl"><p className="text-xs text-cyan-300">{payload.owner?.username || '旅行者'} 分享的只读行程</p><h1 className="mt-2 text-2xl font-bold">{guide.title || `${guide.cityName} · ${guide.days}天行程`}</h1><div className="mt-4 flex flex-wrap gap-4 text-sm text-white/55"><span className="flex items-center gap-1"><CalendarDays size={15} />{guide.days}天</span><span className="flex items-center gap-1"><MapPin size={15} />{guide.dayPlans.reduce((sum, day) => sum + day.slots.length, 0)}个安排</span><span className="flex items-center gap-1"><Wallet size={15} />预计{formatPrice(guide.totalEstimatedCost)}</span></div>{guide.sourceCitations && guide.sourceCitations.length > 0 && <div className="mt-4 flex flex-wrap gap-2 text-xs text-white/45"><span className="text-cyan-200">规划参考：</span>{guide.sourceCitations.slice(0, 6).map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-cyan-200">{source.name}<ExternalLink size={11} /></a>)}</div>}<div className="mt-5 grid grid-cols-2 gap-3"><Button onClick={openMap}><Map size={17} />路线地图</Button><Button variant="outline" onClick={copyTrip}><Copy size={17} />复制为我的行程</Button></div></div>
    <div className="mt-5 space-y-5">{guide.dayPlans.map((day) => <section key={day.day} className="rounded-2xl border border-white/10 bg-black/35 p-4 backdrop-blur"><h2 className="mb-3 text-lg font-bold text-cyan-200">第{day.day}天</h2><div className="space-y-2">{day.slots.map((slot, index) => <div key={`${slot.poi.id}-${index}`} className="flex items-center gap-3 rounded-xl bg-white/5 p-3"><b className="rounded-lg bg-primary/25 px-2 py-1 text-xs">D{day.day}-{index + 1}</b><span className="text-xs text-white/45">{slot.time}</span><span className="min-w-0 flex-1 truncate text-sm">{slot.poi.name}</span><span className="text-xs text-white/35">{slot.label}</span></div>)}</div></section>)}</div>
  </div></main>;
};
