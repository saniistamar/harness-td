import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The frontman serves the SPA and proxies spacetime under /stdb; in dev the
  // same shape is kept so the client code never branches on the environment.
  server: {
    proxy: {
      '/stdb': {
        target: 'http://localhost:8080',
        changeOrigin: false,
        ws: true,
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
  },
});
