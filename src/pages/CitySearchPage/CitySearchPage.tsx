import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, X, MapPin, Clock, ChevronRight } from 'lucide-react';
import { useCitySearch, useCities } from '../../api/hooks/useCitySearch';
import { useSearchStore } from '../../stores/useSearchStore';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';
import type { City } from '../../types/city';

const hotCities = ['北京', '上海', '成都', '西安', '杭州', '重庆', '厦门', '大理', '三亚', '哈尔滨'];

export const CitySearchPage: React.FC = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const { selectedCity, setSelectedCity, searchHistory, addToHistory } = useSearchStore();

  const { data: searchResults } = useCitySearch(query);
  const { data: allCities = [] } = useCities();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleCitySelect = (city: City) => {
    setSelectedCity(city);
    addToHistory(city);
    navigate('/preferences');
  };

  const cityMap = new Map(allCities.map((c) => [c.name, c]));

  // 按拼音首字母分组
  const citiesByLetter = React.useMemo(() => {
    const groups: Record<string, City[]> = {};
    allCities.forEach(city => {
      const letter = city.pinyin.charAt(0).toUpperCase();
      if (!groups[letter]) groups[letter] = [];
      groups[letter].push(city);
    });
    // 按字母排序
    return Object.entries(groups)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([letter, cities]) => ({ letter, cities }));
  }, [allCities]);

  return (
    <PageContainer>
      <div className="md:hidden">
        <Header showBack title="选择目的地" />
      </div>

      <div className="pt-16 md:pt-4">
        {/* Search Input */}
        <div className="flex items-center gap-3 mb-6 bg-white/5 backdrop-blur border border-white/10 rounded-2xl px-4 py-4 transition-all focus-within:border-purple-500/50 focus-within:shadow-[0_0_30px_rgba(124,58,237,0.15)]">
          <Search className="text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.5)] flex-shrink-0" size={20} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索城市名称..."
            className="flex-1 bg-transparent outline-none text-white placeholder:text-white/40"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="flex-shrink-0 p-1 rounded-full hover:bg-white/10"
            >
              <X size={16} className="text-white/40" />
            </button>
          )}
        </div>

        <AnimatePresence mode="wait">
          {query ? (
            <motion.div
              key="results"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              {searchResults && searchResults.length > 0 ? (
                <div className="space-y-2">
                  {searchResults.map((city) => (
                    <motion.button
                      key={city.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      onClick={() => handleCitySelect(city)}
                      className="w-full flex items-center gap-4 p-4 bg-white/5 border border-white/10 rounded-2xl hover:bg-white/10 transition-colors text-left backdrop-blur-xl"
                    >
                      <img
                        src={city.imageUrl}
                        alt={city.name}
                        className="w-16 h-16 rounded-xl object-cover flex-shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-white">{city.name}</div>
                        <div className="text-sm text-white/40">{city.province}</div>
                        <div className="flex gap-1 mt-1">
                          {city.tags.slice(0, 2).map((tag) => (
                            <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-white/70">
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                      <ChevronRight size={20} className="text-white/40 flex-shrink-0" />
                    </motion.button>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12">
                  <MapPin size={48} className="text-white/40 mx-auto mb-4" />
                  <p className="text-white/40">未找到相关城市</p>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key="default"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="space-y-6"
            >
              {/* Search History */}
              {searchHistory.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3">
                    <Clock size={16} className="text-white/40" />
                    <span className="text-sm font-medium text-white/70">最近搜索</span>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {searchHistory.map((city) => (
                      <button
                        key={city.id}
                        onClick={() => handleCitySelect(city)}
                        className="px-4 py-2 bg-white/10 border border-white/10 rounded-full text-sm text-white hover:bg-primary hover:text-white transition-colors"
                      >
                        {city.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Hot Cities */}
              <div>
                <h3 className="text-sm font-medium text-white/70 mb-3">热门城市</h3>
                <div className="grid grid-cols-4 gap-3">
                  {hotCities.map((cityName) => {
                    const city = cityMap.get(cityName);
                    if (!city) return null;
                    return (
                      <motion.button
                        key={city.id}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleCitySelect(city)}
                        className="flex flex-col items-center gap-2"
                      >
                        <img
                          src={city.imageUrl}
                          alt={city.name}
                          className="w-16 h-16 rounded-xl object-cover border border-white/10"
                        />
                        <span className="text-xs font-medium text-white">{city.name}</span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              {/* By Pinyin Letter */}
              <div>
                <h3 className="text-sm font-medium text-white/70 mb-3">按首字母</h3>
                <div className="space-y-2">
                  {citiesByLetter.map(({ letter, cities }) => (
                    <motion.div
                      key={letter}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-white/5 border border-white/10 rounded-2xl p-4 backdrop-blur-xl"
                    >
                      <div className="flex items-start gap-4">
                        <span className="text-2xl font-bold text-purple-400 flex-shrink-0 w-8">{letter}</span>
                        <div className="flex gap-2 flex-wrap">
                          {cities.map((city) => (
                            <button
                              key={city.id}
                              onClick={() => handleCitySelect(city)}
                              className="px-3 py-1.5 bg-white/10 rounded-lg text-sm text-white/70 hover:bg-primary hover:text-white transition-colors"
                            >
                              {city.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </PageContainer>
  );
};
