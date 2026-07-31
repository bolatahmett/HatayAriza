import { describe, expect, it } from 'vitest';

describe('test environment', () => {
  it('provides a browser-like document with DOM matchers', () => {
    const node = document.createElement('div');
    node.textContent = 'HatayArıza';
    document.body.append(node);

    expect(node).toBeInTheDocument();
  });
});
