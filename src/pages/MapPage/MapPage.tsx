import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Building2, ChevronLeft, LocateFixed, MapPin, Navigation, Route, Utensils, CloudSun, Plus } from 'lucide-react';
import { useGuideStore } from '../../stores/useGuideStore';
import { useAmapLoader } from '../../hooks/useAmapLoader';
import type { POI } from '../../types/poi';
import { fetchAllPOIs } from '../../api/server';

const DAY_COLORS = ['#ff6b35', '#22d3ee', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#60a5fa'];

type MapStop = { poi: POI; day: number; order: number; time: string; label: string };
type SegmentSummary = { day: number; from: string; to: string; distanceKm: number; durationMinutes: number; mode: '步行' | '驾车'; estimated: boolean };

const distanceKm = (a: POI, b: POI) => {
  const rad = (value: number) => value * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const q = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(q), Math.sqrt(1 - q));
};

const typeMeta = (poi: POI, label: string) => {
  if (poi.type === 'restaurant') return { name: '餐饮', icon: '餐', color: '#f59e0b' };
  if (poi.type === 'hotel') return { name: /民宿|客栈|青旅/.test(`${poi.name}${poi.tags.join('')}`) ? '民宿' : '酒店', icon: /民宿|客栈|青旅/.test(`${poi.name}${poi.tags.join('')}`) ? '宿' : '酒', color: '#8b5cf6' };
  return { name: label || '景点', icon: '景', color: '#0ea5e9' };
};

export const MapPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { tripId } = useParams();
  const generatedGuide = useGuideStore((state) => state.generatedGuide);
  const savedGuides = useGuideStore((state) => state.savedGuides);
  const loadSavedGuide = useGuideStore((state) => state.loadSavedGuide);
  const setPoiStatus = useGuideStore((state) => state.setPoiStatus);
  const updateCurrentGuide = useGuideStore((state) => state.updateCurrentGuide);
  const poiStatuses = useGuideStore((state) => state.poiStatuses);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const { loaded, loading, error } = useAmapLoader();
  const [selectedDay, setSelectedDay] = useState(0);
  const [selectedStop, setSelectedStop] = useState<MapStop | null>(null);
  const [segments, setSegments] = useState<SegmentSummary[]>([]);
  const [usingEstimate, setUsingEstimate] = useState(false);
  const [weather, setWeather] = useState<{ weather: string; temperature: string; windDirection?: string } | null>(null);
  const [nearby, setNearby] = useState<POI[]>([]);
  const readOnly = location.pathname.startsWith('/share/');

  useEffect(() => {
    if (!tripId || generatedGuide?.id === tripId) return;
    const saved = savedGuides.find((item) => item.guide.id === tripId);
    if (saved) loadSavedGuide(saved);
  }, [tripId, generatedGuide?.id, savedGuides, loadSavedGuide]);

  const guide = generatedGuide && (!tripId || generatedGuide.id === tripId) ? generatedGuide : null;
  const dayStops = useMemo(() => (guide?.dayPlans || []).map((day) => ({
    day: day.day,
    stops: day.slots.filter((slot) => slot?.poi?.latitude && slot?.poi?.longitude).map((slot, index) => ({ poi: slot.poi, day: day.day, order: index + 1, time: slot.time, label: slot.label })),
  })), [guide]);
  const visibleDays = useMemo(() => selectedDay === 0 ? dayStops : dayStops.filter((item) => item.day === selectedDay), [dayStops, selectedDay]);

  useEffect(() => {
    if (!loaded || !guide || !window.AMap?.Weather) return;
    new window.AMap.Weather().getLive(guide.cityName, (status: string, data: any) => {
      if (status === 'complete') setWeather({ weather: data.weather, temperature: data.temperature, windDirection: data.windDirection });
    });
  }, [loaded, guide]);

  useEffect(() => {
    if (!selectedStop || !guide) { setNearby([]); return; }
    const plannedIds = new Set(dayStops.flatMap((day) => day.stops.map((stop) => stop.poi.id)));
    fetchAllPOIs().then((items) => setNearby(items
      .filter((poi) => poi.cityId === guide.cityId && !plannedIds.has(poi.id) && poi.latitude && poi.longitude && distanceKm(selectedStop.poi, poi) <= 3)
      .sort((a, b) => distanceKm(selectedStop.poi, a) - distanceKm(selectedStop.poi, b) || b.rating - a.rating)
      .slice(0, 3))).catch(() => setNearby([]));
  }, [selectedStop, guide, dayStops]);

  useEffect(() => {
    if (!loaded || !guide || !mapContainerRef.current || !window.AMap || dayStops.length === 0) return;
    let cancelled = false;
    const first = dayStops[0]?.stops[0]?.poi;
    const map = new window.AMap.Map(mapContainerRef.current, { zoom: 12, center: first ? [first.longitude, first.latitude] : [116.397428, 39.90923], scrollWheel: true });
    mapRef.current = map;
    const overlays: any[] = [];
    const summaries: SegmentSummary[] = [];
    let fallbackUsed = false;

    const aggregate = new Map<string, MapStop[]>();
    visibleDays.flatMap((item) => item.stops).forEach((stop) => aggregate.set(stop.poi.id, [...(aggregate.get(stop.poi.id) || []), stop]));
    aggregate.forEach((occurrences) => {
      const stop = occurrences[0];
      const days = [...new Set(occurrences.map((item) => item.day))];
      const dayText = days.length > 1 ? `D${days[0]}–D${days[days.length - 1]}` : `D${stop.day}-${stop.order}`;
      const meta = typeMeta(stop.poi, stop.label);
      const marker = new window.AMap.Marker({
        position: [stop.poi.longitude, stop.poi.latitude],
        title: stop.poi.name,
        content: `<div style="display:flex;align-items:center;gap:4px"><span style="display:grid;place-items:center;width:30px;height:30px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${meta.color};border:2px solid white;box-shadow:0 3px 10px #0007"><b style="transform:rotate(45deg);font-size:11px;color:white">${meta.icon}</b></span><b style="padding:3px 6px;border-radius:7px;background:#111827e8;color:white;font-size:11px;white-space:nowrap">${dayText} ${stop.poi.name}</b></div>`,
        offset: new window.AMap.Pixel(-15, -30),
      });
      marker.on('click', () => setSelectedStop(stop));
      map.add(marker);
      overlays.push(marker);
    });

    const drawFallback = (from: POI, to: POI, color: string) => {
      fallbackUsed = true;
      const line = new window.AMap.Polyline({ path: [[from.longitude, from.latitude], [to.longitude, to.latitude]], strokeColor: color, strokeWeight: 5, strokeOpacity: 0.8, strokeStyle: 'dashed', showDir: true });
      map.add(line); overlays.push(line);
    };

    const routePromises: Promise<void>[] = [];
    visibleDays.forEach(({ day, stops }) => {
      for (let index = 0; index < stops.length - 1; index += 1) {
        const from = stops[index].poi;
        const to = stops[index + 1].poi;
        const km = distanceKm(from, to);
        const walking = km <= 1.5;
        const color = DAY_COLORS[(day - 1) % DAY_COLORS.length];
        routePromises.push(new Promise((resolve) => {
          const Service = walking ? window.AMap.Walking : window.AMap.Driving;
          if (!Service) {
            drawFallback(from, to, color);
            summaries.push({ day, from: from.name, to: to.name, distanceKm: km, durationMinutes: Math.max(1, Math.round(km / (walking ? 4.5 : 25) * 60)), mode: walking ? '步行' : '驾车', estimated: true });
            resolve(); return;
          }
          const service = new Service({ hideMarkers: true, autoFitView: false });
          service.search([from.longitude, from.latitude], [to.longitude, to.latitude], (status: string, result: any) => {
            if (cancelled) { resolve(); return; }
            const route = result?.routes?.[0];
            const path = route?.steps?.flatMap((step: any) => step.path || []) || [];
            if (status === 'complete' && path.length > 1) {
              const line = new window.AMap.Polyline({ path, strokeColor: color, strokeWeight: 6, strokeOpacity: 0.88, showDir: true, lineJoin: 'round' });
              map.add(line); overlays.push(line);
              summaries.push({ day, from: from.name, to: to.name, distanceKm: (route.distance || km * 1000) / 1000, durationMinutes: Math.max(1, Math.round((route.time || km / (walking ? 4.5 : 25) * 3600) / 60)), mode: walking ? '步行' : '驾车', estimated: false });
            } else {
              drawFallback(from, to, color);
              summaries.push({ day, from: from.name, to: to.name, distanceKm: km, durationMinutes: Math.max(1, Math.round(km / (walking ? 4.5 : 25) * 60)), mode: walking ? '步行' : '驾车', estimated: true });
            }
            resolve();
          });
        }));
      }
    });

    Promise.all(routePromises).then(() => {
      if (cancelled) return;
      setSegments([...summaries].sort((a, b) => a.day - b.day));
      setUsingEstimate(fallbackUsed || summaries.some((item) => item.estimated));
      if (overlays.length) map.setFitView(overlays, false, [100, 80, 180, 80]);
    });

    return () => { cancelled = true; map.destroy(); mapRef.current = null; };
  }, [loaded, guide, dayStops, visibleDays]);

  if (!guide) return <div className="relative z-10 flex min-h-screen items-center justify-center text-white/60">正在读取行程…</div>;

  const navigateToPoi = (poi: POI) => navigate(`/poi/${poi.id}`);
  const openNavigation = (poi: POI) => { window.location.href = `https://uri.amap.com/navigation?to=${poi.longitude},${poi.latitude},${encodeURIComponent(poi.name)}&mode=car&coordinate=gaode&callnative=1`; };
  const addNearbyToPool = (poi: POI) => {
    if (readOnly || !guide) return;
    const existingIds = new Set([...(guide.unscheduledItems || []).map((slot) => slot.poi.id), ...guide.dayPlans.flatMap((day) => day.slots.map((slot) => slot.poi.id))]);
    if (existingIds.has(poi.id)) return;
    updateCurrentGuide({ ...guide, unscheduledItems: [...(guide.unscheduledItems || []), { time: '待安排', label: typeMeta(poi, '').name, poi, durationMinutes: poi.duration || 60 }] });
    setNearby((items) => items.filter((item) => item.id !== poi.id));
  };

  return (
    <div className="relative z-10 h-screen overflow-hidden bg-slate-950 pt-16">
      <button onClick={() => readOnly ? navigate(-1) : navigate(`/trips/${guide.id}`)} className="absolute left-3 top-20 z-[220] flex items-center gap-1 rounded-xl border border-white/10 bg-slate-950/90 px-3 py-2 text-sm text-white backdrop-blur"><ChevronLeft size={17} />返回行程</button>
      <aside className="absolute bottom-0 left-0 top-16 z-[150] hidden w-[360px] overflow-y-auto border-r border-white/10 bg-slate-950/95 p-4 pt-16 backdrop-blur-xl lg:block">
        <h1 className="text-xl font-bold text-white">{guide.title || `${guide.cityName} · ${guide.days}天行程`}</h1>
        {usingEstimate && <p className="mt-2 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200">部分路线暂为估算，地点和游览顺序不受影响。</p>}
        <div className="mt-4 space-y-4">
          {visibleDays.map(({ day, stops }) => <section key={day}><h2 className="mb-2 font-bold" style={{ color: DAY_COLORS[(day - 1) % DAY_COLORS.length] }}>第{day}天</h2>{stops.map((stop) => <button key={`${day}-${stop.order}`} onClick={() => setSelectedStop(stop)} className="mb-2 flex w-full items-center gap-3 rounded-xl bg-white/5 p-3 text-left"><b className="text-xs text-white">D{day}-{stop.order}</b><span className="min-w-0 flex-1 truncate text-sm text-white/75">{stop.time} · {stop.poi.name}</span></button>)}{segments.filter((segment) => segment.day === day).map((segment) => <div key={`${day}-${segment.from}-${segment.to}`} className="mb-1 flex items-center gap-2 px-2 text-[11px] text-white/35"><Route size={11} />{segment.from} → {segment.to} · {segment.mode} {segment.distanceKm.toFixed(1)}km / {segment.durationMinutes}分钟{segment.estimated ? '（估算）' : ''}</div>)}</section>)}
        </div>
      </aside>
      <div className="absolute left-0 right-0 top-20 z-[210] flex gap-2 overflow-x-auto px-3 pb-2 lg:left-[360px]">
        <button onClick={() => setSelectedDay(0)} className={`shrink-0 rounded-xl px-4 py-2 text-sm ${selectedDay === 0 ? 'bg-white text-slate-900' : 'bg-slate-950/85 text-white'}`}>全部</button>
        {dayStops.map(({ day }) => <button key={day} onClick={() => setSelectedDay(day)} style={selectedDay === day ? { backgroundColor: DAY_COLORS[(day - 1) % DAY_COLORS.length] } : undefined} className={`shrink-0 rounded-xl px-4 py-2 text-sm text-white ${selectedDay === day ? '' : 'bg-slate-950/85'}`}>第{day}天</button>)}
      </div>
      {weather && <div className="absolute right-3 top-32 z-[210] flex items-center gap-2 rounded-xl bg-slate-950/85 px-3 py-2 text-xs text-white backdrop-blur"><CloudSun size={16} className="text-amber-300" />{guide.cityName} {weather.weather} {weather.temperature}℃</div>}
      <div ref={mapContainerRef} className="absolute bottom-0 left-0 right-0 top-16 lg:left-[360px]" />
      {(loading || error) && <div className="absolute inset-0 z-[205] grid place-items-center bg-slate-950/80 text-white">{error ? `地图加载失败：${error.message}` : '正在生成多日路线地图…'}</div>}
      <div className="absolute bottom-3 right-3 z-[210] hidden flex-wrap gap-2 rounded-xl bg-slate-950/90 p-2 text-xs text-white lg:flex">
        <span><MapPin size={13} className="inline text-sky-400" /> 景点</span><span><Utensils size={13} className="inline text-amber-400" /> 餐饮</span><span><Building2 size={13} className="inline text-violet-400" /> 酒店/民宿</span><span><Route size={13} className="inline text-cyan-300" /> {segments.length}段路线</span>
      </div>
      {selectedStop && <div className="absolute bottom-3 left-3 right-3 z-[230] rounded-2xl border border-white/10 bg-slate-950/95 p-4 text-white shadow-2xl backdrop-blur-xl lg:left-auto lg:w-[390px]">
        <div className="flex items-start gap-3"><div className="rounded-lg bg-primary px-2 py-1 text-xs font-bold">D{selectedStop.day}-{selectedStop.order}</div><div className="min-w-0 flex-1"><h2 className="truncate font-bold">{selectedStop.poi.name}</h2><p className="mt-1 text-xs text-white/45">{selectedStop.time} · {typeMeta(selectedStop.poi, selectedStop.label).name} · 约{selectedStop.poi.duration || 60}分钟</p></div></div>
        <div className={`mt-3 grid ${readOnly ? 'grid-cols-2' : 'grid-cols-3'} gap-2 text-xs`}><button onClick={() => navigateToPoi(selectedStop.poi)} className="rounded-xl bg-white/10 py-2">地点详情</button>{!readOnly && <button onClick={() => setPoiStatus(selectedStop.poi.id, poiStatuses[selectedStop.poi.id] === 'completed' ? 'pending' : 'completed')} className="rounded-xl bg-emerald-500/20 py-2 text-emerald-300">{poiStatuses[selectedStop.poi.id] === 'completed' ? '撤销完成' : '设为完成'}</button>}<button onClick={() => openNavigation(selectedStop.poi)} className="flex items-center justify-center gap-1 rounded-xl bg-cyan-500/20 py-2 text-cyan-200"><Navigation size={13} />导航</button></div>
        {nearby.length > 0 && <div className="mt-3 border-t border-white/10 pt-3"><p className="mb-2 text-xs text-white/45">附近3公里 · {readOnly ? '推荐地点' : '可加入备选池'}</p><div className="flex gap-2 overflow-x-auto">{nearby.map((poi) => <button key={poi.id} onClick={() => readOnly ? navigateToPoi(poi) : addNearbyToPool(poi)} className="flex shrink-0 items-center gap-1 rounded-lg bg-white/5 px-2 py-1.5 text-[11px] text-white/65"><Plus size={12} />{poi.name}</button>)}</div></div>}
      </div>}
      <button onClick={() => mapRef.current?.setFitView()} className="absolute bottom-24 right-3 z-[215] grid h-11 w-11 place-items-center rounded-xl bg-slate-950/90 text-cyan-300 lg:bottom-16"><LocateFixed size={20} /></button>
    </div>
  );
};
