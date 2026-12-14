/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    // The panchang library loads astronomy-engine its own way (CommonJS). Make the app share that one copy,
    // or the library rejects our Observer. (The browser build bundles the module version; tests run in Node.)
    alias: { 'astronomy-engine': fileURLToPath(new URL(`./node_modules/astronomy-engine/${mode === 'test' ? 'astronomy.js' : 'esm/astronomy.js'}`, import.meta.url)) },
  },
  build: {
    target: 'es2023',
    rollupOptions: {
      output: {
        // Heavy, rarely-changing vendor code gets its own long-cached file.
        manualChunks(id: string) {
          if (id.includes('node_modules/@supabase')) return 'supabase'
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'react'
          return undefined
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: false,
    css: false,
  },
}))
