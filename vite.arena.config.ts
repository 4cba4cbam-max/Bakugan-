import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: path.resolve(__dirname, 'arena-client'),
  base: '/arena/',
  plugins: [react(), tailwindcss()],
  publicDir: path.resolve(__dirname, 'arena-client/public'),
  build: { outDir: path.resolve(__dirname, 'public/arena'), emptyOutDir: true },
  resolve: { alias: { '@': path.resolve(__dirname, 'arena-client') } },
});
