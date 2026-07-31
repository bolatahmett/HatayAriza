import { describe, expect, it } from 'vitest';
import { metadata, viewport } from '@/app/layout';

describe('application shell metadata', () => {
  it('describes the Turkish civic reporting experience', () => {
    expect(metadata.title).toBe('HatayArıza | Kent Sorunlarını Bildir');
    expect(metadata.description).toContain('Hatay');
    expect(viewport.themeColor).toBe('#f7f4ee');
    expect(viewport).not.toHaveProperty('maximumScale');
  });
});
