import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

// unplugin-swc compiles TS via the project's tsconfig (experimentalDecorators +
// emitDecoratorMetadata) so Nest's DI decorators work under vitest.
export default defineConfig({
  test: {
    globals: true,
    root: './',
    environment: 'node',
    // Only the TS sources — `nest build` also emits compiled *.spec.js into dist/,
    // which vitest would otherwise pick up and fail to load.
    include: ['src/**/*.spec.ts'],
  },
  plugins: [swc.vite()],
});
