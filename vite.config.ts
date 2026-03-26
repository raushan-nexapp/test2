import { fileURLToPath, URL } from 'node:url'
import path from 'node:path'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import tailwindcss from '@tailwindcss/vite'
import VueI18nPlugin from '@intlify/unplugin-vue-i18n/vite'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueDevTools(),
    tailwindcss(),
    VueI18nPlugin({
      include: [path.resolve(__dirname, './src/i18n/**')]
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  define: {
    UI_VERSION: JSON.stringify(process.env.npm_package_version),
    REQUIRED_API_VERSION: JSON.stringify(process.env.npm_package_config_requiredApiVersion)
  },
  server: {
    proxy: {
      '/api': {
        target: `https://${process.env.VITE_STANDALONE_API_HOST || '103.126.196.184:9090'}`,
        changeOrigin: true,
        secure: false
      }
    }
  }
})
