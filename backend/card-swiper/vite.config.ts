import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Dev harness only. Port 5174 so it can run next to frontend/ (5173).
export default defineConfig({
  plugins: [react()],
  server: { port: 5174 },
})
