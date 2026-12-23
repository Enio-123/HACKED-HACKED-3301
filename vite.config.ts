import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Na mesma origem dos outros apps do Enio (enio-123.github.io). Quem publica em outra pasta manda o --base.
export default defineConfig(({ mode }) => ({
  base: '/Rayo/',
  // Endereço completo do site: só a imagem do cartão do link precisa dele (index.html).
  define: { 'import.meta.env.VITE_SITE': JSON.stringify(loadEnv(mode, '.', 'VITE_').VITE_SITE ?? 'https://enio-123.github.io/Rayo/') },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.png', 'apple-touch-icon.png'],
      manifest: {
        // id fixo do app: nunca "./" (resolve pra origem e vira o mesmo app que os outros).
        id: '/Rayo/',
        name: 'Rayo',
        short_name: 'Rayo',
        description: 'Agenda, cups e PR Rayo da org.',
        lang: 'pt-BR',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0a0a0b',
        theme_color: '#0a0a0b',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        cacheId: 'rayo',
        // A versão nova assume na hora. Sem estas duas, ela espera a pessoa fechar todas as abas e janelas do app, e o plugin
        // só liga sozinho quando é ele que registra o service worker (aqui é src/lib/versao.ts).
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,woff2,webp,png}'],
        // O evento de versões anteriores fica no ar (public/assets) só pra quem ainda está com uma delas aberta.
        globIgnores: ['**/node_modules/**/*', '**/Tranca-{CLkCYvZ1,EbUkvG1x,DWgc2usP}.js'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  build: { target: 'es2022', sourcemap: false },
}));
