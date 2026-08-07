import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Star, MapPin, Clock, Phone, Heart, ChevronLeft, ChevronRight, Navigation, Share2 } from 'lucide-react';
import { usePOIDetail } from '../../api/hooks/useCitySearch';
import { useFavoriteStore } from '../../stores/useFavoriteStore';
import { formatPoiPrice, formatPoiRating } from '../../utils/price';
import { PageContainer } from '../../components/layout/PageContainer';
import { Button } from '../../components/ui/Button';
import { VisitorPhotoSection } from '../../components/VisitorPhotoSection';

const platformColors: Record<string, string> = { xiaohongshu: '#FF2442', douyin: '#000000', dianping: '#FF6633' };
const platformNames: Record<string, string> = { xiaohongshu: '小红书', douyin: '抖音', dianping: '大众点评' };
const dataSourceNames: Record<string, string> = {
  openstreetmap: 'OpenStreetMap',
  wikidata: 'Wikidata',
  'wikimedia-commons': 'Wikimedia Commons',
  editorial: '站内编辑',
  community: '游客贡献',
};

export const PoiDetailPage: React.FC = () => {
  const { poiId } = useParams<{ poiId: string }>();
  const navigate = useNavigate();
  const { data: poi, isLoading } = usePOIDetail(poiId);
  const { isFavorite, addFavorite, removeFavorite } = useFavoriteStore();
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  if (isLoading) {
    return (
      <PageContainer padding={false} className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
      </PageContainer>
    );
  }

  if (!poi) {
    return (
      <PageContainer className="flex flex-col items-center justify-center">
        <p className="text-text-muted">未找到该地点</p>
        <Button onClick={() => navigate(-1)} className="mt-4">返回</Button>
      </PageContainer>
    );
  }

  const favorite = isFavorite(poi.id);
  const images = poi.images && poi.images.length > 0 ? poi.images : [''];
  const totalImages = images.length;

  return (
    <PageContainer padding={false}>
      {/* Image Gallery */}
      <div className="relative h-[45vh] bg-black">
        <AnimatePresence mode="wait">
          <motion.img
            key={currentImageIndex}
            src={images[currentImageIndex]}
            alt={poi.name}
            className="absolute inset-0 w-full h-full object-cover"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          />
        </AnimatePresence>
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />

        {/* Image counter & dots */}
        {totalImages > 1 && (
          <>
            <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-1.5">
              {images.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrentImageIndex(i)}
                  className={`w-2 h-2 rounded-full transition-all ${i === currentImageIndex ? 'bg-white w-5' : 'bg-white/50'}`}
                />
              ))}
            </div>
            <button
              onClick={() => setCurrentImageIndex((currentImageIndex - 1 + totalImages) % totalImages)}
              className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/20 backdrop-blur-sm text-white"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              onClick={() => setCurrentImageIndex((currentImageIndex + 1) % totalImages)}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/20 backdrop-blur-sm text-white"
            >
              <ChevronRight size={20} />
            </button>
            <span className="absolute top-4 right-16 bg-black/40 backdrop-blur-sm text-white text-xs px-2 py-1 rounded-full">
              {currentImageIndex + 1}/{totalImages}
            </span>
          </>
        )}

        {/* Top buttons */}
        <div className="absolute top-0 left-0 right-0 p-4 flex items-center justify-between">
          <motion.button whileTap={{ scale: 0.9 }} onClick={() => navigate(-1)} className="p-2 rounded-full bg-black/20 backdrop-blur-sm text-white">
            <ChevronLeft size={24} />
          </motion.button>
          <div className="flex gap-2">
            <motion.button whileTap={{ scale: 0.9 }} className="p-2 rounded-full bg-black/20 backdrop-blur-sm text-white">
              <Share2 size={20} />
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={() => favorite ? removeFavorite(poi.id) : addFavorite(poi)}
              className="p-2 rounded-full bg-black/20 backdrop-blur-sm"
            >
              <Heart size={24} className={favorite ? 'text-red-500 fill-red-500' : 'text-white'} />
            </motion.button>
          </div>
        </div>

        {/* Name overlay */}
        <div className="absolute bottom-12 left-0 right-0 px-4">
          <h1 className="text-2xl font-bold text-white mb-2 drop-shadow-lg">{poi.name}</h1>
          <div className="flex items-center gap-4 text-white/90">
            <div className="flex items-center gap-1">
              <Star size={14} className="text-yellow-400 fill-yellow-400" />
              <span>{formatPoiRating(poi)}</span>
            </div>
            <span>{formatPoiPrice(poi)}</span>
          </div>
        </div>
      </div>

      <div className="px-4 py-6 space-y-6">
        {/* Info */}
        <div className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-4 space-y-3">
          <div className="flex items-start gap-3">
            <MapPin size={18} className="text-primary flex-shrink-0 mt-0.5" />
            <span className="text-text-secondary text-sm">{poi.address}</span>
          </div>
          {poi.hours && (
            <div className="flex items-center gap-3">
              <Clock size={18} className="text-primary flex-shrink-0" />
              <span className="text-text-secondary text-sm">{poi.hours}</span>
            </div>
          )}
          {poi.phone && (
            <div className="flex items-center gap-3">
              <Phone size={18} className="text-primary flex-shrink-0" />
              <span className="text-text-secondary text-sm">{poi.phone}</span>
            </div>
          )}
          {poi.duration && (
            <div className="flex items-center gap-3">
              <Clock size={18} className="text-primary flex-shrink-0" />
              <span className="text-text-secondary text-sm">建议游玩 {poi.duration} 分钟</span>
            </div>
          )}
          {poi.cuisine && (
            <div className="flex items-center gap-3">
              <span className="text-primary font-bold text-sm">{poi.cuisine}</span>
            </div>
          )}
          {poi.cuisine && poi.signatureDishes && poi.signatureDishes.length > 0 && (
            <div className="pt-2 border-t border-white/10">
              <span className="text-xs text-text-muted">招牌菜</span>
              <div className="flex gap-2 mt-1.5 flex-wrap">
                {poi.signatureDishes.map((dish: string) => (
                  <span key={dish} className="text-xs px-2.5 py-1 bg-primary/10 text-primary rounded-full">{dish}</span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Tags */}
        <div className="flex gap-2 flex-wrap">
          {poi.tags && poi.tags.map((tag) => (
            <span key={tag} className="px-3 py-1.5 bg-surface rounded-full text-sm text-text-secondary">{tag}</span>
          ))}
        </div>

        {/* Description / Guide Content */}
        <div>
          <h3 className="font-bold text-text-primary mb-2">游玩攻略</h3>
          <div className={`text-sm text-text-secondary leading-relaxed space-y-2 ${showFullDesc ? '' : 'max-h-48 overflow-hidden relative'}`}>
            <p>{poi.description}</p>
            {!showFullDesc && (
              <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-background to-transparent" />
            )}
          </div>
          <button onClick={() => setShowFullDesc(!showFullDesc)} className="text-primary text-sm mt-1 font-medium">
            {showFullDesc ? '收起' : '展开全文'}
          </button>
        </div>

        {/* Visitor uploaded spot photos */}
        <VisitorPhotoSection poi={poi} />

        {/* Recommendation tags */}
        {poi.platformTags && poi.platformTags.length > 0 && (
          <div>
            <h3 className="font-bold text-text-primary mb-2">推荐标签</h3>
            <div className="flex gap-2 flex-wrap">
              {poi.platformTags.map((tag) => (
                <span key={tag} className="px-3 py-1.5 rounded-full text-sm text-white bg-gradient-to-r from-primary to-secondary">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Data provenance */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-4">
          <h3 className="font-bold text-text-primary mb-2">数据说明</h3>
          <div className="text-xs text-text-muted space-y-1.5">
            <p>
              来源：{poi.sourceRefs?.map((source) => dataSourceNames[source.sourceId] || source.sourceId).join('、') || poi.dataSources?.join('、') || '站内编辑'}
            </p>
            <p>
              价格：{poi.priceStatus === 'unknown' ? '暂未核实' :
                poi.priceStatus === 'estimated' ? '行程规划估算' :
                poi.priceStatus === 'live' ? '实时参考' : '参考价格，出行前请再次确认'}
            </p>
            {poi.imageStatus === 'placeholder' && <p>图片：当前为地点专属占位图，等待可信实景图或游客上传。</p>}
          </div>
        </div>

        {/* Reviews */}
        {poi.reviews && poi.reviews.some((review) => !review.isSynthetic) && (
          <div>
            <h3 className="font-bold text-text-primary mb-3">平台评价</h3>
            <div className="space-y-3">
              {poi.reviews.filter((review) => !review.isSynthetic).map((review) => (
                <div key={review.id} className="bg-white/5 border border-white/10 rounded-2xl p-4 backdrop-blur-xl">
                  <div className="flex items-center gap-2 mb-2">
                    <img src={review.avatar} alt={review.author} className="w-8 h-8 rounded-full" />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-text-primary">{review.author}</div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs" style={{ color: platformColors[review.platform] || '#666' }}>
                          {platformNames[review.platform] || review.platform}
                        </span>
                        <span className="text-xs text-text-muted">{review.date}</span>
                      </div>
                    </div>
                    <span className="text-xs text-text-muted">{review.likes} 赞</span>
                  </div>
                  <p className="text-sm text-text-secondary leading-relaxed">{review.content}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CTA */}
        <div className="pt-4 pb-8">
          <Button
            className="w-full"
            size="lg"
            onClick={() => {
              if (!poi.longitude || !poi.latitude) {
                alert('暂无坐标信息，无法导航');
                return;
              }
              const url = `https://uri.amap.com/navigation?to=${poi.longitude},${poi.latitude},${encodeURIComponent(poi.name)}&mode=car&coordinate=gaode&callnative=1`;
              window.location.href = url;
            }}
          >
            <Navigation size={18} /> 导航前往
          </Button>
        </div>
      </div>
    </PageContainer>
  );
};
