import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/useAuthStore';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, MapPin, Compass, Wallet, Sparkles, X, ChevronLeft, ChevronRight, Route, Import, PlayCircle } from 'lucide-react';
import { useCities, useCitySearch } from '../../api/hooks/useCitySearch';
import { useSearchStore } from '../../stores/useSearchStore';
import { PageContainer } from '../../components/layout/PageContainer';
import { FadeIn } from '../../components/animation/FadeIn';
import type { City } from '../../types/city';
import { useGuideStore } from '../../stores/useGuideStore';

/** Hero quotes to rotate through */
const heroQuotes = [
  { line1: '从攻略到装备', line2: '每一步都是精心设计过的' },
  { line1: '发现你的下一站', line2: '让每一次旅行都独一无二' },
  { line1: '世界那么大', line2: '我想去看看' },
];

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const setSelectedCity = useSearchStore((state) => state.setSelectedCity);
  const addToHistory = useSearchStore((state) => state.addToHistory);
  const { data: cities = [], isLoading } = useCities();
  const savedGuides = useGuideStore((state) => state.savedGuides);
  const loadSavedGuide = useGuideStore((state) => state.loadSavedGuide);
  const recentTrip = [...savedGuides].sort((a, b) => new Date(b.updatedAt || b.savedAt).getTime() - new Date(a.updatedAt || a.savedAt).getTime())[0];

  const [query, setQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const { data: searchResults } = useCitySearch(query);
  const hotCities = cities.slice(0, 10);

  // Hot cities auto-scroll ref
  const hotCitiesRef = useRef<HTMLDivElement>(null);
  const isHotCitiesHoveredRef = useRef(false);
  const [isHotCitiesHovered, setIsHotCitiesHovered] = useState(false);

  const handleHotCitiesHover = (hovered: boolean) => {
    setIsHotCitiesHovered(hovered);
    isHotCitiesHoveredRef.current = hovered;
  };

  // Auto-scroll hot cities horizontally
  useEffect(() => {
    const container = hotCitiesRef.current;
    if (!container || hotCities.length === 0) return;

    let animationId: number;
    let scrollPos = container.scrollLeft;
    const speed = 0.5;

    const scroll = () => {
      if (!container) return;
      if (!isHotCitiesHoveredRef.current) {
        scrollPos += speed;
        if (scrollPos >= container.scrollWidth - container.clientWidth) {
          scrollPos = 0;
        }
        container.scrollLeft = scrollPos;
      }
      animationId = requestAnimationFrame(scroll);
    };

    animationId = requestAnimationFrame(scroll);
    return () => cancelAnimationFrame(animationId);
  }, [hotCities.length]);

  // Carousel state
  const [currentSlide, setCurrentSlide] = useState(0);
  const carouselImages = cities.slice(0, 5).map((c) => c.imageUrl);
  const totalSlides = carouselImages.length || 1;

  // Auto-advance carousel
  useEffect(() => {
    if (totalSlides <= 1) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % totalSlides);
    }, 5000);
    return () => clearInterval(timer);
  }, [totalSlides]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleCityClick = (city: City) => {
    if (!isLoggedIn) {
      navigate('/auth');
      return;
    }
    setSelectedCity(city);
    addToHistory(city);
    setQuery('');
    setIsSearchFocused(false);
    navigate('/preferences');
  };

  const handleSearchSubmit = () => {
    if (!isLoggedIn) {
      navigate('/auth');
      return;
    }
    if (query.trim()) {
      setIsSearchFocused(false);
      navigate(`/search?q=${encodeURIComponent(query.trim())}`);
    }
  };

  const goToSlide = useCallback((index: number) => {
    setCurrentSlide(index);
  }, []);

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  const currentQuote = heroQuotes[currentSlide % heroQuotes.length];

  return (
    <PageContainer padding={false}>
      {/* Hero Section - Full Screen Carousel */}
      <div className="relative h-[70vh] md:h-[80vh] overflow-hidden">
        {/* Carousel Background Images */}
        <AnimatePresence mode="wait">
          {carouselImages.map((img, index) =>
            index === currentSlide ? (
              <motion.div
                key={index}
                initial={{ opacity: 0, scale: 1.1 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.2, ease: [0.4, 0, 0.2, 1] }}
                className="absolute inset-0"
              >
                <img
                  src={img}
                  alt=""
                  className="w-full h-full object-cover"
                />
              </motion.div>
            ) : null
          )}
        </AnimatePresence>

        {/* Darker overlay for text readability */}
        <div className="absolute inset-0 bg-black/50" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D17] via-black/30 to-black/40" />

        {/* Carousel Navigation Arrows (desktop) */}
        <button
          onClick={prevSlide}
          className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm items-center justify-center text-white hover:bg-white/20 transition-colors z-20"
        >
          <ChevronLeft size={20} />
        </button>
        <button
          onClick={nextSlide}
          className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 backdrop-blur-sm items-center justify-center text-white hover:bg-white/20 transition-colors z-20"
        >
          <ChevronRight size={20} />
        </button>

        {/* Carousel Dots */}
        <div className="absolute bottom-24 md:bottom-28 left-1/2 -translate-x-1/2 flex items-center gap-2 z-20">
          {carouselImages.map((_, index) => (
            <button
              key={index}
              onClick={() => goToSlide(index)}
              className={`h-1.5 rounded-full transition-all duration-500 ${
                index === currentSlide
                  ? 'w-8 bg-gradient-to-r from-purple-500 to-cyan-400'
                  : 'w-1.5 bg-white/40 hover:bg-white/60'
              }`}
            />
          ))}
        </div>

        {/* Content */}
        <div className="relative h-full flex flex-col items-center justify-center px-6 text-center z-10">
          {/* Quote Style Title */}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentSlide}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.6 }}
            >
              <h1 className="text-3xl md:text-5xl font-bold text-white mb-2 drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]">
                "{currentQuote.line1}"
              </h1>
              <p className="text-xl md:text-3xl font-medium text-white/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]">
                {currentQuote.line2}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Search Box with Dropdown */}
          <motion.div
            ref={searchBoxRef}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="w-full max-w-lg relative mt-10"
          >
            <div className="bg-white/5 backdrop-blur-xl rounded-3xl flex items-center gap-3 border border-white/10 shadow-glass transition-all focus-within:shadow-[0_0_40px_rgba(124,58,237,0.2)] focus-within:border-purple-500/30">
              <Search className="text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.5)] flex-shrink-0 ml-5" size={20} />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSearchSubmit();
                }}
                placeholder="搜索目的地，开始规划..."
                className="flex-1 py-4 bg-transparent outline-none text-white placeholder:text-white/40 text-sm"
              />
              {query && (
                <button
                  onClick={() => { setQuery(''); searchInputRef.current?.focus(); }}
                  className="mr-3 p-1 rounded-full hover:bg-white/10 text-white/40"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {/* Search Results Dropdown */}
            <AnimatePresence>
              {isSearchFocused && query.trim() && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.2 }}
                  className="absolute top-full left-0 right-0 mt-2 bg-surface-dark/95 backdrop-blur-xl rounded-3xl border border-white/10 shadow-glass overflow-hidden z-50"
                >
                  {searchResults && searchResults.length > 0 ? (
                    <div className="max-h-64 overflow-y-auto">
                      {searchResults.map((city) => (
                        <button
                          key={city.id}
                          onClick={() => handleCityClick(city)}
                          className="w-full flex items-center gap-3 px-4 py-3 hover:bg-white/5 transition-colors text-left"
                        >
                          <img
                            src={city.imageUrl}
                            alt={city.name}
                            className="w-10 h-10 rounded-xl object-cover flex-shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-white">{city.name}</div>
                            <div className="text-xs text-white/40 truncate">
                              {city.province} · {city.tags.slice(0, 3).join(' / ')}
                            </div>
                          </div>
                          <MapPin size={14} className="text-cyan-400 flex-shrink-0" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="px-4 py-6 text-center text-sm text-white/40">
                      未找到匹配的城市
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </div>

      {isLoggedIn && <div className="relative z-10 -mt-1 px-4">
        <div className="grid grid-cols-3 gap-3 rounded-2xl border border-white/10 bg-black/35 p-3 backdrop-blur-xl">
          <button onClick={() => navigate('/search')} className="flex flex-col items-center gap-1.5 rounded-xl bg-white/5 p-3 text-xs text-white/70"><Route size={20} className="text-cyan-300" />新建行程</button>
          <button onClick={() => navigate('/trips/import')} className="flex flex-col items-center gap-1.5 rounded-xl bg-white/5 p-3 text-xs text-white/70"><Import size={20} className="text-purple-300" />智能导入</button>
          <button disabled={!recentTrip} onClick={() => { if (recentTrip) { loadSavedGuide(recentTrip); navigate(`/trips/${recentTrip.guide.id}`); } }} className="flex flex-col items-center gap-1.5 rounded-xl bg-white/5 p-3 text-xs text-white/70 disabled:opacity-30"><PlayCircle size={20} className="text-amber-300" />继续行程</button>
        </div>
      </div>}

      {/* Features - Glassmorphism Cards */}
      <div className="px-4 -mt-8 relative z-10">
        <div className="grid grid-cols-3 gap-3">
          {[
            { icon: Compass, label: '智能路线', gradient: 'from-purple-500 to-cyan-400' },
            { icon: Wallet, label: '预算可控', gradient: 'from-cyan-400 to-[#06B6D4]' },
            { icon: Sparkles, label: '平台攻略', gradient: 'from-[#F7931E] to-[#FF6B35]' },
          ].map((feature, i) => (
            <FadeIn key={feature.label} delay={0.6 + i * 0.1}>
              <div
                className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-4 text-center shadow-glass hover:border-white/40 hover:bg-white/10 hover:shadow-[0_0_40px_rgba(124,58,237,0.2),0_20px_60px_rgba(0,0,0,0.5)] transition-all duration-300 cursor-default relative z-10"
              >
                <motion.div
                  whileHover={{ scale: 1.2, rotate: 8 }}
                  transition={{ duration: 0.25 }}
                  className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${feature.gradient} flex items-center justify-center mx-auto mb-2 shadow-glow`}
                >
                  <feature.icon size={24} className="text-white" />
                </motion.div>
                <span className="text-sm font-medium text-white/80">{feature.label}</span>
              </div>
            </FadeIn>
          ))}
        </div>
      </div>

      {/* Hot Destinations */}
      <div className="px-4 mt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-white">热门目的地</h2>
          <button onClick={() => {
            if (!isLoggedIn) { navigate('/auth'); return; }
            navigate('/search');
          }} className="text-sm text-cyan-400 font-medium">
            查看更多
          </button>
        </div>

        {isLoading ? (
          <div className="flex gap-4 overflow-x-auto pb-4 -mx-4 px-4">
            {[1,2,3,4].map(i => (
              <div key={i} className="flex-shrink-0 w-36">
                <div className="aspect-[3/4] rounded-2xl shimmer" />
              </div>
            ))}
          </div>
        ) : (
          <div
            ref={hotCitiesRef}
            onMouseEnter={() => handleHotCitiesHover(true)}
            onMouseLeave={() => handleHotCitiesHover(false)}
            className="flex gap-4 overflow-x-auto pb-4 -mx-4 px-4 scrollbar-hide"
          >
            {hotCities.map((city, i) => (
              <motion.div
                key={city.id}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.8 + i * 0.05 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => handleCityClick(city)}
                className="flex-shrink-0 w-36 cursor-pointer relative"
              >
                <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/10 shadow-glass transition-all duration-300 hover:border-white/50 hover:shadow-[0_0_40px_rgba(124,58,237,0.25),0_20px_60px_rgba(0,0,0,0.5)]">
                  <img
                    src={city.imageUrl}
                    alt={city.name}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 hover:scale-110"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D17]/90 via-transparent to-transparent" />
                  <div className="absolute bottom-0 left-0 right-0 p-3">
                    <div className="flex items-center gap-1 text-white mb-1">
                      <MapPin size={14} />
                      <span className="text-sm font-medium">{city.name}</span>
                    </div>
                    <div className="flex gap-1 flex-wrap">
                      {city.tags.slice(0, 2).map((tag) => (
                        <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-white/80">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Start - Gradient CTA */}
      <div className="px-4 mt-6 mb-8">
        <FadeIn delay={1}>
          <div className="bg-gradient-to-br from-purple-600 via-purple-500 to-cyan-500 rounded-3xl p-6 text-white shadow-glow border border-white/10">
            <h3 className="text-xl font-bold mb-2">不知道去哪儿？</h3>
            <p className="text-white/70 mb-4">告诉我们你的偏好，AI为你推荐最适合的旅行目的地</p>
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                if (!isLoggedIn) { navigate('/auth'); return; }
                navigate('/search');
              }}
              className="bg-white text-purple-600 px-6 py-3 rounded-xl font-bold text-sm hover:bg-white/90 transition-colors"
            >
              开始探索
            </motion.button>
          </div>
        </FadeIn>
      </div>
    </PageContainer>
  );
};
