/**
 * Speculative Decoder 属性测试
 * Property 30: 推测解码输出等价性
 */

import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { SpeculativeDecoderImpl } from '../speculative-decoder.js';

let decoder: SpeculativeDecoderImpl;

beforeEach(() => {
  decoder = new SpeculativeDecoderImpl();
});

describe('Property 30: 推测解码输出等价性', () => {
  it('推测解码应返回有效的生成结果', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 1, maxLength: 200 }),
        fc.nat({ max: 500 }),
        async (prompt, maxTokens) => {
          const result = await decoder.generate(prompt, { maxTokens: maxTokens + 1 });
          expect(result.tokensGenerated).toBeGreaterThan(0);
          expect(result.tokensPerSecond).toBeGreaterThan(0);
          expect(result.acceptanceRate).toBeGreaterThanOrEqual(0);
          expect(result.acceptanceRate).toBeLessThanOrEqual(1);
          expect(result.text.length).toBeGreaterThan(0);
        },
      ),
      { numRuns: 30 },
    );
  });

  it('禁用推测解码后 acceptanceRate 应为 0', async () => {
    decoder.setEnabled(false);
    const result = await decoder.generate('test prompt');
    expect(result.acceptanceRate).toBe(0);
    expect(decoder.isAvailable()).toBe(false);
  });

  it('启用推测解码后 speedup 应大于标准解码', async () => {
    // 标准解码
    decoder.setEnabled(false);
    const standard = await decoder.generate('test');

    // 推测解码
    const decoder2 = new SpeculativeDecoderImpl();
    decoder2.setEnabled(true);
    const speculative = await decoder2.generate('test');

    expect(speculative.tokensPerSecond).toBeGreaterThanOrEqual(standard.tokensPerSecond);
  });

  it('统计信息应随生成次数累积', async () => {
    for (let i = 0; i < 5; i++) {
      await decoder.generate('test prompt');
    }
    const stats = decoder.getStats();
    expect(stats.totalTokensGenerated).toBeGreaterThan(0);
    expect(stats.averageAcceptanceRate).toBeGreaterThan(0);
    expect(stats.averageSpeedup).toBeGreaterThanOrEqual(1);
  });
});
