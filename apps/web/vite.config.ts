import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The browser calls /api on the web server, which passes it on to the API.
const server = {
  port: 8080,
  proxy: { '/api': process.env.API_URL ?? 'http://localhost:3000' },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The "@/..." imports of the shadcn components.
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server,
  preview: server,
});
