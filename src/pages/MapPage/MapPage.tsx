import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MapPin, Navigation, LocateFixed } from 'lucide-react';
import { useGuideStore } from '../../stores/useGuideStore';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';
import { useAmapLoader } from '../../hooks/useAmapLoader';

const SNAP = {
  collapsed: 180,
  half: 0.5,
  full: 0.85,
};

export const MapPage: React.FC = () => {
  const navigate = useNavigate();
  const guide = useGuideStore((state) => state.generatedGuide);
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const { loaded, loading, error } = useAmapLoader();
  const [locating, setLocating] = useState(false);
  const [locationInfo, setLocationInfo] = useState<{ lng: number; lat: number; addr?: string } | null>(null);

  // Sheet: 0=collapsed, 1=half, 2=full
  const [snapIndex, setSnapIndex] = useState(0);
  const sheetRef = useRef<HTMLDivElement>(null);
  const startY = useRef(0);
  const startSnap = useRef(0);
  const dragging = useRef(false);
  const listScrollRef = useRef<HTMLDivElement>(null);

  const allPOIs = guide?.dayPlans.flatMap((day) =>
    day.slots.map((s) => s.poi)
  ) ?? [];
  const uniquePOIs = Array.from(
    new Map(allPOIs.map((p) => [p.id, p])).values()
  );

  const getSheetHeight = (idx: number) => {
    const vh = window.innerHeight;
    if (idx === 0) return SNAP.collapsed;
    if (idx === 1) return vh * SNAP.half;
    return vh * SNAP.full;
  };

  const snapTo = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(2, idx));
    setSnapIndex(clamped);
  }, []);

  // Touch handlers for the drag handle area
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    dragging.current = true;
    startY.current = e.touches[0].clientY;
    startSnap.current = snapIndex;
    if (sheetRef.current) {
      sheetRef.current.style.transition = 'none';
    }
  }, [snapIndex]);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!dragging.current || !sheetRef.current) return;
    const delta = startY.current - e.touches[0].clientY; // positive = drag up
    const baseH = getSheetHeight(startSnap.current);
    const newH = Math.max(SNAP.collapsed * 0.5, Math.min(window.innerHeight * 0.95, baseH + delta));
    sheetRef.current.style.height = `${newH}px`;

    // Update list scrollable area
    if (listScrollRef.current) {
      listScrollRef.current.style.height = `${newH - 32}px`;
    }
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    if (!dragging.current || !sheetRef.current) return;
    dragging.current = false;
    sheetRef.current.style.transition = 'height 0.3s cubic-bezier(0.32, 0.72, 0, 1)';

    const endY = e.changedTouches[0].clientY;
    const delta = startY.current - endY;
    const baseH = getSheetHeight(startSnap.current);
    const currentH = baseH + delta;
    const vh = window.innerHeight;

    // Determine snap target based on current height
    if (delta < -40) {
      // Dragged down
      if (startSnap.current === 2) snapTo(1);
      else if (startSnap.current === 1) snapTo(0);
      else snapTo(0);
    } else if (delta > 40) {
      // Dragged up
      if (startSnap.current === 0) snapTo(1);
      else if (startSnap.current === 1) snapTo(2);
      else snapTo(2);
    } else {
      // Small movement - snap based on position
      const halfH = vh * SNAP.half;
      const fullH = vh * SNAP.full;
      if (currentH < (SNAP.collapsed + halfH) / 2) snapTo(0);
      else if (currentH < (halfH + fullH) / 2) snapTo(1);
      else snapTo(2);
    }
  }, [snapTo]);

  const locateMe = useCallback(() => {
    if (!window.AMap || !mapRef.current) return;
    setLocating(true);

    const geolocation = new window.AMap.Geolocation({
      enableHighAccuracy: true,
      timeout: 10000,
    });

    geolocation.getCurrentPosition(
      (status: string, result: any) => {
        setLocating(false);
        if (status === 'complete' && result.position) {
          const pos = result.position;
          mapRef.current.setCenter(pos);
          mapRef.current.setZoom(15);
          const marker = new window.AMap.Marker({
            position: pos,
            content: `<div style="width:16px;height:16px;background:#00d4ff;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,212,255,0.5);"></div>`,
            offset: new window.AMap.Pixel(-8, -8),
          });
          mapRef.current.add(marker);
          setLocationInfo({
            lng: pos.getLng(),
            lat: pos.getLat(),
            addr: result.formattedAddress || '已定位',
          });
        } else if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const lnglat = new window.AMap.LngLat(pos.coords.longitude, pos.coords.latitude);
              mapRef.current.setCenter(lnglat);
              mapRef.current.setZoom(15);
              const marker = new window.AMap.Marker({
                position: lnglat,
                content: `<div style="width:16px;height:16px;background:#00d4ff;border-radius:50%;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,212,255,0.5);"></div>`,
                offset: new window.AMap.Pixel(-8, -8),
              });
              mapRef.current.add(marker);
              setLocationInfo({ lng: pos.coords.longitude, lat: pos.coords.latitude });
            },
            () => alert('定位失败，请检查浏览器定位权限')
          );
        }
      }
    );
  }, []);

  const openNavigation = (poi: { longitude?: number; latitude?: number; name: string }) => {
    if (!poi.longitude || !poi.latitude) return;
    const webUrl = `https://uri.amap.com/navigation?to=${poi.longitude},${poi.latitude},${encodeURIComponent(poi.name)}&mode=car&coordinate=gaode&callnative=1`;
    window.location.href = webUrl;
  };

  useEffect(() => {
    if (!loaded || !mapContainerRef.current || !window.AMap || uniquePOIs.length === 0) return;

    const firstPoi = uniquePOIs[0];
    let centerLng = 116.397428;
    let centerLat = 39.90923;
    if (firstPoi?.longitude && firstPoi?.latitude) {
      centerLng = firstPoi.longitude;
      centerLat = firstPoi.latitude;
    }

    const map = new window.AMap.Map(mapContainerRef.current, {
      zoom: 12,
      center: [centerLng, centerLat],
      scrollWheel: true,
    });
    mapRef.current = map;

    const markers: any[] = [];
    uniquePOIs.forEach((poi) => {
      if (!poi.longitude || !poi.latitude) return;
      const marker = new window.AMap.Marker({
        position: [poi.longitude, poi.latitude],
        title: poi.name,
        label: {
          content: `<div style="color:#fff;font-size:12px;background:rgba(124,58,237,0.9);padding:4px 8px;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.3);white-space:nowrap;">${poi.name}</div>`,
          direction: 'top',
          offset: new window.AMap.Pixel(0, -5),
        },
      });
      marker.on('click', () => navigate(`/poi/${poi.id}`));
      map.add(marker);
      markers.push(marker);
    });

    if (markers.length > 1) {
      map.setFitView(markers, false, [60, 60, 60, 300]);
    }

    return () => { mapRef.current = null; };
  }, [loaded, uniquePOIs, navigate]);

  if (!guide) {
    return (
      <PageContainer className="flex flex-col items-center justify-center">
        <MapPin size={48} className="text-text-muted mx-auto mb-4" />
        <p className="text-text-muted mb-4">请先生成攻略</p>
        <motion.button whileTap={{ scale: 0.96 }} onClick={() => navigate('/search')} className="bg-primary text-white px-6 py-3 rounded-2xl font-medium">
          去搜索
        </motion.button>
      </PageContainer>
    );
  }

  const sheetH = getSheetHeight(snapIndex);

  return (
    <PageContainer padding={false}>
      <div className="md:hidden"><Header showBack title="地图模式" /></div>
      <div className="pt-16 md:pt-16 h-screen relative">
        {/* Map */}
        <div ref={mapContainerRef} className="absolute inset-0 w-full h-full" />

        {/* Loading */}
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-dark/80 backdrop-blur-sm" style={{ zIndex: 50 }}>
            <div className="text-center">
              <div className="w-8 h-8 border-2 border-purple-500/30 border-t-purple-500 rounded-full animate-spin mx-auto mb-3" />
              <p className="text-white/60 text-sm">地图加载中...</p>
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 50 }}>
            <div className="text-center px-4">
              <MapPin size={48} className="text-red-400 mx-auto mb-4" />
              <p className="text-red-400 mb-2">地图加载失败</p>
              <p className="text-sm text-white/40">{error.message}</p>
            </div>
          </div>
        )}

        {/* Control buttons */}
        <div className="absolute top-20 md:top-4 right-3 flex flex-col gap-2" style={{ zIndex: 100 }}>
          <motion.button whileTap={{ scale: 0.9 }} onClick={locateMe} disabled={locating}
            className="w-11 h-11 bg-surface-dark/90 backdrop-blur-xl border border-white/10 rounded-xl flex items-center justify-center shadow-lg disabled:opacity-50">
            {locating ? <div className="w-5 h-5 border-2 border-purple-500/30 border-t-purple-500 rounded-full animate-spin" /> : <LocateFixed size={20} className="text-cyan-400" />}
          </motion.button>
          {uniquePOIs[0]?.longitude && uniquePOIs[0]?.latitude && (
            <motion.button whileTap={{ scale: 0.9 }} onClick={() => openNavigation(uniquePOIs[0])}
              className="w-11 h-11 bg-surface-dark/90 backdrop-blur-xl border border-white/10 rounded-xl flex items-center justify-center shadow-lg">
              <Navigation size={20} className="text-purple-400" />
            </motion.button>
          )}
        </div>

        {/* Location toast */}
        {locationInfo && (
          <div className="absolute top-20 md:top-4 left-3 right-16" style={{ zIndex: 100 }}>
            <div className="bg-surface-dark/90 backdrop-blur-xl border border-white/10 rounded-xl px-3 py-2 flex items-center gap-2 shadow-lg">
              <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              <span className="text-xs text-white/70 truncate">{locationInfo.addr || '已定位'}</span>
            </div>
          </div>
        )}

        {/* Bottom Sheet */}
        <div
          ref={sheetRef}
          className="absolute bottom-0 left-0 right-0 bg-surface-dark/95 backdrop-blur-xl border-t border-white/10 rounded-t-3xl overflow-hidden"
          style={{ zIndex: 200, height: `${sheetH}px`, transition: 'height 0.3s cubic-bezier(0.32, 0.72, 0, 1)' }}
        >
          {/* Drag Handle - touch area */}
          <div
            className="flex justify-center pt-3 pb-1 cursor-grab active:cursor-grabbing select-none"
            style={{ touchAction: 'none' }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onMouseDown={(e) => {
              dragging.current = true;
              startY.current = e.clientY;
              startSnap.current = snapIndex;
              if (sheetRef.current) sheetRef.current.style.transition = 'none';
              const onMove = (ev: MouseEvent) => {
                if (!dragging.current || !sheetRef.current) return;
                const delta = startY.current - ev.clientY;
                const baseH = getSheetHeight(startSnap.current);
                const newH = Math.max(SNAP.collapsed * 0.5, Math.min(window.innerHeight * 0.95, baseH + delta));
                sheetRef.current.style.height = `${newH}px`;
                if (listScrollRef.current) listScrollRef.current.style.height = `${newH - 32}px`;
              };
              const onUp = (ev: MouseEvent) => {
                if (!dragging.current || !sheetRef.current) return;
                dragging.current = false;
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
                sheetRef.current.style.transition = 'height 0.3s cubic-bezier(0.32, 0.72, 0, 1)';
                const delta = startY.current - ev.clientY;
                const baseH = getSheetHeight(startSnap.current);
                const currentH = baseH + delta;
                const vh = window.innerHeight;
                if (delta < -40) {
                  if (startSnap.current === 2) snapTo(1);
                  else if (startSnap.current === 1) snapTo(0);
                  else snapTo(0);
                } else if (delta > 40) {
                  if (startSnap.current === 0) snapTo(1);
                  else if (startSnap.current === 1) snapTo(2);
                  else snapTo(2);
                } else {
                  const halfH = vh * SNAP.half;
                  const fullH = vh * SNAP.full;
                  if (currentH < (SNAP.collapsed + halfH) / 2) snapTo(0);
                  else if (currentH < (halfH + fullH) / 2) snapTo(1);
                  else snapTo(2);
                }
              };
              document.addEventListener('mousemove', onMove);
              document.addEventListener('mouseup', onUp);
            }}
          >
            <div className="w-10 h-1 bg-white/30 rounded-full" />
          </div>

          {/* Scrollable List */}
          <div
            ref={listScrollRef}
            className="overflow-y-auto"
            style={{ height: `${sheetH - 32}px`, transition: 'height 0.3s cubic-bezier(0.32, 0.72, 0, 1)' }}
          >
            <div className="p-4 pb-8">
              <h3 className="font-bold text-text-primary mb-3">
                行程路线 ({uniquePOIs.length} 个地点)
              </h3>
              <div className="space-y-2">
                {uniquePOIs.map((poi) => (
                  <motion.div key={poi.id} className="flex items-center gap-3 p-3 bg-surface rounded-xl">
                    <motion.div whileTap={{ scale: 0.95 }} onClick={() => navigate(`/poi/${poi.id}`)} className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                      <img src={poi.images[0]} alt={poi.name} className="w-12 h-12 rounded-lg object-cover flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="font-medium text-text-primary text-sm">{poi.name}</div>
                        <div className="text-xs text-text-muted truncate">{poi.address}</div>
                      </div>
                    </motion.div>
                    {poi.longitude && poi.latitude && (
                      <motion.button whileTap={{ scale: 0.9 }} onClick={() => openNavigation(poi)}
                        className="flex-shrink-0 px-3 py-2 bg-gradient-to-r from-purple-500 to-cyan-500 rounded-xl flex items-center gap-1.5 text-white text-xs font-medium">
                        <Navigation size={12} /> 导航
                      </motion.button>
                    )}
                  </motion.div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageContainer>
  );
};
