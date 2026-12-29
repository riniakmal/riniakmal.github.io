import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './', // relatif, supaya bisa dipasang di alamat/subfolder mana pun
  plugins: [react(), tailwindcss()],
})
