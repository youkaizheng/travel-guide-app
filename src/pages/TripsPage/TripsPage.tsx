import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Copy, Filter, Import, MapPin, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react';
import { motion } from 'framer-motion';
import { PageContainer } from '../../components/layout/PageContainer';
import { Header } from '../../components/layout/Header';
import { Button } from '../../components/ui/Button';
import { useGuideStore, type SavedGuide } from '../../stores/useGuideStore';
import { hasDisplayableSchedule } from '../../utils/guideStats';
import { formatPrice } from '../../utils/price';

type FilterValue = 'all' | 'ongoing' | 'completed';

const tripProgress = (saved: SavedGuide) => {
  const ids = new Set(saved.guide.dayPlans.flatMap((day) => day.slots.map((slot) => slot.poi.id)));
  const completed = [...ids].filter((id) => saved.poiStatuses[id] === 'completed').length;
  return { completed, total: ids.size, done: ids.size > 0 && completed === ids.size };
};

export const TripsPage: React.FC = () => {
  const navigate = useNavigate();
  const savedGuides = useGuideStore((state) => state.savedGuides);
  const loadSavedGuide = useGuideStore((state) => state.loadSavedGuide);
  const deleteSavedGuide = useGuideStore((state) => state.deleteSavedGuide);
  const duplicateGuide = useGuideStore((state) => state.duplicateGuide);
  const togglePinnedGuide = useGuideStore((state) => state.togglePinnedGuide);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterValue>('all');

  const trips = useMemo(() => savedGuides
    .filter(hasDisplayableSchedule)
    .filter((saved) => {
      const progress = tripProgress(saved);
      if (filter === 'completed' && !progress.done) return false;
      if (filter === 'ongoing' && progress.done) return false;
      const title = saved.guide.title || `${saved.guide.cityName}${saved.guide.days}天行程`;
      return title.toLocaleLowerCase('zh-CN').includes(query.trim().toLocaleLowerCase('zh-CN'));
    })
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
      new Date(b.updatedAt || b.savedAt).getTime() - new Date(a.updatedAt || a.savedAt).getTime()),
  [savedGuides, filter, query]);

  const openTrip = (saved: SavedGuide) => {
    loadSavedGuide(saved);
    navigate(`/trips/${encodeURIComponent(saved.guide.id)}`);
  };

  return (
    <PageContainer>
      <Header showBack title="我的行程" />
      <div className="pt-20 pb-24">
        <div className="grid grid-cols-2 gap-3 mb-5">
          <Button onClick={() => navigate('/search')}><Plus size={18} />新建行程</Button>
          <Button variant="outline" onClick={() => navigate('/trips/import')}><Import size={18} />智能导入</Button>
        </div>

        <div className="flex gap-2 mb-4">
          <label className="flex-1 flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2.5">
            <Search size={16} className="text-white/40" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索城市或行程名称"
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30" />
          </label>
          <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/25 p-1">
            <Filter size={15} className="mx-1 text-white/40" />
            {(['all', 'ongoing', 'completed'] as const).map((value) => (
              <button key={value} onClick={() => setFilter(value)} className={`rounded-lg px-2.5 py-1.5 text-xs ${filter === value ? 'bg-primary text-white' : 'text-white/45'}`}>
                {{ all: '全部', ongoing: '进行中', completed: '已完成' }[value]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {trips.map((saved) => {
            const progress = tripProgress(saved);
            const title = saved.guide.title || `${saved.guide.cityName} · ${saved.guide.days}天行程`;
            return (
              <motion.article key={saved.guide.id} whileTap={{ scale: 0.99 }} onClick={() => openTrip(saved)}
                className="cursor-pointer rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xl">
                <div className="flex gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500/35 to-cyan-500/30">
                    <MapPin size={22} className="text-cyan-300" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate font-bold text-white">{title}</h2>
                      {saved.pinned && <Pin size={13} className="shrink-0 text-amber-300" />}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-white/45">
                      <span className="flex items-center gap-1"><CalendarDays size={12} />{saved.guide.days}天</span>
                      <span>{progress.completed}/{progress.total} 已完成</span>
                      <span>预计 {formatPrice(saved.guide.totalEstimatedCost)}</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-gradient-to-r from-purple-500 to-cyan-400" style={{ width: `${progress.total ? progress.completed / progress.total * 100 : 0}%` }} />
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex justify-end gap-1 border-t border-white/5 pt-2">
                  <button onClick={(event) => { event.stopPropagation(); togglePinnedGuide(saved.guide.id); }} className="rounded-lg p-2 text-white/40 hover:bg-white/10 hover:text-white" title={saved.pinned ? '取消置顶' : '置顶'}>
                    {saved.pinned ? <PinOff size={16} /> : <Pin size={16} />}
                  </button>
                  <button onClick={(event) => { event.stopPropagation(); const id = duplicateGuide(saved.guide.id); if (id) navigate(`/trips/${id}`); }} className="rounded-lg p-2 text-white/40 hover:bg-white/10 hover:text-white" title="复制行程"><Copy size={16} /></button>
                  <button onClick={(event) => { event.stopPropagation(); if (window.confirm('确定删除这条行程吗？')) deleteSavedGuide(saved.guide.id); }} className="rounded-lg p-2 text-white/40 hover:bg-red-500/10 hover:text-red-300" title="删除"><Trash2 size={16} /></button>
                </div>
              </motion.article>
            );
          })}
        </div>

        {trips.length === 0 && (
          <div className="rounded-2xl border border-dashed border-white/15 py-14 text-center text-sm text-white/45">
            {savedGuides.length ? '没有符合条件的行程' : '还没有行程，创建或导入一份攻略吧'}
          </div>
        )}
      </div>
    </PageContainer>
  );
};
