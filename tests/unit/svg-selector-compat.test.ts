import { describe, expect, it } from 'vitest';
import { optimize } from 'svgo';

describe('SVGO selector dependency compatibility', () => {
  it('keeps ordinary CSS selector matching and style inlining with patched transitive versions', () => {
    const source = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><style>g > .accent { fill: #f00; } .accent:not(.quiet) { stroke: #0f0; }</style><g><path class="accent" d="M0 0L10 10"/><path class="accent quiet" d="M0 2L10 12"/></g></svg>';
    const {data} = optimize(source, {plugins: [{name:'inlineStyles', params:{onlyMatchedOnce:false}}, 'convertStyleToAttrs']});
    const paths = data.match(/<path\b[^>]*\/>/g);
    expect(paths).toHaveLength(2);
    expect(paths![0]).toContain('fill="#f00"');
    expect(paths![0]).toContain('stroke="#0f0"');
    expect(paths![1]).toContain('fill="#f00"');
    expect(paths![1]).not.toContain('stroke=');
  });
});
