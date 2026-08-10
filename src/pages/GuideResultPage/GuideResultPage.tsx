import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { MapPin, Clock, Star, Heart, Map, RotateCcw, Calendar, Wallet, Check, X, MessageSquare, CheckCircle2, Award, ChevronRight, Trash2, RefreshCw, LogOut, Share2, Pencil, ArrowUp, ArrowDown, Users } from 'lucide-react';
import { useGuideStore, type PoiStatus, type SavedGuide } from '../../stores/useGuideStore';
import { useFavoriteStore } from '../../stores/useFavoriteStore';
import { formatPrice, formatPoiPrice, formatPoiRating } from '../../utils/price';
import { getBudgetConfig } from '../../constants/budget';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { PoiReviewModal } from '../../components/PoiReviewModal';
import { VisitorPhotoSection } from '../../components/VisitorPhotoSection';
import { manualSync } from '../../hooks/useDataSync';
import { hasDisplayableSchedule } from '../../utils/guideStats';
import type { POI } from '../../types/poi';
import type { TimeSlot } from '../../types/guide';
import { apiUrl } from '../../api/config';

export const GuideResultPage: React.FC = () => {
  const navigate = useNavigate();
  const { tripId } = useParams();
  const guide = useGuideStore((state) => state.generatedGuide);
  const poiStatuses = useGuideStore((state) => state.poiStatuses);
  const poiReviews = useGuideStore((state) => state.poiReviews);
  const tripReview = useGuideStore((state) => state.tripReview);
  const savedGuides = useGuideStore((state) => state.savedGuides);
  const saveCurrentGuide = useGuideStore((s) => s.saveCurrentGuide);
  const loadSavedGuide = useGuideStore((s) => s.loadSavedGuide);
  const deleteSavedGuide = useGuideStore((s) => s.deleteSavedGuide);
  const setPoiStatus = useGuideStore((s) => s.setPoiStatus);
  const updateCurrentGuide = useGuideStore((s) => s.updateCurrentGuide);
  const [activeDay, setActiveDay] = useState(0);
  const [reviewingPoi, setReviewingPoi] = useState<POI | null>(null);
  const [expanded, setExpanded] = useState(false);
  const autoJumpTriggered = useRef(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [editMode, setEditMode] = useState(false);

  useEffect(() => {
    if (!tripId || guide?.id === tripId) return;
    const saved = savedGuides.find((item) => item.guide.id === tripId);
    if (saved) loadSavedGuide(saved);
  }, [tripId, guide?.id, savedGuides, loadSavedGuide]);
  const displayableSavedGuides = useMemo(
    () => savedGuides.filter(hasDisplayableSchedule),
    [savedGuides]
  );
  const dayPlans = useMemo(
    () => (Array.isArray(guide?.dayPlans) ? guide.dayPlans.filter((day) => Array.isArray(day?.slots)) : []),
    [guide]
  );
  const currentSavedGuide = savedGuides.find((item) => item.guide.id === guide?.id);
  const canEdit = currentSavedGuide?.collaboration?.role !== 'viewer';
  const isOwner = !currentSavedGuide?.collaboration;

  const handleLoadSavedGuide = (savedGuide: SavedGuide) => {
    setActiveDay(0);
    setExpanded(false);
    loadSavedGuide(savedGuide);
  };

  const handleExitGuide = () => {
    // 离开详情前保存当前攻略和完成进度，再回到同一路由下的攻略列表。
    saveCurrentGuide();
    setActiveDay(0);
    setExpanded(false);
    navigate('/trips');
  };

  // 手动同步数据
  const handleManualSync = async () => {
    setIsSyncing(true);
    try {
      const result = await manualSync();
      if (!result.success && result.error !== '同步已取消') {
        window.alert(`同步失败：${result.error || '请检查中央服务是否已启动'}`);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  // Collect all unique POI IDs across all days
  const allPoiIds = useMemo(() => {
    if (!guide) return [];
    const ids = new Set<string>();
    dayPlans.forEach((day) =>
      day.slots.forEach((slot) => {
        if (slot?.poi?.id) ids.add(slot.poi.id);
      })
    );
    return Array.from(ids);
  }, [guide, dayPlans]);

  // Progress stats
  const stats = useMemo(() => {
    const completed = allPoiIds.filter((id) => poiStatuses[id] === 'completed').length;
    const skipped = allPoiIds.filter((id) => poiStatuses[id] === 'skipped').length;
    const total = allPoiIds.length;
    const finished = completed + skipped; // all POIs have a terminal status
    const progress = total > 0 ? Math.round((finished / total) * 100) : 0;
    const allDone = finished === total && total > 0;
    return { completed, skipped, total, finished, progress, allDone };
  }, [allPoiIds, poiStatuses]);

  // Auto-jump to next day when current day is all done
  useEffect(() => {
    if (!guide || autoJumpTriggered.current) return;
    const dayPoiIds = dayPlans[activeDay]?.slots
      .map((slot) => slot?.poi?.id)
      .filter((id): id is string => Boolean(id)) ?? [];
    if (dayPoiIds.length === 0) return;
    const dayAllDone = dayPoiIds.every(
      (id) => poiStatuses[id] === 'completed' || poiStatuses[id] === 'skipped'
    );
    if (dayAllDone && activeDay < dayPlans.length - 1) {
      autoJumpTriggered.current = true;
      const timer = setTimeout(() => {
        setActiveDay((prev) => prev + 1);
        autoJumpTriggered.current = false;
      }, 800);
      return () => clearTimeout(timer);
    } else {
      autoJumpTriggered.current = false;
    }
  }, [poiStatuses, activeDay, guide, dayPlans]);

  useEffect(() => {
    if (dayPlans.length > 0 && activeDay >= dayPlans.length) setActiveDay(0);
  }, [activeDay, dayPlans.length, guide?.id]);

  // Auto-save when all POIs are done
  useEffect(() => {
    if (stats.allDone && guide) {
      saveCurrentGuide();
    }
  }, [stats.allDone, guide, saveCurrentGuide]);

  if (!guide || dayPlans.length === 0) {
    const currentGuideHasNoSchedule = Boolean(guide);
    return (
      <PageContainer>
        <Header showBack title="我的攻略" />
        <div className="pt-16 pb-24">
          {/* Saved Guides */}
          {displayableSavedGuides.length > 0 && (
            <div className="mb-6">
              <h3 className="font-bold text-text-primary mb-3">已保存的攻略</h3>
              <div className="space-y-3">
                {displayableSavedGuides
                  .filter((savedGuide) => savedGuide.guide.id !== guide?.id)
                  .map((sg) => {
                  const completed = Object.values(sg.poiStatuses || {}).filter((s) => s === 'completed').length;
                  const total = Object.keys(sg.poiStatuses || {}).length ||
                    (Array.isArray(sg.guide.dayPlans)
                      ? sg.guide.dayPlans.reduce((sum, day) => sum + (Array.isArray(day?.slots) ? day.slots.length : 0), 0)
                      : 0);
                  return (
                    <motion.div
                      key={sg.guide.id}
                      whileTap={{ scale: 0.98 }}
                      className="flex items-center gap-3 p-4 bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl cursor-pointer"
                      onClick={() => handleLoadSavedGuide(sg)}
                    >
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/30 to-cyan-500/30 flex items-center justify-center flex-shrink-0">
                        <MapPin size={20} className="text-purple-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-text-primary truncate">{sg.guide.cityName} · {sg.guide.days}天行程</div>
                        <div className="text-xs text-text-muted mt-0.5">
                          {completed}/{total} 已完成 · {sg.tripReview ? `${sg.tripReview.rating}星评价` : '未评价'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <button
                          onClick={(e) => { e.stopPropagation(); deleteSavedGuide(sg.guide.id); }}
                          className="p-2 rounded-lg hover:bg-white/10 transition-colors"
                        >
                          <Trash2 size={16} className="text-white/30 hover:text-red-400" />
                        </button>
                        <ChevronRight size={18} className="text-white/30" />
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="text-center">
            <MapPin size={48} className="text-text-muted mx-auto mb-4" />
            <p className="text-text-muted mb-4">
              {currentGuideHasNoSchedule
                ? '这条旧攻略没有可显示的日程详情，请选择其他攻略或重新生成'
                : displayableSavedGuides.length > 0
                  ? '选择一个攻略或创建新的'
                  : '还没有生成攻略'}
            </p>
            <div className="flex flex-col items-center gap-3">
              <Button onClick={() => navigate('/search')}>去搜索目的地</Button>
              <button
                onClick={handleManualSync}
                disabled={isSyncing}
                className="flex items-center gap-1.5 text-sm text-text-muted hover:text-primary transition-colors disabled:opacity-50"
              >
                <RefreshCw size={14} className={isSyncing ? 'animate-spin' : ''} />
                {isSyncing ? '同步中...' : '同步数据'}
              </button>
            </div>
          </div>
        </div>
      </PageContainer>
    );
  }

  const budgetConfig = getBudgetConfig(guide.budgetLevel);
  const dayPlan = dayPlans[activeDay] || dayPlans[0];
  const incompleteDayPoiIds = dayPlan.slots
    .map((slot) => slot?.poi?.id)
    .filter((id): id is string => Boolean(id) && poiStatuses[id] !== 'completed');
  const handleCompleteCurrentDay = () => {
    incompleteDayPoiIds.forEach((poiId) => setPoiStatus(poiId, 'completed'));
  };

  const updateDaySlots = (dayIndex: number, slots: TimeSlot[]) => {
    const dayPlans = guide.dayPlans.map((day, index) => index === dayIndex ? {
      ...day,
      slots,
      estimatedCost: Math.round(slots.reduce((sum, slot) => sum + (Number.isFinite(slot.poi.price) ? slot.poi.price : 0), 0)),
    } : day);
    updateCurrentGuide({ ...guide, dayPlans, totalEstimatedCost: dayPlans.reduce((sum, day) => sum + day.estimatedCost, 0) });
  };

  const moveSlotToDay = (fromDayIndex: number, slotIndex: number, targetDayIndex: number) => {
    if (fromDayIndex === targetDayIndex) return;
    const moving = guide.dayPlans[fromDayIndex]?.slots[slotIndex];
    if (!moving) return;
    const nextPlans = guide.dayPlans.map((day, index) => {
      const slots = index === fromDayIndex ? day.slots.filter((_, itemIndex) => itemIndex !== slotIndex)
        : index === targetDayIndex ? [...day.slots, moving] : day.slots;
      return { ...day, slots, estimatedCost: Math.round(slots.reduce((sum, slot) => sum + (Number.isFinite(slot.poi.price) ? slot.poi.price : 0), 0)) };
    });
    updateCurrentGuide({ ...guide, dayPlans: nextPlans, totalEstimatedCost: nextPlans.reduce((sum, day) => sum + day.estimatedCost, 0) });
  };

  const moveSlotToPool = (dayIndex: number, slotIndex: number) => {
    const moving = guide.dayPlans[dayIndex]?.slots[slotIndex];
    if (!moving) return;
    const nextPlans = guide.dayPlans.map((day, index) => {
      const slots = index === dayIndex ? day.slots.filter((_, itemIndex) => itemIndex !== slotIndex) : day.slots;
      return { ...day, slots, estimatedCost: Math.round(slots.reduce((sum, slot) => sum + (Number.isFinite(slot.poi.price) ? slot.poi.price : 0), 0)) };
    });
    updateCurrentGuide({ ...guide, dayPlans: nextPlans, unscheduledItems: [...(guide.unscheduledItems || []), moving], totalEstimatedCost: nextPlans.reduce((sum, day) => sum + day.estimatedCost, 0) });
  };

  const restoreFromPool = (poolIndex: number, targetDayIndex: number) => {
    const pool = guide.unscheduledItems || [];
    const moving = pool[poolIndex];
    if (!moving) return;
    const nextPlans = guide.dayPlans.map((day, index) => {
      const slots = index === targetDayIndex ? [...day.slots, moving] : day.slots;
      return { ...day, slots, estimatedCost: Math.round(slots.reduce((sum, slot) => sum + (Number.isFinite(slot.poi.price) ? slot.poi.price : 0), 0)) };
    });
    updateCurrentGuide({ ...guide, dayPlans: nextPlans, unscheduledItems: pool.filter((_, index) => index !== poolIndex), totalEstimatedCost: nextPlans.reduce((sum, day) => sum + day.estimatedCost, 0) });
  };

  const shareTrip = async () => {
    saveCurrentGuide();
    try {
      const response = await fetch(apiUrl(`/trips/${encodeURIComponent(guide.id)}/share`), { method: 'POST' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || '创建分享失败');
      const url = `${window.location.origin}${payload.url}`;
      await navigator.clipboard.writeText(url).catch(() => undefined);
      window.prompt('只读分享链接已生成并复制：', url);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : '创建分享失败');
    }
  };

  const inviteFriend = async () => {
    const email = window.prompt('输入已注册好友的邮箱：');
    if (!email?.trim()) return;
    try {
      const response = await fetch(apiUrl(`/trips/${encodeURIComponent(guide.id)}/members`), {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), role: 'editor' }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || '邀请失败');
      window.alert(`已邀请 ${payload.user?.username || email} 共同编辑`);
    } catch (error) { window.alert(error instanceof Error ? error.message : '邀请失败'); }
  };

  // Completed summary card view
  if (stats.allDone && !expanded) {
    return (
      <PageContainer>
        <Header showBack onBack={handleExitGuide} title="我的攻略" />
        <div className="pt-16 pb-24">
          <GuideExitBar onExit={handleExitGuide} />
          {/* Saved Guides */}
          {displayableSavedGuides.filter((sg) => sg.guide.id !== guide.id).length > 0 && (
            <div className="mb-6">
              <h3 className="font-bold text-text-primary mb-3">历史攻略</h3>
              <div className="space-y-3">
                {displayableSavedGuides
                  .filter((sg) => sg.guide.id !== guide.id)
                  .map((sg) => {
                    const completed = Object.values(sg.poiStatuses || {}).filter((s) => s === 'completed').length;
                    const total = Object.keys(sg.poiStatuses || {}).length ||
                      (Array.isArray(sg.guide.dayPlans)
                        ? sg.guide.dayPlans.reduce((sum, day) => sum + (Array.isArray(day?.slots) ? day.slots.length : 0), 0)
                        : 0);
                    return (
                      <motion.div
                        key={sg.guide.id}
                        whileTap={{ scale: 0.98 }}
                        className="flex items-center gap-3 p-4 bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl cursor-pointer"
                        onClick={() => handleLoadSavedGuide(sg)}
                      >
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/30 to-cyan-500/30 flex items-center justify-center flex-shrink-0">
                          <MapPin size={20} className="text-purple-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-text-primary truncate">{sg.guide.cityName} · {sg.guide.days}天行程</div>
                          <div className="text-xs text-text-muted mt-0.5">
                            {completed}/{total} 已完成 · {sg.tripReview ? `${sg.tripReview.rating}星评价` : '未评价'}
                          </div>
                        </div>
                        <ChevronRight size={18} className="text-white/30 flex-shrink-0" />
                      </motion.div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Current completed trip summary card */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-gradient-to-r from-purple-500/10 to-cyan-500/10 border border-purple-500/20 backdrop-blur-xl rounded-2xl overflow-hidden mb-4 cursor-pointer"
            onClick={() => setExpanded(true)}
          >
            <div className="p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xl font-bold text-text-primary">{guide.cityName} · {guide.days}天行程</h2>
                <Badge color={budgetConfig.color} bgColor={budgetConfig.bgColor}>
                  {budgetConfig.name}
                </Badge>
              </div>
              <div className="flex items-center gap-4 text-sm text-text-secondary mb-3">
                <div className="flex items-center gap-1">
                  <Calendar size={14} className="text-primary" />
                  <span>{guide.days}天</span>
                </div>
                <div className="flex items-center gap-1">
                  <Wallet size={14} className="text-primary" />
                  <span>预估 {formatPrice(guide.totalEstimatedCost)}</span>
                </div>
                <div className="flex items-center gap-1">
                  <MapPin size={14} className="text-primary" />
                  <span>{allPoiIds.length} 个地点</span>
                </div>
              </div>
              <div className="mt-2">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-white/50">行程进度</span>
                  <span className="text-white/70">
                    {stats.completed} 完成 · {stats.skipped} 跳过 · {stats.total - stats.finished} 待定
                  </span>
                </div>
                <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-green-500 to-emerald-400 rounded-full" style={{ width: '100%' }} />
                </div>
              </div>
              {/* Trip review stars */}
              {tripReview && (
                <div className="flex items-center gap-1 mt-3">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star key={s} size={14} className={s <= tripReview!.rating ? 'text-yellow-400 fill-yellow-400' : 'text-white/15'} />
                  ))}
                  <span className="text-xs text-white/40 ml-1.5">{tripReview.comment || '已评价'}</span>
                </div>
              )}
              <div className="flex items-center justify-center mt-3 text-xs text-white/40">
                <ChevronRight size={14} /> 点击查看详细攻略
              </div>
            </div>
          </motion.div>

          {/* Actions after completion */}
          <div className="flex gap-3 mt-4">
            <Button variant="outline" className="flex-1" onClick={() => navigate(`/trips/${guide.id}/map`)}>
              <Map size={18} /> 查看地图
            </Button>
            <Button className="flex-1" onClick={() => navigate('/trip-review')}>
              <Star size={18} /> {tripReview ? '查看评价' : '评价行程'}
            </Button>
          </div>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <Header showBack onBack={handleExitGuide} title={`${guide.cityName}攻略`} />

      <div className="pt-16 pb-24">
        <GuideExitBar onExit={handleExitGuide} />
        {/* Summary */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-5 mb-4"
        >
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-bold text-text-primary">{guide.cityName} · {guide.days}天行程</h2>
            <Badge color={budgetConfig.color} bgColor={budgetConfig.bgColor}>
              {budgetConfig.name}
            </Badge>
          </div>
          <div className="flex items-center gap-4 text-sm text-text-secondary mb-3">
            <div className="flex items-center gap-1">
              <Calendar size={14} className="text-primary" />
              <span>{guide.days}天</span>
            </div>
            <div className="flex items-center gap-1">
              <Wallet size={14} className="text-primary" />
              <span>预估 {formatPrice(guide.totalEstimatedCost)}</span>
            </div>
            <div className="flex items-center gap-1">
              <MapPin size={14} className="text-primary" />
              <span>{allPoiIds.length} 个地点</span>
            </div>
          </div>
          <div className="text-xs text-text-muted mb-3">
            总价由下方实际地点逐项相加；住宿按每晚，餐饮和门票按每人计算。
          </div>

          {editMode && canEdit && <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-cyan-400/20 bg-black/20 p-3 md:grid-cols-4">
            <label className="col-span-2 text-[11px] text-white/45">行程名称<input defaultValue={guide.title || `${guide.cityName}${guide.days}天行程`} onBlur={(event) => updateCurrentGuide({ ...guide, title: event.target.value.trim() })} className="mt-1 w-full rounded-lg bg-white/10 px-2 py-1.5 text-sm text-white outline-none" /></label>
            <label className="text-[11px] text-white/45">出发日期<input type="date" defaultValue={guide.startDate || ''} onChange={(event) => updateCurrentGuide({ ...guide, startDate: event.target.value })} className="mt-1 w-full rounded-lg bg-white/10 px-2 py-1.5 text-xs text-white outline-none" /></label>
            <label className="text-[11px] text-white/45">同行人数<input type="number" min={1} max={50} defaultValue={guide.travelers || 1} onChange={(event) => updateCurrentGuide({ ...guide, travelers: Number(event.target.value) || 1 })} className="mt-1 w-full rounded-lg bg-white/10 px-2 py-1.5 text-xs text-white outline-none" /></label>
          </div>}

          {/* Progress Bar */}
          <div className="mt-2">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-white/50">行程进度</span>
              <span className="text-white/70">
                {stats.completed} 完成 · {stats.skipped} 跳过 · {stats.total - stats.finished} 待定
              </span>
            </div>
            <div className="h-2 bg-white/10 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-purple-500 to-cyan-400 rounded-full"
                animate={{ width: `${stats.progress}%` }}
                transition={{ type: 'spring', stiffness: 200, damping: 20 }}
              />
            </div>
          </div>
        </motion.div>

        {/* Day Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-3 -mx-4 px-4 scrollbar-hide mb-4">
          {dayPlans.map((day, i) => {
            const dayPoiIds = day.slots.map((s) => s.poi.id);
            const dayDone = dayPoiIds.filter((id) => poiStatuses[id] === 'completed' || poiStatuses[id] === 'skipped').length;
            const allDayDone = dayDone === dayPoiIds.length && dayPoiIds.length > 0;
            return (
              <motion.button
                key={day.day}
                whileTap={{ scale: 0.95 }}
                onClick={() => setActiveDay(i)}
                className={`flex-shrink-0 px-5 py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center gap-1.5 ${
                  i === activeDay
                    ? 'bg-primary text-white shadow-lg shadow-primary/30'
                    : 'bg-white/10 text-white/70 hover:bg-white/15'
                }`}
              >
                {allDayDone && <CheckCircle2 size={14} className="text-green-400" />}
                第{day.day}天
              </motion.button>
            );
          })}
        </div>

        {/* Timeline */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeDay}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.3 }}
            className="space-y-4"
          >
            {dayPlan.slots.map((slot, i) => <React.Fragment key={`${slot.poi.id}-${i}`}>
              {editMode && canEdit && <div className="flex items-center gap-2 rounded-xl border border-cyan-400/20 bg-cyan-500/10 p-2">
                <input type="time" value={/^\d{2}:\d{2}$/.test(slot.time) ? slot.time : ''} onChange={(event) => updateDaySlots(activeDay, dayPlan.slots.map((item, index) => index === i ? { ...item, time: event.target.value } : item))} className="rounded-lg bg-black/25 px-2 py-1 text-xs text-white outline-none" />
                <input value={slot.note || ''} onChange={(event) => updateDaySlots(activeDay, dayPlan.slots.map((item, index) => index === i ? { ...item, note: event.target.value } : item))} placeholder="添加备注" className="min-w-0 flex-1 rounded-lg bg-black/25 px-2 py-1 text-xs text-white outline-none placeholder:text-white/30" />
                <select value={slot.bookingStatus || 'none'} onChange={(event) => updateDaySlots(activeDay, dayPlan.slots.map((item, index) => index === i ? { ...item, bookingStatus: event.target.value as TimeSlot['bookingStatus'] } : item))} className="rounded-lg bg-slate-900 px-1 py-1 text-xs text-white outline-none"><option value="none">无需预约</option><option value="needed">待预约</option><option value="booked">已预约</option></select>
                <select value="" onChange={(event) => { if (event.target.value) moveSlotToDay(activeDay, i, Number(event.target.value)); }} className="rounded-lg bg-slate-900 px-1 py-1 text-xs text-white outline-none"><option value="">移动到</option>{guide.dayPlans.map((day, index) => index !== activeDay && <option key={day.day} value={index}>第{day.day}天</option>)}</select>
                <button disabled={i === 0} onClick={() => { const next = [...dayPlan.slots]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; updateDaySlots(activeDay, next); }} className="p-1.5 text-white/60 disabled:opacity-20"><ArrowUp size={15} /></button>
                <button disabled={i === dayPlan.slots.length - 1} onClick={() => { const next = [...dayPlan.slots]; [next[i], next[i + 1]] = [next[i + 1], next[i]]; updateDaySlots(activeDay, next); }} className="p-1.5 text-white/60 disabled:opacity-20"><ArrowDown size={15} /></button>
                <button onClick={() => moveSlotToPool(activeDay, i)} className="p-1.5 text-amber-300" title="移入备选池"><Trash2 size={15} /></button>
              </div>}
              <TimeLineCard slot={slot} index={i} status={poiStatuses[slot.poi.id] || 'pending'} hasReview={!!poiReviews[slot.poi.id]} onReview={() => setReviewingPoi(slot.poi)} readOnly={!canEdit} />
            </React.Fragment>)}
          </motion.div>
        </AnimatePresence>

        {editMode && canEdit && (guide.unscheduledItems || []).length > 0 && <div className="mt-5 rounded-2xl border border-dashed border-amber-400/30 bg-amber-500/10 p-4"><h3 className="font-bold text-amber-100">待安排行程池 · {guide.unscheduledItems!.length}</h3><p className="mt-1 text-xs text-white/40">暂时移出的地点不会丢失，可重新加入任意一天。</p><div className="mt-3 space-y-2">{guide.unscheduledItems!.map((slot, index) => <div key={`${slot.poi.id}-${index}`} className="flex items-center gap-2 rounded-xl bg-black/20 p-2"><span className="min-w-0 flex-1 truncate text-sm text-white/75">{slot.poi.name}</span><select defaultValue={activeDay} onChange={(event) => restoreFromPool(index, Number(event.target.value))} className="rounded-lg bg-slate-900 px-2 py-1 text-xs text-white">{guide.dayPlans.map((day, dayIndex) => <option key={day.day} value={dayIndex}>加入第{day.day}天</option>)}</select><button onClick={() => restoreFromPool(index, activeDay)} className="rounded-lg bg-amber-500/20 px-2 py-1 text-xs text-amber-200">加入</button></div>)}</div></div>}

        {/* Complete all stops in the current day */}
        {canEdit && <div className="mt-6">
          <Button
            className="w-full"
            onClick={handleCompleteCurrentDay}
            disabled={incompleteDayPoiIds.length === 0}
          >
            <CheckCircle2 size={18} />
            {incompleteDayPoiIds.length === 0
              ? '本日行程已全部完成'
              : `一键完成本日行程（${incompleteDayPoiIds.length}项）`}
          </Button>
        </div>}

        {/* Actions */}
        <div className="flex gap-3 mt-6">
          <Button variant="outline" className="flex-1" onClick={() => navigate(`/trips/${guide.id}/map`)}>
            <Map size={18} /> 查看地图
          </Button>
          {stats.allDone && (
            <Button className="flex-1" onClick={() => setExpanded(false)}>
              <CheckCircle2 size={18} /> 收起
            </Button>
          )}
          <Button variant="secondary" className="flex-1" onClick={() => navigate('/preferences')}>
            <RotateCcw size={18} /> 重新生成
          </Button>
        </div>
        {canEdit && <div className={`mt-3 grid ${isOwner ? 'grid-cols-3' : 'grid-cols-1'} gap-3`}>
          <Button variant="outline" onClick={() => setEditMode((value) => !value)}><Pencil size={17} />{editMode ? '完成编辑' : '编辑行程'}</Button>
          {isOwner && <Button variant="outline" onClick={shareTrip}><Share2 size={17} />快速分享</Button>}
          {isOwner && <Button variant="outline" onClick={() => navigate(`/trips/${guide.id}/manage`)}><Users size={17} />协作管理</Button>}
        </div>}
      </div>

      {/* POI Review Modal */}
      <PoiReviewModal
        poi={reviewingPoi}
        onClose={() => setReviewingPoi(null)}
      />
    </PageContainer>
  );
};

const GuideExitBar: React.FC<{ onExit: () => void }> = ({ onExit }) => (
  <div className="flex justify-end mb-4">
    <button
      onClick={onExit}
      className="flex items-center gap-2 rounded-xl border border-purple-400/40 bg-purple-500/15 px-4 py-2.5 text-sm font-medium text-purple-200 hover:bg-purple-500/25"
    >
      <LogOut size={17} /> 退出当前攻略
    </button>
  </div>
);

const TimeLineCard: React.FC<{
  slot: { time: string; label: string; poi: POI };
  index: number;
  status: PoiStatus;
  hasReview: boolean;
  onReview: () => void;
  readOnly?: boolean;
}> = ({ slot, index, status, hasReview, onReview, readOnly = false }) => {
  const navigate = useNavigate();
  const setPoiStatus = useGuideStore((s) => s.setPoiStatus);
  const { isFavorite, addFavorite, removeFavorite } = useFavoriteStore();
  const favorite = isFavorite(slot.poi.id);
  const poiImages = Array.isArray(slot.poi.images) ? slot.poi.images : [];
  const poiTags = Array.isArray(slot.poi.platformTags)
    ? slot.poi.platformTags
    : Array.isArray(slot.poi.tags)
      ? slot.poi.tags
      : [];

  const typeColors: Record<string, { bg: string; text: string; label: string }> = {
    spot: { bg: 'bg-blue-500/20', text: 'text-blue-400', label: '景点' },
    hotel: { bg: 'bg-green-500/20', text: 'text-green-400', label: '住宿' },
    restaurant: { bg: 'bg-orange-500/20', text: 'text-orange-400', label: '餐饮' },
  };

  const typeStyle = typeColors[slot.poi.type] || typeColors.spot;
  const scheduleLabel = slot.poi.type === 'restaurant' ? slot.label : typeStyle.label;

  const statusStyles: Record<PoiStatus, { card: string; badge: string; label: string }> = {
    pending: { card: '', badge: '', label: '' },
    completed: {
      card: 'ring-1 ring-green-500/40',
      badge: 'bg-green-500/20 text-green-400',
      label: '已完成',
    },
    skipped: {
      card: 'opacity-50 ring-1 ring-gray-500/30',
      badge: 'bg-gray-500/20 text-gray-400',
      label: '已跳过',
    },
  };

  const st = statusStyles[status];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.1 }}
      className="relative pl-8"
    >
      {/* Timeline dot and line */}
      <div className="absolute left-0 top-0 bottom-0 w-px bg-white/10" />
      <div className={`absolute left-[-5px] top-4 w-3 h-3 rounded-full ${
        status === 'completed' ? 'bg-green-500 border-2 border-green-300' :
        status === 'skipped' ? 'bg-gray-500 border-2 border-gray-400' :
        `${typeStyle.bg} border-2 ${typeStyle.text.replace('text', 'border')}`
      }`} />

      <div className={`bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl overflow-hidden shadow-glass transition-all ${st.card}`}>
        <div className="flex items-center gap-2 px-4 pt-3">
          <span className="text-xs font-medium text-text-muted">{slot.time}</span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${typeStyle.bg} ${typeStyle.text}`}>
            {scheduleLabel}
          </span>
          {status !== 'pending' && (
            <span className={`text-xs px-2 py-0.5 rounded-full ${st.badge}`}>
              {st.label}
            </span>
          )}
        </div>

        <div
          className="p-4 cursor-pointer"
          onClick={() => navigate(`/poi/${slot.poi.id}`)}
        >
          <div className="flex gap-3">
            <img
              src={poiImages[0] || '/favicon.svg'}
              alt={slot.poi.name}
              className="w-20 h-20 rounded-xl object-cover flex-shrink-0"
              loading="lazy"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between">
                <h3 className={`font-bold text-text-primary truncate ${status === 'skipped' ? 'line-through' : ''}`}>{slot.poi.name}</h3>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    favorite ? removeFavorite(slot.poi.id) : addFavorite(slot.poi);
                  }}
                  className="p-1"
                >
                  <Heart
                    size={18}
                    className={favorite ? 'text-red-500 fill-red-500' : 'text-text-muted'}
                  />
                </button>
              </div>
              <div className="flex items-center gap-1 mt-1">
                <Star size={12} className="text-secondary fill-secondary" />
                <span className="text-xs text-text-secondary">{formatPoiRating(slot.poi)}</span>
              </div>
              <div className="flex items-center gap-2 mt-2">
                <span className="text-sm font-medium text-primary">{formatPoiPrice(slot.poi)}</span>
                {slot.poi.duration && (
                  <span className="text-xs text-text-muted flex items-center gap-1">
                    <Clock size={12} /> 约{slot.poi.duration}分钟
                  </span>
                )}
              </div>
              <div className="flex gap-1 mt-2 flex-wrap">
                {poiTags.slice(0, 2).map((tag) => (
                  <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-white/70">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        {!readOnly && <div className="flex items-center gap-2 px-4 pb-3 pt-1 border-t border-white/5">
          {status === 'pending' ? (
            <>
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => setPoiStatus(slot.poi.id, 'completed')}
                className="flex-1 py-2 rounded-xl bg-green-500/20 text-green-400 text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-green-500/30 transition-colors"
              >
                <Check size={16} /> 完成
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => setPoiStatus(slot.poi.id, 'skipped')}
                className="flex-1 py-2 rounded-xl bg-white/5 text-white/50 text-sm font-medium flex items-center justify-center gap-1.5 hover:bg-white/10 transition-colors"
              >
                <X size={16} /> 不想去了
              </motion.button>
            </>
          ) : (
            <>
              <motion.button
                whileTap={{ scale: 0.95 }}
                onClick={() => setPoiStatus(slot.poi.id, 'pending')}
                className="py-2 px-3 rounded-xl bg-white/5 text-white/50 text-xs font-medium hover:bg-white/10 transition-colors"
              >
                撤销
              </motion.button>
              {status === 'completed' && (
                <motion.button
                  whileTap={{ scale: 0.95 }}
                  onClick={onReview}
                  className={`flex-1 py-2 rounded-xl text-sm font-medium flex items-center justify-center gap-1.5 transition-colors ${
                    hasReview
                      ? 'bg-purple-500/20 text-purple-400 hover:bg-purple-500/30'
                      : 'bg-gradient-to-r from-purple-500 to-cyan-500 text-white'
                  }`}
                >
                  <MessageSquare size={16} /> {hasReview ? '查看评价' : '评价'}
                </motion.button>
              )}
            </>
          )}
        </div>}

        <VisitorPhotoSection poi={slot.poi} compact />
      </div>
    </motion.div>
  );
};
