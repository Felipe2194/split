import path from 'node:path'
import basicSsl from '@vitejs/plugin-basic-ssl'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// `npm run dev:https` serves over HTTPS with a self-signed certificate, so a phone on the same Wi-Fi can try the contact picker.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'https' ? [basicSsl()] : [])],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  server: { host: true },
}))
