import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Star, MapPin, MessageSquare, Clock, Calendar, Award } from 'lucide-react';
import { useGuideStore } from '../../stores/useGuideStore';
import type { PoiReview, TripReview } from '../../stores/useGuideStore';
import type { Guide } from '../../types/guide';
import type { POI } from '../../types/poi';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';

/**
 * Format an ISO date string into a localized zh-CN date string.
 * Falls back gracefully if the value is not a valid date.
 */
const formatDate = (dateStr: string): string => {
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('zh-CN');
  } catch {
    return dateStr;
  }
};

const typeLabels: Record<string, string> = {
  spot: '景点',
  hotel: '住宿',
  restaurant: '餐饮',
};

/** Render a 5-star row with the given rating filled in. */
const StarRating: React.FC<{ rating: number; size?: number }> = ({ rating, size = 14 }) => (
  <div className="flex items-center gap-0.5">
    {[1, 2, 3, 4, 5].map((s) => (
      <Star
        key={s}
        size={size}
        className={s <= rating ? 'text-yellow-400 fill-yellow-400' : 'text-white/15'}
      />
    ))}
  </div>
);

interface PoiReviewItem {
  poiId: string;
  poi: POI | null;
  cityName: string;
  review: PoiReview;
}

interface TripReviewItem {
  guideId: string;
  cityName: string;
  days: number;
  review: TripReview;
}

const EmptyState: React.FC<{ icon: React.ReactNode; title: string; hint: string }> = ({
  icon,
  title,
  hint,
}) => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    className="flex flex-col items-center justify-center py-16"
  >
    {icon}
    <p className="text-text-muted mt-4">{title}</p>
    <p className="text-sm text-text-muted mt-1 text-center px-8">{hint}</p>
  </motion.div>
);

export const MyReviewsPage: React.FC = () => {
  const savedGuides = useGuideStore((s) => s.savedGuides);
  const generatedGuide = useGuideStore((s) => s.generatedGuide);
  const poiReviews = useGuideStore((s) => s.poiReviews);
  const tripReview = useGuideStore((s) => s.tripReview);

  const [activeTab, setActiveTab] = useState<'poi' | 'trip'>('poi');

  // Build a lookup map: poiId -> { poi, cityName } gathered from generatedGuide
  // and all savedGuides so we can resolve POI info for every review.
  const poiMap = useMemo(() => {
    const map = new Map<string, { poi: POI; cityName: string }>();
    const addGuide = (guide: Guide | null) => {
      if (!guide) return;
      guide.dayPlans.forEach((d) =>
        d.slots.forEach((s) => {
          if (!map.has(s.poi.id)) {
            map.set(s.poi.id, { poi: s.poi, cityName: guide.cityName });
          }
        })
      );
    };
    addGuide(generatedGuide);
    savedGuides.forEach((sg) => addGuide(sg.guide));
    return map;
  }, [generatedGuide, savedGuides]);

  // Collect every POI review from the current session + saved guides, deduped.
  // (Saving a guide copies the current poiReviews, so identical entries are skipped.)
  const poiReviewItems = useMemo<PoiReviewItem[]>(() => {
    const seen = new Set<string>();
    const items: PoiReviewItem[] = [];

    const push = (poiId: string, review: PoiReview) => {
      const key = `${poiId}|${review.reviewedAt}|${review.rating}|${review.comment}`;
      if (seen.has(key)) return;
      seen.add(key);
      const info = poiMap.get(poiId);
      items.push({
        poiId,
        poi: info?.poi ?? null,
        cityName: info?.cityName ?? '未知城市',
        review,
      });
    };

    // Current session reviews (belong to generatedGuide)
    Object.entries(poiReviews).forEach(([poiId, review]) => push(poiId, review));
    // Historical reviews stored in saved guides
    savedGuides.forEach((sg) =>
      Object.entries(sg.poiReviews).forEach(([poiId, review]) => push(poiId, review))
    );

    // Newest first
    items.sort(
      (a, b) => new Date(b.review.reviewedAt).getTime() - new Date(a.review.reviewedAt).getTime()
    );
    return items;
  }, [poiReviews, savedGuides, poiMap]);

  // Collect every trip review from saved guides + current session, deduped.
  const tripReviewItems = useMemo<TripReviewItem[]>(() => {
    const seen = new Set<string>();
    const items: TripReviewItem[] = [];

    const push = (guideId: string, cityName: string, days: number, review: TripReview) => {
      const key = `${guideId}|${review.reviewedAt}|${review.rating}|${review.comment}`;
      if (seen.has(key)) return;
      seen.add(key);
      items.push({ guideId, cityName, days, review });
    };

    savedGuides.forEach((sg) => {
      if (sg.tripReview) {
        push(sg.guide.id, sg.guide.cityName, sg.guide.days, sg.tripReview);
      }
    });
    // Current (in-progress / not yet saved) trip review
    if (tripReview && generatedGuide) {
      push(generatedGuide.id, generatedGuide.cityName, generatedGuide.days, tripReview);
    }

    items.sort(
      (a, b) => new Date(b.review.reviewedAt).getTime() - new Date(a.review.reviewedAt).getTime()
    );
    return items;
  }, [savedGuides, tripReview, generatedGuide]);

  // Top stats: total reviews + average rating across POI & trip reviews.
  const stats = useMemo(() => {
    const ratings = [
      ...poiReviewItems.map((i) => i.review.rating),
      ...tripReviewItems.map((i) => i.review.rating),
    ];
    const total = ratings.length;
    const avg = total > 0 ? ratings.reduce((a, b) => a + b, 0) / total : 0;
    return { total, avg };
  }, [poiReviewItems, tripReviewItems]);

  const tabs = [
    { id: 'poi' as const, label: '地点评价', count: poiReviewItems.length },
    { id: 'trip' as const, label: '行程评价', count: tripReviewItems.length },
  ];

  return (
    <PageContainer>
      <Header showBack title="我的评价" />

      <div className="pt-16 pb-24">
        {/* Top stats */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-purple-500/15 to-cyan-500/15 border border-purple-500/20 backdrop-blur-xl rounded-2xl p-5 mb-4"
        >
          <div className="flex items-center justify-around">
            <div className="text-center">
              <div className="flex items-center justify-center mb-1">
                <MessageSquare size={18} className="text-cyan-400" />
              </div>
              <div className="text-2xl font-bold text-text-primary">{stats.total}</div>
              <div className="text-xs text-text-muted mt-0.5">总评价数</div>
            </div>
            <div className="w-px h-12 bg-white/10" />
            <div className="text-center">
              <div className="flex items-center justify-center mb-1">
                <Star size={18} className="text-yellow-400 fill-yellow-400" />
              </div>
              <div className="text-2xl font-bold text-text-primary">
                {stats.total > 0 ? stats.avg.toFixed(1) : '0.0'}
              </div>
              <div className="text-xs text-text-muted mt-0.5">平均评分</div>
            </div>
          </div>
        </motion.div>

        {/* Tabs */}
        <div className="flex gap-2 mb-4 p-1 bg-white/5 border border-white/10 rounded-2xl">
          {tabs.map((tab) => (
            <motion.button
              key={tab.id}
              whileTap={{ scale: 0.95 }}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === tab.id
                  ? 'bg-gradient-to-r from-purple-500 to-cyan-500 text-white shadow-lg'
                  : 'text-white/60 hover:text-white/80'
              }`}
            >
              {tab.label}
              {tab.count > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                    activeTab === tab.id ? 'bg-white/20' : 'bg-white/10'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </motion.button>
          ))}
        </div>

        {/* Tab content */}
        <AnimatePresence mode="wait">
          {activeTab === 'poi' ? (
            <motion.div
              key="poi"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.25 }}
            >
              {poiReviewItems.length === 0 ? (
                <EmptyState
                  icon={<MapPin size={48} className="text-text-muted" />}
                  title="还没有地点评价"
                  hint="完成攻略中的地点后即可对它们进行评价"
                />
              ) : (
                <div className="space-y-3">
                  {poiReviewItems.map((item, i) => (
                    <motion.div
                      key={`${item.poiId}-${item.review.reviewedAt}-${i}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.05, 0.4) }}
                      className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-4"
                    >
                      <div className="flex items-start gap-3">
                        {/* POI image or placeholder */}
                        {item.poi && item.poi.images && item.poi.images[0] ? (
                          <img
                            src={item.poi.images[0]}
                            alt={item.poi.name}
                            className="w-14 h-14 rounded-xl object-cover flex-shrink-0"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0">
                            <MapPin size={20} className="text-text-muted" />
                          </div>
                        )}

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="font-bold text-text-primary truncate">
                                {item.poi?.name ?? '未知地点'}
                              </h3>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="flex items-center gap-1 text-xs text-text-muted">
                                  <MapPin size={11} />
                                  <span className="truncate">{item.cityName}</span>
                                </span>
                                {item.poi && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-white/60">
                                    {typeLabels[item.poi.type] ?? item.poi.type}
                                  </span>
                                )}
                              </div>
                            </div>
                            <StarRating rating={item.review.rating} />
                          </div>

                          {/* Comment */}
                          {item.review.comment ? (
                            <div className="flex items-start gap-1.5 mt-2.5 text-sm text-text-secondary">
                              <MessageSquare size={13} className="text-purple-400 flex-shrink-0 mt-0.5" />
                              <p className="leading-relaxed break-words">{item.review.comment}</p>
                            </div>
                          ) : (
                            <p className="text-xs text-text-muted mt-2 italic">未填写留言</p>
                          )}

                          {/* Reviewed time */}
                          <div className="flex items-center gap-1 mt-2.5 text-xs text-text-muted">
                            <Clock size={11} />
                            <span>{formatDate(item.review.reviewedAt)}</span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="trip"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.25 }}
            >
              {tripReviewItems.length === 0 ? (
                <EmptyState
                  icon={<Award size={48} className="text-text-muted" />}
                  title="还没有行程评价"
                  hint="完成一次行程后即可对整体行程进行评价"
                />
              ) : (
                <div className="space-y-3">
                  {tripReviewItems.map((item, i) => (
                    <motion.div
                      key={`${item.guideId}-${item.review.reviewedAt}-${i}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.05, 0.4) }}
                      className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500/30 to-cyan-500/30 flex items-center justify-center flex-shrink-0">
                            <MapPin size={18} className="text-purple-400" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-bold text-text-primary truncate">{item.cityName}</h3>
                            <div className="flex items-center gap-1 text-xs text-text-muted mt-0.5">
                              <Calendar size={11} />
                              <span>{item.days}天行程</span>
                            </div>
                          </div>
                        </div>
                        <StarRating rating={item.review.rating} size={16} />
                      </div>

                      {/* Comment */}
                      {item.review.comment ? (
                        <div className="flex items-start gap-1.5 mt-3 text-sm text-text-secondary">
                          <MessageSquare size={13} className="text-cyan-400 flex-shrink-0 mt-0.5" />
                          <p className="leading-relaxed break-words">{item.review.comment}</p>
                        </div>
                      ) : (
                        <p className="text-xs text-text-muted mt-3 italic">未填写留言</p>
                      )}

                      {/* Reviewed time */}
                      <div className="flex items-center gap-1 mt-3 text-xs text-text-muted">
                        <Clock size={11} />
                        <span>{formatDate(item.review.reviewedAt)}</span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </PageContainer>
  );
};

export default MyReviewsPage;
