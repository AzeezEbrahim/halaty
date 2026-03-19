import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: [
      'packages/types/src/**/*.test.ts',
      'packages/supabase/src/**/*.test.ts',
      'apps/web/lib/**/*.test.ts',
    ],
    exclude: ['**/node_modules/**', '**/dist/**', '**/.next/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: [
        'apps/web/lib/**/*.ts',
        'packages/types/src/**/*.ts',
        'packages/supabase/src/**/*.ts',
      ],
    },
  },
  resolve: {
    alias: {
      '@workspace/types/schemas': path.resolve(__dirname, 'packages/types/src/schemas/index.ts'),
      '@workspace/supabase/server': path.resolve(__dirname, 'packages/supabase/src/server.ts'),
      '@workspace/supabase/client': path.resolve(__dirname, 'packages/supabase/src/client.ts'),
      '@workspace/ui/lib/utils': path.resolve(__dirname, 'packages/ui/src/lib/utils.ts'),
    },
  },
});
