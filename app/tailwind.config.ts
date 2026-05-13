import type { Config } from 'tailwindcss'

export default <Config>{
  content: [
    './components/**/*.{vue,ts}',
    './layouts/**/*.vue',
    './pages/**/*.vue',
    './composables/**/*.ts',
    './app.vue',
  ],
  theme: {
    extend: {
      colors: {
        learning: '#4F46E5',
        work: '#0891B2',
        workout: '#059669',
        content: '#D97706',
        family: '#EC4899',
        buffer: '#6B7280',
        admin: '#8B5CF6',
        meals: '#F59E0B',
        sleep: '#1F2937',
      },
    },
  },
}
