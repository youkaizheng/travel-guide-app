import React, { useState, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronRight, ChevronLeft, MapPin, Calendar, Wallet, Tag, Sparkles, ListChecks, Loader2 } from 'lucide-react';
import { useSearchStore } from '../../stores/useSearchStore';
import { useGuideStore } from '../../stores/useGuideStore';
import { useGuideGenerate } from '../../api/hooks/useGuideGenerate';
import { useCityPOIs } from '../../api/hooks/useCitySearch';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';
import { Button } from '../../components/ui/Button';
import { DaySelector } from '../../components/forms/DaySelector';
import { BudgetSelector } from '../../components/forms/BudgetSelector';
import { InterestTags } from '../../components/forms/InterestTags';
import { PoiSelector } from '../../components/forms/PoiSelector';
import type { BudgetLevel } from '../../types/guide';
import type { POI } from '../../types/poi';

const steps = [
  { id: 'days', title: '选择天数', icon: Calendar },
  { id: 'budget', title: '选择预算', icon: Wallet },
  { id: 'interests', title: '兴趣标签', icon: Tag },
  { id: 'pois', title: '选择景点', icon: ListChecks },
  { id: 'confirm', title: '确认生成', icon: Sparkles },
];

/** Score POI by interest tag match */
const scorePoiByInterest = (poi: POI, interests: string[]): number => {
  if (interests.length === 0) return poi.rating;
  const allTags = [...(poi.tags || []), ...(poi.platformTags || [])];
  let score = 0;
  for (const interest of interests) {
    if (allTags.some((tag) => tag.includes(interest))) {
      score += 2;
    }
  }
  return score + poi.rating;
};

/** Auto-select POIs based on interests, days, budget */
const autoSelectPois = (
  spots: POI[],
  hotels: POI[],
  restaurants: POI[],
  interests: string[],
  days: number,
  budgetLevel: BudgetLevel | null,
): string[] => {
  const orderedSpots = spots
    .map((s) => ({ poi: s, score: scorePoiByInterest(s, interests) }))
    .sort((a, b) => b.score - a.score)
    .map(({ poi }) => poi);
  const remaining = [...orderedSpots];
  const selected: POI[] = [];
  const duration = (poi: POI) => Math.min(300, Math.max(60, poi.duration || 120));
  const distance = (a: POI, b: POI) => {
    const radians = (degree: number) => degree * Math.PI / 180;
    const latitudeDelta = radians(b.latitude - a.latitude);
    const longitudeDelta = radians(b.longitude - a.longitude);
    const value = Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
  };

  for (let day = 0; day < days && remaining.length > 0; day += 1) {
    const anchor = remaining.shift()!;
    selected.push(anchor);
    const nearbyIndex = remaining
      .map((poi, index) => ({ poi, index, distance: distance(anchor, poi) }))
      .filter(({ poi, distance: km }) => km <= 25 && duration(anchor) + duration(poi) <= 360)
      .sort((a, b) => a.distance - b.distance)[0]?.index;
    if (nearbyIndex !== undefined) {
      selected.push(remaining.splice(nearbyIndex, 1)[0]);
    }
  }

  const selectedHotelCandidates = hotels.filter((hotel) => {
    if (!budgetLevel) return true;
    if (budgetLevel === 'budget') return hotel.price <= 150;
    if (budgetLevel === 'economy') return hotel.price >= 150 && hotel.price <= 500;
    if (budgetLevel === 'premium') return hotel.price >= 400 && hotel.price <= 1500;
    return hotel.price >= 1000;
  });
  const hotelPool = selectedHotelCandidates.length > 0 ? selectedHotelCandidates : hotels;
  const selectedHotel = [...hotelPool].sort((a, b) => {
    const averageDistance = (hotel: POI) => selected.length === 0
      ? 0
      : selected.reduce((sum, spot) => sum + distance(hotel, spot), 0) / selected.length;
    return averageDistance(a) - averageDistance(b) || b.rating - a.rating;
  })[0];

  const budgetRestaurants = restaurants.filter((restaurant) => {
    if (!budgetLevel) return true;
    if (budgetLevel === 'budget') return restaurant.price <= 120;
    if (budgetLevel === 'economy') return restaurant.price <= 300;
    if (budgetLevel === 'premium') return restaurant.price <= 1000;
    return true;
  });
  const restaurantPool = budgetRestaurants.length > 0 ? budgetRestaurants : restaurants;
  const selectedRestaurants = [...restaurantPool]
    .sort((a, b) => scorePoiByInterest(b, interests) - scorePoiByInterest(a, interests))
    .slice(0, Math.min(days * 3, restaurantPool.length));

  return [
    ...selected.map((poi) => poi.id),
    ...selectedRestaurants.map((restaurant) => restaurant.id),
    ...(selectedHotel ? [selectedHotel.id] : []),
  ];
};

export const PreferencePage: React.FC = () => {
  const navigate = useNavigate();
  const selectedCity = useSearchStore((state) => state.selectedCity);
  const { preferences, setPreferences, selectedPoiIds, setSelectedPoiIds } = useGuideStore();
  const generateMutation = useGuideGenerate();

  const [currentStep, setCurrentStep] = useState(0);
  const [days, setDays] = useState(preferences.days || 3);
  const [budget, setBudget] = useState<BudgetLevel | null>(preferences.budgetLevel || null);
  const [interests, setInterests] = useState<string[]>(preferences.interests || []);
  const [pois, setPois] = useState<string[]>(selectedPoiIds || []);
  const [isAutoPlanning, setIsAutoPlanning] = useState(false);

  // Fetch city POIs for auto-planning
  const { data: cityPois, isLoading: poisLoading } = useCityPOIs(selectedCity?.id || '');

  // Redirect to search if no city selected (useEffect to avoid render-phase side effect)
  useEffect(() => {
    if (!selectedCity) {
      navigate('/search');
    }
  }, [selectedCity, navigate]);

  // Guard: don't render until city is available
  if (!selectedCity) {
    return null;
  }

  const canProceed = () => {
    switch (currentStep) {
      case 0: return days > 0;
      case 1: return budget !== null;
      case 2: return true; // interests step - can skip
      case 3: return pois.length > 0;
      case 4: return true;
      default: return false;
    }
  };

  /** When transitioning from interests → pois step, auto-plan route */
  const handleNext = useCallback(async () => {
    if (currentStep < steps.length - 1) {
      // Going from interests (step 2) → pois (step 3): auto-select
      if (currentStep === 2 && cityPois) {
        setIsAutoPlanning(true);
        // Small delay to show the loading state
        await new Promise((r) => setTimeout(r, 600));
        const autoSelected = autoSelectPois(
          cityPois.spots,
          cityPois.hotels,
          cityPois.restaurants,
          interests,
          days,
          budget,
        );
        setPois(autoSelected);
        setIsAutoPlanning(false);
      }
      setCurrentStep(currentStep + 1);
    } else {
      handleGenerate();
    }
  }, [currentStep, cityPois, interests, days, budget]);

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    } else {
      navigate(-1);
    }
  };

  const handleGenerate = async () => {
    const prefs = {
      cityId: selectedCity.id,
      days,
      budgetLevel: budget!,
      interests,
      selectedPoiIds: pois,
    };
    setPreferences(prefs);
    setSelectedPoiIds(pois);

    try {
      const guide = await generateMutation.mutateAsync(prefs);
      useGuideStore.getState().setGeneratedGuide(guide);
      useGuideStore.getState().saveCurrentGuide();
      navigate(`/trips/${encodeURIComponent(guide.id)}`);
    } catch (error) {
      console.error('Failed to generate guide:', error);
    }
  };

  const slideVariants = {
    enter: (direction: number) => ({
      x: direction > 0 ? 300 : -300,
      opacity: 0,
    }),
    center: {
      x: 0,
      opacity: 1,
    },
    exit: (direction: number) => ({
      x: direction < 0 ? 300 : -300,
      opacity: 0,
    }),
  };

  return (
    <PageContainer>
      <Header showBack onBack={handleBack} />

      <div className="pt-16">
        {/* Progress */}
        <div className="flex items-center gap-2 mb-8">
          {steps.map((step, i) => (
            <React.Fragment key={step.id}>
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  i <= currentStep
                    ? 'bg-primary text-white'
                    : 'bg-surface text-text-muted'
                }`}
              >
                {i < currentStep ? '✓' : i + 1}
              </div>
              {i < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 transition-colors ${
                    i < currentStep ? 'bg-primary' : 'bg-surface'
                  }`}
                />
              )}
            </React.Fragment>
          ))}
        </div>

        {/* City Info */}
        <div className="flex items-center gap-3 mb-6 p-4 bg-white/5 border border-white/10 rounded-2xl backdrop-blur-xl">
          <img
            src={selectedCity.imageUrl}
            alt={selectedCity.name}
            className="w-14 h-14 rounded-xl object-cover"
          />
          <div>
            <div className="flex items-center gap-1 font-bold text-text-primary">
              <MapPin size={16} className="text-primary" />
              {selectedCity.name}
            </div>
            <div className="text-sm text-text-muted">{selectedCity.description}</div>
          </div>
        </div>

        {/* Step Content */}
        <AnimatePresence mode="wait" custom={currentStep}>
          <motion.div
            key={currentStep}
            custom={currentStep}
            variants={slideVariants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
          >
            {currentStep === 0 && (
              <DaySelector value={days} onChange={setDays} />
            )}
            {currentStep === 1 && (
              <BudgetSelector value={budget} onChange={setBudget} />
            )}
            {currentStep === 2 && (
              <InterestTags value={interests} onChange={setInterests} />
            )}
            {currentStep === 3 && (
              <PoiSelector
                cityId={selectedCity.id}
                days={days}
                budgetLevel={budget}
                interests={interests}
                selectedPoiIds={pois}
                onSelectionChange={setPois}
                maxSelection={days * 4}
              />
            )}
            {currentStep === 4 && (
              <div className="space-y-6">
                <h3 className="text-lg font-bold text-text-primary">确认你的选择</h3>
                <div className="bg-white/5 border border-white/10 rounded-2xl p-6 space-y-4 backdrop-blur-xl">
                  <div className="flex items-center justify-between">
                    <span className="text-white/70">目的地</span>
                    <span className="font-bold text-white">{selectedCity.name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-white/70">游玩天数</span>
                    <span className="font-bold text-white">{days >= 8 ? '8天及以上' : `${days}天`}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-white/70">预算等级</span>
                    <span className="font-bold text-white">
                      {budget === 'budget' && '穷游路线'}
                      {budget === 'economy' && '经济舒适'}
                      {budget === 'premium' && '品质享受'}
                      {budget === 'luxury' && '奢华体验'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-white/70">兴趣标签</span>
                    <div className="flex gap-1 flex-wrap justify-end">
                      {interests.length > 0 ? interests.map((i) => (
                        <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                          {i}
                        </span>
                      )) : <span className="text-white/40">未选择</span>}
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-white/70">已选景点</span>
                    <span className="font-bold text-primary">{pois.length} 个</span>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Actions */}
        <div className="flex gap-3 mt-8">
          {currentStep > 0 && (
            <Button
              variant="ghost"
              className="flex-1"
              onClick={handleBack}
              disabled={isAutoPlanning}
            >
              <ChevronLeft size={20} />
              上一步
            </Button>
          )}
          <Button
            className="flex-1"
            onClick={handleNext}
            disabled={!canProceed() || generateMutation.isPending || isAutoPlanning}
            isLoading={generateMutation.isPending || isAutoPlanning}
          >
            {isAutoPlanning ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                AI 规划中...
              </>
            ) : currentStep === steps.length - 1 ? (
              <>生成攻略 <Sparkles size={18} /></>
            ) : (
              <>下一步 <ChevronRight size={18} /></>
            )}
          </Button>
        </div>
      </div>
    </PageContainer>
  );
};
