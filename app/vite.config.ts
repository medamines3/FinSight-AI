import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import {resolve} from 'node:path';
export default defineConfig(({mode})=>({
 base:'./',
 plugins:[react(),tailwind()],
 resolve:{alias:{
   ...(mode==='public'?{'@/lib/assistant':resolve('src/lib/offline.ts')}:{}),
   '@':resolve('src')
 }},
}));
