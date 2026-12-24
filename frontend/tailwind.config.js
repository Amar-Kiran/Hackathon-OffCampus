/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#eef4ff',
          100: '#dce7fe',
          200: '#c0d5fd',
          300: '#94b8fa',
          400: '#6192f6',
          500: '#3c6df0',
          600: '#254ee5',
          700: '#1d3cd2',
          800: '#1c33a9',
          900: '#0f2557',
          950: '#0a1938',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgb(15 37 87 / 0.05), 0 1px 2px -1px rgb(15 37 87 / 0.04)',
        elevated: '0 10px 25px -5px rgb(15 37 87 / 0.08), 0 4px 10px -4px rgb(15 37 87 / 0.05)',
      },
    },
  },
  plugins: [],
};
