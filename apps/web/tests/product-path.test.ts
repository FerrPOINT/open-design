import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  // The shared setup can import this module through the project request client.
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

it('keeps API, asset and project paths within the configured mount', async () => {
  vi.stubEnv('NEXT_PUBLIC_OD_WEB_BASE_PATH', '/design');
  const { localProductPath, productPath } = await import('../src/product-path');

  expect(productPath('/')).toBe('/design/');
  expect(productPath('/api/pdlc/session')).toBe('/design/api/pdlc/session');
  expect(productPath('/model-icons/openai.svg')).toBe('/design/model-icons/openai.svg');
  expect(productPath('/design/projects/demo?tab=files#preview')).toBe('/design/projects/demo?tab=files#preview');
  expect(localProductPath('/design/projects/demo')).toBe('/projects/demo');
  expect(localProductPath('/designer')).toBe('/designer');
  expect(() => productPath('//outside.example/design')).toThrow();
});

it('preserves local standalone URLs without a mount', async () => {
  vi.stubEnv('NEXT_PUBLIC_OD_WEB_BASE_PATH', '');
  const { localProductPath, productPath } = await import('../src/product-path');

  expect(productPath('/api/pdlc/session')).toBe('/api/pdlc/session');
  expect(localProductPath('/projects/demo')).toBe('/projects/demo');
});
