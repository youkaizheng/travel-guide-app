import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Calendar,
  MapPin,
  ChevronRight,
  Clock,
  CheckCircle2,
  CalendarDays,
  Sparkles,
} from 'lucide-react';
import { useGuideStore, type SavedGuide, type PoiStatus } from '../../stores/useGuideStore';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';
import type { DayPlan } from '../../types/guide';

/** 统一的行程项，兼容已保存攻略与当前正在生成的攻略 */
interface TripItem {
  id: string;
  cityName: string;
  days: number;
  createdAt: string;
  dayPlans: DayPlan[];
  poiStatuses: Record<string, PoiStatus>;
  isCurrent: boolean;
  savedGuide: SavedGuide | null;
}

interface ProgressInfo {
  completed: number;
  skipped: number;
  total: number;
  finished: number;
  progress: number;
}

interface DateRange {
  start: Date;
  end: Date;
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/**
 * 解析某一天的计划日期。
 * mock 数据里 dayPlan.date 实际是 "第N天" 这种标签字符串，无法直接当作日期，
 * 因此优先尝试解析，失败时回退到 createdAt + (day - 1) 天来推导真实日期。
 */
const getDayPlanDate = (dayPlan: DayPlan, createdAt: string): Date | null => {
  const parsed = new Date(dayPlan.date);
  if (!isNaN(parsed.getTime())) return parsed;

  const base = new Date(createdAt);
  if (isNaN(base.getTime())) return null;

  const d = new Date(base);
  d.setDate(d.getDate() + (dayPlan.day - 1));
  return d;
};

/** 计算行程的日期范围（首天 ~ 末天） */
const getTripRange = (trip: TripItem): DateRange | null => {
  const times: number[] = [];
  trip.dayPlans.forEach((dp) => {
    const d = getDayPlanDate(dp, trip.createdAt);
    if (d) times.push(d.getTime());
  });
  if (times.length === 0) return null;
  return { start: new Date(Math.min(...times)), end: new Date(Math.max(...times)) };
};

const formatShort = (date: Date): string => {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${m}.${d}`;
};

const formatRange = (start: Date, end: Date): string => {
  if (start.getTime() === end.getTime()) return formatShort(start);
  return `${formatShort(start)} - ${formatShort(end)}`;
};

/** 计算行程完成进度 */
const computeProgress = (trip: TripItem): ProgressInfo => {
  const ids = new Set<string>();
  trip.dayPlans.forEach((dp) => dp.slots.forEach((s) => ids.add(s.poi.id)));
  const total = ids.size;
  let completed = 0;
  let skipped = 0;
  ids.forEach((id) => {
    const st = trip.poiStatuses[id];
    if (st === 'completed') completed += 1;
    else if (st === 'skipped') skipped += 1;
  });
  const finished = completed + skipped;
  const progress = total > 0 ? Math.round((finished / total) * 100) : 0;
  return { completed, skipped, total, finished, progress };
};

export const TravelCalendarPage: React.FC = () => {
  const navigate = useNavigate();
  const savedGuides = useGuideStore((s) => s.savedGuides);
  const generatedGuide = useGuideStore((s) => s.generatedGuide);
  const livePoiStatuses = useGuideStore((s) => s.poiStatuses);
  const loadSavedGuide = useGuideStore((s) => s.loadSavedGuide);

  const [selectedDate, setSelectedDate] = useState<number | null>(null);

  const today = useMemo(() => new Date(), []);
  const year = today.getFullYear();
  const month = today.getMonth();

  // 合并已保存攻略与当前正在生成的攻略，按 id 去重
  const trips = useMemo<TripItem[]>(() => {
    const items: TripItem[] = savedGuides.map((sg) => ({
      id: sg.guide.id,
      cityName: sg.guide.cityName,
      days: sg.guide.days,
      createdAt: sg.guide.createdAt,
      dayPlans: sg.guide.dayPlans,
      poiStatuses: sg.poiStatuses,
      isCurrent: false,
      savedGuide: sg,
    }));

    if (
      generatedGuide &&
      !savedGuides.some((sg) => sg.guide.id === generatedGuide.id)
    ) {
      items.push({
        id: generatedGuide.id,
        cityName: generatedGuide.cityName,
        days: generatedGuide.days,
        createdAt: generatedGuide.createdAt,
        dayPlans: generatedGuide.dayPlans,
        poiStatuses: livePoiStatuses,
        isCurrent: true,
        savedGuide: null,
      });
    }

    // 按时间倒序（创建时间最新者优先）
    items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return items;
  }, [savedGuides, generatedGuide, livePoiStatuses]);

  // 当月每日 -> 当天涉及的行程
  const tripDateMap = useMemo(() => {
    const map = new Map<number, TripItem[]>();
    trips.forEach((trip) => {
      trip.dayPlans.forEach((dp) => {
        const d = getDayPlanDate(dp, trip.createdAt);
        if (!d) return;
        if (d.getFullYear() === year && d.getMonth() === month) {
          const day = d.getDate();
          if (!map.has(day)) map.set(day, []);
          map.get(day)!.push(trip);
        }
      });
    });
    return map;
  }, [trips, year, month]);

  // 当月日历网格（含前置空格）
  const cells = useMemo(() => {
    const startWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const arr: (number | null)[] = [];
    for (let i = 0; i < startWeekday; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push(d);
    return arr;
  }, [year, month]);

  const isToday = (day: number) =>
    day === today.getDate() && month === today.getMonth() && year === today.getFullYear();

  const isPastDay = (day: number) => {
    const d = new Date(year, month, day);
    const t = new Date(year, month, today.getDate());
    return d.getTime() < t.getTime();
  };

  const completedTrips = useMemo(
    () => trips.filter((t) => computeProgress(t).progress === 100).length,
    [trips]
  );

  const handleOpenTrip = (trip: TripItem) => {
    // 已保存的攻略需要先载入到当前 store，再跳转
    if (trip.savedGuide) {
      loadSavedGuide(trip.savedGuide);
      navigate(`/trips/${trip.savedGuide.guide.id}`);
    }
  };

  return (
    <PageContainer>
      <Header showBack title="旅行日历" />

      <div className="pt-16 pb-24">
        {/* 月历视图 - compact */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-3 mb-4 shadow-glass"
        >
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Calendar size={14} className="text-purple-300" />
              <h2 className="text-sm font-bold text-text-primary">
                {year}年{month + 1}月
              </h2>
            </div>
            <span className="text-[10px] text-text-muted">{trips.length} 个行程</span>
          </div>

          {/* 星期表头 */}
          <div className="grid grid-cols-7 mb-1">
            {WEEKDAYS.map((w) => (
              <div key={w} className="text-center text-[10px] text-text-muted py-0.5">
                {w}
              </div>
            ))}
          </div>

          {/* 日期网格 */}
          <div className="grid grid-cols-7 gap-y-1">
            {cells.map((day, i) => {
              if (day === null) {
                return <div key={`empty-${i}`} className="h-9" />;
              }
              const dayTrips = tripDateMap.get(day) ?? [];
              const hasTrip = dayTrips.length > 0;
              const past = isPastDay(day);
              const todayCell = isToday(day);
              return (
                <motion.button
                  key={day}
                  whileTap={{ scale: 0.9 }}
                  onClick={() => {
                    setSelectedDate(day === selectedDate ? null : day);
                  }}
                  className={`h-9 rounded-lg flex flex-col items-center justify-center relative transition-colors ${
                    hasTrip ? 'cursor-pointer hover:bg-white/10' : ''
                  } ${selectedDate === day ? 'bg-purple-500/20 ring-1 ring-purple-400/40' : ''}`}
                >
                  <span
                    className={`text-sm leading-none ${
                      todayCell
                        ? 'w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center font-bold'
                        : past
                        ? 'text-white/30'
                        : 'text-white/70'
                    }`}
                  >
                    {day}
                  </span>
                  {hasTrip && !todayCell && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full mt-0.5 ${
                        past
                          ? 'bg-green-400/70'
                          : 'bg-gradient-to-r from-purple-400 to-cyan-400'
                      }`}
                    />
                  )}
                  {todayCell && hasTrip && (
                    <span className="absolute bottom-0.5 w-1.5 h-1.5 rounded-full bg-white" />
                  )}
                </motion.button>
              );
            })}
          </div>
        </motion.div>

        {/* 概览统计 - inline */}
        <div className="flex items-center gap-3 mb-4 px-1">
          <span className="text-xs text-text-muted">共 {trips.length} 个行程</span>
          <span className="text-xs text-green-400">{completedTrips} 已完成</span>
          <span className="text-xs text-cyan-400">{trips.length - completedTrips} 进行中</span>
        </div>

        {/* 行程列表 */}
        {selectedDate !== null ? (
          <div className="mb-3">
            <h3 className="font-bold text-text-primary mb-1">
              {month + 1}月{selectedDate}日 的行程
            </h3>
            <span className="text-xs text-text-muted">点击日期取消筛选</span>
          </div>
        ) : (
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-text-primary">所有行程</h3>
            <span className="text-xs text-text-muted">按时间倒序</span>
          </div>
        )}

        {(() => {
          const displayedTrips = selectedDate !== null
            ? (tripDateMap.get(selectedDate) ?? [])
            : trips;

          if (displayedTrips.length === 0) {
            return selectedDate !== null ? (
              <div className="flex flex-col items-center justify-center py-12">
                <CalendarDays size={40} className="text-text-muted mb-3" />
                <p className="text-text-muted text-sm">该日期暂无行程安排</p>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-16">
                <CalendarDays size={48} className="text-text-muted mb-4" />
                <p className="text-text-muted">暂无行程</p>
                <p className="text-sm text-text-muted mt-1">生成攻略后可在此查看旅行日历</p>
              </div>
            );
          }
          return (
          <div className="space-y-3">
              {displayedTrips.map((trip, i) => {
              const range = getTripRange(trip);
              const progress = computeProgress(trip);
              const rangeText = range ? formatRange(range.start, range.end) : '日期未定';
              return (
                <motion.div
                  key={trip.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleOpenTrip(trip)}
                  className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-4 flex items-center gap-3 cursor-pointer hover:border-white/20 hover:bg-white/10 transition-all"
                >
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-purple-500/30 to-cyan-500/30 flex items-center justify-center flex-shrink-0">
                    <MapPin size={20} className="text-purple-300" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-text-primary truncate">{trip.cityName}</h3>
                      <span className="text-xs text-text-muted flex-shrink-0">{trip.days}天</span>
                      {trip.isCurrent && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 flex items-center gap-0.5 flex-shrink-0">
                          <Sparkles size={9} /> 进行中
                        </span>
                      )}
                      {progress.progress === 100 && !trip.isCurrent && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-green-500/20 text-green-400 flex items-center gap-0.5 flex-shrink-0">
                          <CheckCircle2 size={9} /> 已完成
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 mt-1 text-xs text-text-muted">
                      <span className="flex items-center gap-1">
                        <Calendar size={11} /> {rangeText}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock size={11} /> {progress.completed}/{progress.total} 已完成
                      </span>
                    </div>

                    <div className="mt-2 h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <motion.div
                        className="h-full bg-gradient-to-r from-purple-500 to-cyan-400 rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${progress.progress}%` }}
                        transition={{ duration: 0.6, ease: 'easeOut' }}
                      />
                    </div>
                  </div>

                  <ChevronRight size={18} className="text-white/30 flex-shrink-0" />
                </motion.div>
              );
            })}
          </div>
          );
        })()}
      </div>
    </PageContainer>
  );
};

export default TravelCalendarPage;
