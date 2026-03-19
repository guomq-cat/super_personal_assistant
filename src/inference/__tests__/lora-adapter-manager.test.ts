/**
 * LoRA Adapter Manager 属性测试
 * Property 27: LoRA adapter 热切换正确性
 * Property 28: LRU 缓存一致性
 * Property 45: 按模型独立 adapter 集合隔离性
 */

import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { LoraAdapterManagerImpl } from '../lora-adapter-manager.js';
import type { DomainType } from '../../types/common.js';
import type { AdapterInfo } from '../../types/model.js';

const ALL_DOMAINS: DomainType[] = [
  'time_management', 'wealth_planning', 'health_planning',
  'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
];

function makeAdapters(modelId: string, domains: DomainType[] = ALL_DOMAINS): AdapterInfo[] {
  return domains.map(domain => ({
    modelId,
    domain,
    version: '1.0.0',
    baseModelVersion: '1.0.0',
    lastFineTunedAt: Date.now(),
    qualityScore: 0.85,
    sizeMB: 65,
    precision: 'fp16' as const,
  }));
}

let manager: LoraAdapterManagerImpl;

beforeEach(() => {
  manager = new LoraAdapterManagerImpl();
});

const arbDomain = fc.constantFrom(...ALL_DOMAINS);

// ===== Property 27: LoRA adapter 热切换正确性 =====
describe('Property 27: LoRA adapter 热切换正确性', () => {
  it('switchAdapter 完成后 getActiveAdapter 应返回目标模型和领域', async () => {
    manager.registerModelAdapters('model-a', makeAdapters('model-a'));

    await fc.assert(
      fc.asyncProperty(arbDomain, async (domain) => {
        await manager.switchAdapter('model-a', domain);
        const active = manager.getActiveAdapter();
        expect(active).not.toBeNull();
        expect(active!.modelId).toBe('model-a');
        expect(active!.domain).toBe(domain);
      }),
      { numRuns: 30 },
    );
  });

  it('连续切换多个领域后，最后一个应为活跃', async () => {
    manager.registerModelAdapters('model-a', makeAdapters('model-a'));

    await fc.assert(
      fc.asyncProperty(fc.array(arbDomain, { minLength: 1, maxLength: 10 }), async (domains) => {
        for (const d of domains) {
          await manager.switchAdapter('model-a', d);
        }
        const active = manager.getActiveAdapter();
        expect(active!.domain).toBe(domains[domains.length - 1]);
      }),
      { numRuns: 20 },
    );
  });

  it('切换到不存在的 adapter 应抛出错误', async () => {
    await expect(manager.switchAdapter('nonexistent', 'time_management')).rejects.toThrow();
  });
});

// ===== Property 28: LRU 缓存一致性 =====
describe('Property 28: LRU 缓存一致性', () => {
  it('缓存数量不应超过 maxCachedAdapters', async () => {
    manager.registerModelAdapters('model-a', makeAdapters('model-a'));
    manager.updateCachePolicy({
      maxCachedAdapters: 3,
      evictionStrategy: 'lru',
      preloadDomains: [],
    });

    await fc.assert(
      fc.asyncProperty(
        fc.array(arbDomain, { minLength: 1, maxLength: 20 }),
        async (domains) => {
          for (const d of domains) {
            await manager.switchAdapter('model-a', d);
          }
          const cachedCount = manager.getCachedCount();
          expect(cachedCount).toBeLessThanOrEqual(3);
        },
      ),
      { numRuns: 20 },
    );
  });

  it('LRU 淘汰应移除最近最少使用的 adapter', async () => {
    manager.registerModelAdapters('model-a', makeAdapters('model-a'));
    manager.updateCachePolicy({
      maxCachedAdapters: 2,
      evictionStrategy: 'lru',
      preloadDomains: [],
    });

    // 按顺序切换 3 个不同领域
    await manager.switchAdapter('model-a', 'time_management');
    await manager.switchAdapter('model-a', 'wealth_planning');
    await manager.switchAdapter('model-a', 'health_planning');

    // time_management 应该被淘汰（最早使用）
    const statuses = manager.getAdapterStatus();
    const tmStatus = statuses.find(s => s.domain === 'time_management');
    expect(tmStatus!.state).toBe('unloaded');

    // health_planning 应该是 loaded（当前活跃）
    const hpStatus = statuses.find(s => s.domain === 'health_planning');
    expect(hpStatus!.state).toBe('loaded');
  });
});

// ===== Property 45: 按模型独立 adapter 集合隔离性 =====
describe('Property 45: 按模型独立 adapter 集合隔离性', () => {
  it('不同模型的 adapter 操作互不影响', async () => {
    manager.registerModelAdapters('model-a', makeAdapters('model-a'));
    manager.registerModelAdapters('model-b', makeAdapters('model-b'));

    await fc.assert(
      fc.asyncProperty(arbDomain, arbDomain, async (domainA, domainB) => {
        await manager.switchAdapter('model-a', domainA);
        const activeA = manager.getActiveAdapter();
        expect(activeA!.modelId).toBe('model-a');
        expect(activeA!.domain).toBe(domainA);

        await manager.switchAdapter('model-b', domainB);
        const activeB = manager.getActiveAdapter();
        expect(activeB!.modelId).toBe('model-b');
        expect(activeB!.domain).toBe(domainB);

        // model-a 的 adapter 信息应该仍然存在
        expect(manager.hasAdapter('model-a', domainA)).toBe(true);
        const domainsA = manager.getAvailableDomains('model-a');
        expect(domainsA).toHaveLength(7);
        const domainsB = manager.getAvailableDomains('model-b');
        expect(domainsB).toHaveLength(7);
      }),
      { numRuns: 20 },
    );
  });

  it('卸载一个模型的 adapter 不影响另一个模型', async () => {
    manager.registerModelAdapters('model-a', makeAdapters('model-a'));
    manager.registerModelAdapters('model-b', makeAdapters('model-b'));

    await manager.switchAdapter('model-a', 'time_management');
    await manager.unloadAdapter('model-a', 'time_management');

    // model-b 的 adapter 不受影响
    expect(manager.hasAdapter('model-b', 'time_management')).toBe(true);
    const statusB = manager.getAdapterStatus().filter(s => s.modelId === 'model-b');
    expect(statusB.every(s => s.state === 'unloaded')).toBe(true);
  });
});
