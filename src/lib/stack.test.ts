import { describe, expect, it } from 'vitest';
import { stack } from './stack.ts';

describe('stack', () => {
  it('pushes close calls down so they never overlap', () => {
    const r = stack(
      [
        { top: 100, height: 14, lanes: [0] },
        { top: 114, height: 14, lanes: [0] },
        { top: 200, height: 14, lanes: [0] },
        { top: 114, height: 14, lanes: [1] },
      ],
      30,
    );
    expect(r[0]).toEqual({ top: 100, height: 30 });
    expect(r[1].top).toBe(132);
    expect(r[2].top).toBe(200);
    expect(r[3].top).toBe(114); // other column: untouched
  });
});
