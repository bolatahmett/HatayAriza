import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        ink: '#10213b',
        paper: '#f7f4ee',
        terracotta: '#c95532',
        teal: '#147d92',
        mist: '#e8ede9',
      },
      borderRadius: {
        civic: '1.25rem',
      },
      boxShadow: {
        civic: '0 18px 50px -24px rgba(16, 33, 59, 0.38)',
        lift: '0 10px 28px -18px rgba(16, 33, 59, 0.34)',
      },
      fontFamily: {
        sans: [
          'Inter',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
} satisfies Config;
