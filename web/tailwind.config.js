/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      colors: {
        ink: { 950: '#0b1020', 900: '#10172a', 800: '#172036', 700: '#202c48', 600: '#2c3a5c' },
        floor: { a: '#e9e2d3', b: '#ded5c2' },
      },
      keyframes: {
        pulseRing: {
          '0%': { boxShadow: '0 0 0 0 rgba(249,115,22,.65)' },
          '70%': { boxShadow: '0 0 0 12px rgba(249,115,22,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(249,115,22,0)' },
        },
      },
      animation: { pulseRing: 'pulseRing 1.4s ease-out infinite' },
    },
  },
  plugins: [],
};
