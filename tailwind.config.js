/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#FF6B35',
        secondary: '#F7931E',
        accent: '#00C9A7',
        background: '#0B0D17',
        'text-primary': '#FFFFFF',
        'text-secondary': 'rgba(255,255,255,0.7)',
        'text-muted': 'rgba(255,255,255,0.4)',
        'budget-budget': '#4ECDC4',
        'budget-economy': '#45B7D1',
        'budget-premium': '#FF6B35',
        'budget-luxury': '#9B59B6',
        'surface': 'rgba(255,255,255,0.08)',
        'surface-dark': '#12142A',
        'glass': 'rgba(255,255,255,0.05)',
        'glass-border': 'rgba(255,255,255,0.1)',
        'glow-purple': 'rgba(124,58,237,0.15)',
        'glow-cyan': 'rgba(6,182,212,0.15)',
      },
      fontFamily: {
        sans: ['Noto Sans SC', 'Inter', 'system-ui', 'sans-serif'],
        display: ['Noto Sans SC', 'Inter', 'system-ui', 'sans-serif'],
        numeric: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        '2xl': '16px',
        '3xl': '24px',
      },
      boxShadow: {
        'card': '0 8px 30px rgba(0,0,0,0.08)',
        'card-hover': '0 12px 40px rgba(0,0,0,0.12)',
        'float': '0 4px 20px rgba(0,0,0,0.1)',
        'glow': '0 0 30px rgba(124,58,237,0.15)',
        'glow-cyan': '0 0 30px rgba(6,182,212,0.15)',
        'glass': '0 8px 32px rgba(0,0,0,0.3)',
      },
      backgroundImage: {
        'dark-gradient': 'radial-gradient(ellipse at center, #0B0D17 0%, #050714 100%)',
        'glass-gradient': 'linear-gradient(135deg, rgba(124,58,237,0.1) 0%, rgba(6,182,212,0.05) 100%)',
      },
      animation: {
        'shimmer': 'shimmer 1.5s infinite',
        'float': 'float 3s ease-in-out infinite',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
      },
    },
  },
  plugins: [],
}