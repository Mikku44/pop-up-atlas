import { defineConfig } from 'vite';
// hmr off: several agents edit files while captures run; a hot reload mid-capture breaks it. Reload the page by hand.
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 2000 }, server: { port: 5173, hmr: false } });
