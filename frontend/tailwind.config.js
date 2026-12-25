/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        accent: {
          DEFAULT: '#F5B818',
          hover: '#ffc93c',
          dark: '#d99b00',
          ink: '#8a5f00',
        },
        dark: {
          DEFAULT: '#1c1d20',
          alt: '#232426',
          hero: '#141517',
        },
        muted: '#525760',
        line: '#e4e6ea',
        surface: '#f6f6f7',
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'sans-serif',
        ],
      },
      borderRadius: {
        DEFAULT: '8px',
        lg: '14px',
      },
    },
  },
  plugins: [],
}
