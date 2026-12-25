import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  // Relative base: the built app can be served from any sub-folder (e.g. XAMPP).
  base: './',
  plugins: [react(), tailwind()],
  build: { chunkSizeWarningLimit: 1400 },
  test: { include: ['tests/**/*.test.ts'] },
});
