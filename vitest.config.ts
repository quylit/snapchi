import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.{test,spec,vitest}.ts', 'tests/unit.{test,spec}.ts'],
    reporters: ['default', 'json'],
    outputFile: '.ai/evidence/latest/unit_tests.json',
  },
});
