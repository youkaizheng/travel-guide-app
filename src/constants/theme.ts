export const THEME = {
  colors: {
    primary: '#FF6B35',
    secondary: '#F7931E',
    accent: '#00C9A7',
    background: '#FFFBF7',
    textPrimary: '#1A1A2E',
    textSecondary: '#4A4A5A',
    textMuted: '#8A8A9A',
    surface: '#F5F0EB',
  },
  budgetColors: {
    budget: '#4ECDC4',
    economy: '#45B7D1',
    premium: '#FF6B35',
    luxury: '#9B59B6',
  },
  gradients: {
    hero: 'linear-gradient(135deg, #FF6B35 0%, #F7931E 50%, #FFD93D 100%)',
    heroSoft: 'linear-gradient(135deg, rgba(255,107,53,0.1) 0%, rgba(247,147,30,0.1) 50%, rgba(255,217,61,0.1) 100%)',
  },
  fonts: {
    sans: "'Noto Sans SC', 'Inter', system-ui, sans-serif",
    numeric: "'Inter', system-ui, sans-serif",
  },
  radius: {
    sm: '8px',
    md: '12px',
    lg: '16px',
    xl: '24px',
  },
  shadows: {
    card: '0 8px 30px rgba(0,0,0,0.08)',
    cardHover: '0 12px 40px rgba(0,0,0,0.12)',
    float: '0 4px 20px rgba(0,0,0,0.1)',
  },
  animation: {
    fast: '150ms',
    normal: '300ms',
    slow: '500ms',
  },
} as const;
