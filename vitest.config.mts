import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Not offered on the site, but it has to keep working. What is hidden is in tests/atcoder.test.ts
    env: { NEXT_PUBLIC_ATCODER: 'on' },
  },
});
