import { useState, useEffect, useCallback } from 'react';
import { AMAP_CONFIG } from '../constants/amap';

interface AmapLoaderState {
  loaded: boolean;
  loading: boolean;
  error: Error | null;
}

declare global {
  interface Window {
    AMap?: any;
    _AMapSecurityConfig?: any;
  }
}

export const useAmapLoader = (): AmapLoaderState => {
  const [state, setState] = useState<AmapLoaderState>({
    loaded: false,
    loading: false,
    error: null,
  });

  const loadScript = useCallback(() => {
    const apiKey = AMAP_CONFIG.key;
    if (!apiKey) {
      setState({ loaded: false, loading: false, error: new Error('AMap API key is required') });
      return;
    }

    if (window.AMap) {
      setState({ loaded: true, loading: false, error: null });
      return;
    }

    if (document.querySelector('script[data-amap-key]')) {
      return;
    }

    setState(prev => ({ ...prev, loading: true }));

    // Set security config globally before loading script
    window._AMapSecurityConfig = AMAP_CONFIG.securityConfig;

    const script = document.createElement('script');
    // Route plugins render real roads when available. The map page falls back to
    // estimated dashed lines when a provider request is unavailable.
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${apiKey}&plugin=AMap.Geolocation,AMap.Walking,AMap.Driving,AMap.Transfer,AMap.Weather`;
    script.async = true;
    script.setAttribute('data-amap-key', apiKey);

    script.onload = () => {
      setTimeout(() => {
        if (window.AMap) {
          setState({ loaded: true, loading: false, error: null });
        } else {
          setState({ loaded: false, loading: false, error: new Error('AMap failed to initialize') });
        }
      }, 300);
    };

    script.onerror = () => {
      setState({ loaded: false, loading: false, error: new Error('Failed to load AMap script') });
    };

    document.head.appendChild(script);
  }, []);

  useEffect(() => {
    loadScript();
  }, [loadScript]);

  return state;
};
