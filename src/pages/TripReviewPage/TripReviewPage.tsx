import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Star, Check, MapPin, Award } from 'lucide-react';
import { useGuideStore } from '../../stores/useGuideStore';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';
import { Button } from '../../components/ui/Button';

export const TripReviewPage: React.FC = () => {
  const navigate = useNavigate();
  const guide = useGuideStore((s) => s.generatedGuide);
  const poiStatuses = useGuideStore((s) => s.poiStatuses);
  const poiReviews = useGuideStore((s) => s.poiReviews);
  const tripReview = useGuideStore((s) => s.tripReview);
  const setTripReview = useGuideStore((s) => s.setTripReview);

  const [rating, setRating] = useState(tripReview?.rating || 0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState(tripReview?.comment || '');
  const [saved, setSaved] = useState(!!tripReview);

  // Collect all POIs and their reviews
  const reviewedPois = useMemo(() => {
    if (!guide) return [];
    const seen = new Map<string, { poi: any; review?: any }>();
    guide.dayPlans.forEach((d) =>
      d.slots.forEach((s) => {
        if (!seen.has(s.poi.id)) {
          seen.set(s.poi.id, {
            poi: s.poi,
            review: poiReviews[s.poi.id],
          });
        }
      })
    );
    return Array.from(seen.values());
  }, [guide, poiReviews]);

  const stats = useMemo(() => {
    const completed = reviewedPois.filter((p) => poiStatuses[p.poi.id] === 'completed').length;
    const skipped = reviewedPois.filter((p) => poiStatuses[p.poi.id] === 'skipped').length;
    return { completed, skipped, total: reviewedPois.length };
  }, [reviewedPois, poiStatuses]);

  if (!guide) {
    return (
      <PageContainer className="flex flex-col items-center justify-center">
        <MapPin size={48} className="text-text-muted mx-auto mb-4" />
        <p className="text-text-muted mb-4">还没有生成攻略</p>
        <Button onClick={() => navigate('/search')}>去搜索目的地</Button>
      </PageContainer>
    );
  }

  const displayRating = hoverRating || rating;

  const handleSave = () => {
    if (rating === 0) return;
    setTripReview({
      rating,
      comment: comment.trim(),
      reviewedAt: new Date().toISOString(),
    });
    setSaved(true);
  };

  return (
    <PageContainer>
      <Header showBack title="行程评价" />

      <div className="pt-16 pb-24">
        {/* Summary */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-purple-500/15 to-cyan-500/15 border border-purple-500/20 rounded-2xl p-5 mb-4 text-center"
        >
          <Award size={36} className="text-purple-400 mx-auto mb-2" />
          <h2 className="text-xl font-bold text-text-primary">{guide.cityName}行程评价</h2>
          <p className="text-sm text-text-muted mt-1">
            {guide.days}天 · {stats.completed}个已完成 · {stats.skipped}个跳过
          </p>
        </motion.div>

        {/* POI Reviews Summary */}
        {reviewedPois.filter((p) => p.review).length > 0 && (
          <div className="mb-6">
            <h3 className="text-sm font-bold text-text-primary mb-3">已评价的地点</h3>
            <div className="space-y-2">
              {reviewedPois
                .filter((p) => p.review)
                .map(({ poi, review }) => (
                  <div
                    key={poi.id}
                    className="flex items-start gap-3 p-3 bg-white/5 rounded-xl border border-white/5"
                  >
                    <img
                      src={poi.images[0]}
                      alt={poi.name}
                      className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-text-primary truncate">{poi.name}</span>
                        <div className="flex items-center gap-0.5 flex-shrink-0">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Star
                              key={s}
                              size={12}
                              className={s <= review.rating ? 'text-yellow-400 fill-yellow-400' : 'text-white/15'}
                            />
                          ))}
                        </div>
                      </div>
                      {review.comment && (
                        <p className="text-xs text-white/50 mt-1 line-clamp-2">{review.comment}</p>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* Overall Trip Rating */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 mb-4">
          <h3 className="font-bold text-text-primary mb-1">整体行程评分</h3>
          <p className="text-xs text-text-muted mb-4">为这次旅行打分</p>

          {/* Stars */}
          <div className="flex gap-1 mb-3">
            {[1, 2, 3, 4, 5].map((star) => (
              <motion.button
                key={star}
                whileTap={{ scale: 0.8 }}
                onClick={() => { setRating(star); setSaved(false); }}
                onMouseEnter={() => setHoverRating(star)}
                onMouseLeave={() => setHoverRating(0)}
                className="p-1"
              >
                <Star
                  size={36}
                  className={`transition-all ${
                    star <= displayRating
                      ? 'text-yellow-400 fill-yellow-400'
                      : 'text-white/20'
                  }`}
                />
              </motion.button>
            ))}
          </div>
          {displayRating > 0 && (
            <p className="text-sm text-white/50 mb-4">
              {['', '非常不满意', '不太满意', '一般', '满意', '非常满意'][displayRating]}
            </p>
          )}

          {/* Comment */}
          <div className="mb-4">
            <textarea
              value={comment}
              onChange={(e) => { setComment(e.target.value); setSaved(false); }}
              placeholder="这次旅行整体体验如何？分享你的感受和建议..."
              maxLength={1000}
              className="w-full h-28 bg-white/5 border border-white/10 rounded-xl p-3 text-sm text-text-primary placeholder:text-white/30 focus:outline-none focus:border-purple-500/50 resize-none"
            />
            <p className="text-xs text-white/30 text-right mt-1">{comment.length}/1000</p>
          </div>

          {/* Save */}
          <motion.button
            whileTap={{ scale: 0.97 }}
            onClick={handleSave}
            disabled={rating === 0}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-500 to-cyan-500 text-white font-medium flex items-center justify-center gap-2 disabled:opacity-30 disabled:cursor-not-allowed transition-opacity"
          >
            <Check size={18} /> {saved ? '已保存' : '保存评价'}
          </motion.button>

          {saved && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 text-center"
            >
              <p className="text-sm text-green-400 mb-3">评价已保存！</p>
              <Button variant="outline" onClick={() => navigate(`/trips/${guide.id}`)}>
                返回攻略
              </Button>
            </motion.div>
          )}
        </div>
      </div>
    </PageContainer>
  );
};
