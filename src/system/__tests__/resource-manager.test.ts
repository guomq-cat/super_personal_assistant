/**
 * 智能资源管理器 - 属性测试
 * Property 25: 资源不足时有序降级
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { ResourceManagerImpl } from '../resource-manager.js';

describe('ResourceManager', () => {
  describe('Property 25: 资源不足时有序降级', () => {
    it('降级顺序正确且每次释放可量化内存', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1024, max: 16384 }),
          fc.integer({ min: 0, max: 16384 }),
          (totalMB, usedMB) => {
            // 确保 usedMB 不超过 totalMB
            const actualUsed = Math.min(usedMB, totalMB);
            const mgr = new ResourceManagerImpl({ gpuMemoryTotalMB: totalMB });
            mgr.setResourceUsage({ gpuMemoryUsedMB: actualUsed });

            // 预期降级顺序
            const expectedOrder: Array<'disable_speculative' | 'reduce_quantization' | 'reduce_model_size' | 'none'> = [
              'disable_speculative',
              'reduce_quantization',
              'reduce_model_size',
            ];

            const results = [];
            for (let i = 0; i < 4; i++) {
              const result = mgr.applyDegradation();
              results.push(result);
            }

            // 前 3 次降级按顺序执行
            for (let i = 0; i < 3; i++) {
              expect(results[i].action).toBe(expectedOrder[i]);
              expect(results[i].freedMemoryMB).toBeGreaterThan(0);
            }

            // 第 4 次无法再降级
            expect(results[3].action).toBe('none');
            expect(results[3].freedMemoryMB).toBe(0);

            // 每次降级后 GPU 使用量应减少
            const finalUsage = mgr.getResourceUsage();
            expect(finalUsage.gpuMemoryUsedMB).toBeLessThanOrEqual(actualUsed);

            // 降级历史完整（只记录实际降级步骤，不含 none）
            const history = mgr.getDegradationHistory();
            expect(history).toHaveLength(3);
          },
        ),
        { numRuns: 50 },
      );
    });

    it('canAllocate 正确反映可用资源', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1024, max: 16384 }),
          fc.integer({ min: 0, max: 16384 }),
          fc.integer({ min: 1, max: 8192 }),
          (totalMB, usedMB, requiredMB) => {
            const actualUsed = Math.min(usedMB, totalMB);
            const mgr = new ResourceManagerImpl({ gpuMemoryTotalMB: totalMB });
            mgr.setResourceUsage({ gpuMemoryUsedMB: actualUsed });

            const available = totalMB - actualUsed;
            expect(mgr.canAllocate(requiredMB)).toBe(available >= requiredMB);
            expect(mgr.getAvailableVRAMMB()).toBe(available);
          },
        ),
        { numRuns: 50 },
      );
    });
  });
});
