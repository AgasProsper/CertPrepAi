/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: { extend: { colors: { ink: '#17213c', brand: '#6558d3', lilac: '#f0edff', muted: '#747c91' }, boxShadow: { card: '0 12px 36px rgba(37, 46, 79, .07)' } } },
  plugins: [],
};
