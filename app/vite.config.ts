import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import {fileURLToPath, URL} from 'node:url';

const srcDir = fileURLToPath(new URL('./src', import.meta.url));
const offlineFile = fileURLToPath(new URL('./src/lib/offline.ts', import.meta.url));

export default defineConfig(({mode})=>({
  base:'./',
  plugins:[react(),tailwind()],
  server:{
    host:'127.0.0.1',
    port:3000,

  },
  resolve:{alias:{
    ...(mode==='public'?{'@/lib/assistant':offlineFile}:{}),
    '@':srcDir
  }},
}));
