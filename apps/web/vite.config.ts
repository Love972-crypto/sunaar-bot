import { defineConfig, loadEnv, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { createReadStream, existsSync } from 'node:fs';
import path from 'node:path';

function prerenderedMetadataPreview() {
  return {
    name: 'sunaar-prerendered-metadata-preview',
    configurePreviewServer(server: { middlewares: { use: (handler: (request: any, response: any, next: () => void) => void) => void } }) {
      server.middlewares.use((request, response, next) => {
        if (request.method !== 'GET' || !request.url) return next();
        const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/\/+$/, '');
        if (!pathname || pathname === '/' || path.extname(pathname)) return next();
        if (pathname === '/api' || pathname.startsWith('/api/')) return next();

        const distRoot = path.resolve(process.cwd(), 'dist');
        const routeIndex = path.resolve(distRoot, `.${pathname}`, 'index.html');
        if (!routeIndex.startsWith(`${distRoot}${path.sep}`)) return next();

        const pagePath = existsSync(routeIndex) ? routeIndex : path.resolve(distRoot, '404.html');
        if (!existsSync(pagePath)) return next();

        response.statusCode = pagePath === routeIndex ? 200 : 404;
        response.setHeader('Content-Type', 'text/html; charset=utf-8');
        createReadStream(pagePath).pipe(response);
      });
    }
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxy: Record<string, ProxyOptions> = {
    '/api': {
      target: env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:4000',
      changeOrigin: true,
      configure(proxyServer) {
        proxyServer.on('proxyReq', (proxyRequest, request) => {
          const origin = request.headers.origin;
          if (/^http:\/\/(?:localhost|127\.0\.0\.1):4173$/.test(origin ?? '')) {
            proxyRequest.setHeader('origin', origin!.replace(':4173', ':5173'));
          }
        });
      }
    }
  };

  return {
    plugins: [prerenderedMetadataPreview(), react()],
    server: {
      proxy
    },
    preview: {
      proxy
    }
  };
});
