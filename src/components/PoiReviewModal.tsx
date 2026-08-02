import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Star, X, Check } from 'lucide-react';
import { useGuideStore } from '../stores/useGuideStore';
import type { POI } from '../types/poi';

interface Props {
  poi: POI | null;
  onClose: () => void;
}

export const PoiReviewModal: React.FC<Props> = ({ poi, onClose }) => {
  const poiReviews = useGuideStore((s) => s.poiReviews);
  const setPoiReview = useGuideStore((s) => s.setPoiReview);

  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState('');

  useEffect(() => {
    if (poi) {
      const existing = poiReviews[poi.id];
      if (existing) {
        setRating(existing.rating);
        setComment(existing.comment);
      } else {
        setRating(0);
        setComment('');
      }
    }
  }, [poi, poiReviews]);

  const handleSave = () => {
    if (!poi || rating === 0) return;
    setPoiReview(poi.id, {
      rating,
      comment: comment.trim(),
      reviewedAt: new Date().toISOString(),
    });
    onClose();
  };

  const displayRating = hoverRating || rating;

  return (
    <AnimatePresence>
      {poi && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[999] flex items-end md:items-center justify-center"
          onClick={onClose}
        >
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

          {/* Modal */}
          <motion.div
            initial={{ y: '100%', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="relative bg-surface-dark border border-white/10 rounded-t-3xl md:rounded-3xl w-full max-w-md p-6 pb-8"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors"
            >
              <X size={16} className="text-white/60" />
            </button>

            {/* POI Info */}
            <div className="flex items-center gap-3 mb-5">
              <img
                src={poi.images[0]}
                alt={poi.name}
                className="w-12 h-12 rounded-xl object-cover"
              />
              <div>
                <h3 className="font-bold text-text-primary">{poi.name}</h3>
                <p className="text-xs text-text-muted">评价你的体验</p>
              </div>
            </div>

            {/* Star Rating */}
            <div className="mb-5">
              <p className="text-sm text-white/60 mb-2">评分</p>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <motion.button
                    key={star}
                    whileTap={{ scale: 0.8 }}
                    onClick={() => setRating(star)}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    className="p-1"
                  >
                    <Star
                      size={32}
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
                <p className="text-xs text-white/40 mt-1">
                  {['', '很差', '较差', '还行', '不错', '很好'][displayRating]}
                </p>
              )}
            </div>

            {/* Comment */}
            <div className="mb-5">
              <p className="text-sm text-white/60 mb-2">留言</p>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="分享你的体验和感受..."
                maxLength={500}
                className="w-full h-24 bg-white/5 border border-white/10 rounded-xl p-3 text-sm text-text-primary placeholder:text-white/30 focus:outline-none focus:border-purple-500/50 resize-none"
              />
              <p className="text-xs text-white/30 text-right mt-1">{comment.length}/500</p>
            </div>

            {/* Save Button */}
            <motion.button
              whileTap={{ scale: 0.97 }}
              onClick={handleSave}
              disabled={rating === 0}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-500 to-cyan-500 text-white font-medium flex items-center justify-center gap-2 disabled:opacity-30 disabled:cursor-not-allowed transition-opacity"
            >
              <Check size={18} /> 保存评价
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
