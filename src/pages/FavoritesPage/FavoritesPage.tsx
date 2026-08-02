import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Heart, Trash2, MapPin, Star } from 'lucide-react';
import { useFavoriteStore } from '../../stores/useFavoriteStore';
import { formatPoiPrice, formatPoiRating } from '../../utils/price';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';

const typeLabels: Record<string, string> = {
  spot: '景点',
  hotel: '住宿',
  restaurant: '餐饮',
};

const typeColors: Record<string, string> = {
  spot: 'bg-blue-500/20 text-blue-400',
  hotel: 'bg-green-500/20 text-green-400',
  restaurant: 'bg-orange-500/20 text-orange-400',
};

export const FavoritesPage: React.FC = () => {
  const navigate = useNavigate();
  const { favorites, removeFavorite } = useFavoriteStore();
  const [filter, setFilter] = useState<string>('all');

  const filteredFavorites = filter === 'all'
    ? favorites
    : favorites.filter((f) => f.type === filter);

  const filters = [
    { id: 'all', label: '全部' },
    { id: 'spot', label: '景点' },
    { id: 'hotel', label: '住宿' },
    { id: 'restaurant', label: '餐饮' },
  ];

  return (
    <PageContainer>
      <Header title="我的收藏" />

      <div className="pt-16">
        {/* Filter */}
        <div className="flex gap-2 mb-4 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
          {filters.map((f) => (
            <motion.button
              key={f.id}
              whileTap={{ scale: 0.95 }}
              onClick={() => setFilter(f.id)}
              className={`flex-shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                filter === f.id
                  ? 'bg-primary text-white'
                  : 'bg-white/10 text-white/70 hover:bg-white/15'
              }`}
            >
              {f.label}
            </motion.button>
          ))}
        </div>

        {/* List */}
        {filteredFavorites.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Heart size={48} className="text-text-muted mb-4" />
            <p className="text-text-muted">暂无收藏</p>
            <p className="text-sm text-text-muted mt-1">在攻略中点击爱心图标收藏喜欢的地点</p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredFavorites.map((poi, i) => (
              <motion.div
                key={poi.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-4 flex gap-3"
              >
                <img
                  src={poi.images?.[0] || 'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=400&q=80'}
                  alt={poi.name}
                  className="w-20 h-20 rounded-xl object-cover flex-shrink-0 cursor-pointer"
                  onClick={() => navigate(`/poi/${poi.id}`)}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3
                        className="font-bold text-text-primary cursor-pointer"
                        onClick={() => navigate(`/poi/${poi.id}`)}
                      >
                        {poi.name}
                      </h3>
                      <div className="flex items-center gap-2 mt-1">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${typeColors[poi.type]}`}>
                          {typeLabels[poi.type]}
                        </span>
                        <div className="flex items-center gap-1">
                          <Star size={10} className="text-secondary fill-secondary" />
                          <span className="text-xs text-text-secondary">{formatPoiRating(poi)}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => removeFavorite(poi.id)}
                      className="p-2 text-text-muted hover:text-red-500 transition-colors"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div className="flex items-center gap-1 mt-2 text-xs text-text-muted">
                    <MapPin size={12} />
                    <span className="truncate">{poi.address}</span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-primary">
                    {formatPoiPrice(poi)}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </PageContainer>
  );
};
