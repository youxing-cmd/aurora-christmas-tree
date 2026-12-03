import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    __HAS_PRIVATE_MEMORIES__: JSON.stringify(
      fs.existsSync(path.resolve(__dirname, 'public/memories/manifest.json')),
    ),
  },
});
