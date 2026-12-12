import type { Config } from 'tailwindcss'

/**
 * Theme colors resolve to CSS custom properties that the theme engine
 * (App.vue + usePepsiStore) animates via @property. `color-mix` keeps
 * Tailwind's opacity modifiers (e.g. `bg-accent/20`) working on top of
 * full-color variables.
 */
const themed = (name: string): string =>
  `color-mix(in srgb, var(${name}) calc(<alpha-value> * 100%), transparent)`

export default {
  content: ['./index.html', './src/**/*.{vue,ts}'],
  theme: {
    extend: {
      colors: {
        theme: {
          bg: themed('--theme-bg'),
          bg2: themed('--theme-bg-2'),
          primary: themed('--theme-primary'),
          accent: themed('--theme-accent'),
          surface: themed('--theme-surface'),
          ink: themed('--theme-ink'),
          strip: themed('--theme-strip'),
          cell: themed('--theme-cell-strip'),
          badge: themed('--theme-badge'),
          'badge-strip': themed('--theme-badge-strip'),
        },
        pepsi: {
          blue: '#004B93',
          royal: '#005CB9',
          red: '#E32934',
          ink: '#0A0B0E',
        },
      },
      fontFamily: {
        display: ['Montserrat', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        techno: ['Orbitron', 'Montserrat', 'system-ui', 'sans-serif'],
      },
      letterSpacing: {
        nav: '0.18em',
      },
      boxShadow: {
        floor: '0 40px 40px -20px rgb(0 0 0 / 0.55)',
        card: '0 24px 60px -24px rgb(0 0 0 / 0.5)',
      },
      transitionTimingFunction: {
        'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(1)', opacity: '0.6' },
          '100%': { transform: 'scale(1.8)', opacity: '0' },
        },
      },
      animation: {
        float: 'float 6s ease-in-out infinite',
        'pulse-ring': 'pulse-ring 1.8s cubic-bezier(0.16, 1, 0.3, 1) infinite',
      },
    },
  },
  plugins: [],
} satisfies Config
