/**
 * LoRA 适配器管理器
 * 管理所有基座模型的所有领域 LoRA adapter 的生命周期
 * 包括加载、卸载、热切换和 LRU 缓存
 */

import type { DomainType } from '../types/common.js';
import type { AdapterInfo, AdapterStatus } from '../types/model.js';
import type { CachePolicy } from '../types/resource.js';

const ALL_DOMAINS: DomainType[] = [
  'time_management', 'wealth_planning', 'health_planning',
  'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
];

export class LoraAdapterManagerImpl {
  /** modelId → domain → AdapterInfo */
  private adapters = new Map<string, Map<DomainType, AdapterInfo>>();
  /** modelId → domain → AdapterStatus */
  private statuses = new Map<string, Map<DomainType, AdapterStatus>>();
  /** 当前活跃的 adapter */
  private active: { modelId: string; domain: DomainType } | null = null;
  /** 缓存策略 */
  private cachePolicy: CachePolicy = {
    maxCachedAdapters: 3,
    evictionStrategy: 'lru',
    preloadDomains: [],
  };

  /**
   * 注册一个基座模型的 adapter 集合
   */
  registerModelAdapters(modelId: string, adapterInfos: AdapterInfo[]): void {
    const infoMap = new Map<DomainType, AdapterInfo>();
    const statusMap = new Map<DomainType, AdapterStatus>();
    for (const info of adapterInfos) {
      infoMap.set(info.domain, info);
      statusMap.set(info.domain, {
        modelId,
        domain: info.domain,
        state: 'unloaded',
        lastUsedAt: 0,
        memorySizeMB: info.sizeMB,
      });
    }
    this.adapters.set(modelId, infoMap);
    this.statuses.set(modelId, statusMap);
  }

  /**
   * 热切换到指定基座模型的指定领域 LoRA adapter（毫秒级）
   */
  async switchAdapter(modelId: string, domain: DomainType): Promise<void> {
    if (!this.hasAdapter(modelId, domain)) {
      throw new Error(`Adapter not found: model=${modelId}, domain=${domain}`);
    }

    // 卸载当前活跃 adapter（如果不同）
    if (this.active && (this.active.modelId !== modelId || this.active.domain !== domain)) {
      const prevStatus = this.getStatus(this.active.modelId, this.active.domain);
      if (prevStatus) {
        prevStatus.state = 'cached';
      }
    }

    // 加载目标 adapter
    const status = this.getStatus(modelId, domain)!;
    status.state = 'loaded';
    status.lastUsedAt = Date.now();
    this.active = { modelId, domain };

    // 执行 LRU 缓存淘汰
    this.enforceCachePolicy();
  }

  /**
   * 获取当前活跃的 adapter
   */
  getActiveAdapter(): { modelId: string; domain: DomainType } | null {
    return this.active ? { ...this.active } : null;
  }

  /**
   * 预加载指定模型的指定领域 adapter 到缓存
   */
  async preloadAdapter(modelId: string, domain: DomainType): Promise<void> {
    if (!this.hasAdapter(modelId, domain)) {
      throw new Error(`Adapter not found: model=${modelId}, domain=${domain}`);
    }
    const status = this.getStatus(modelId, domain)!;
    if (status.state === 'unloaded') {
      status.state = 'cached';
      status.lastUsedAt = Date.now();
      this.enforceCachePolicy();
    }
  }

  /**
   * 卸载指定 adapter 释放内存
   */
  async unloadAdapter(modelId: string, domain: DomainType): Promise<void> {
    const status = this.getStatus(modelId, domain);
    if (status) {
      status.state = 'unloaded';
      // 如果卸载的是当前活跃 adapter，清除活跃状态
      if (this.active?.modelId === modelId && this.active?.domain === domain) {
        this.active = null;
      }
    }
  }

  /**
   * 获取所有 adapter 的状态
   */
  getAdapterStatus(): AdapterStatus[] {
    const result: AdapterStatus[] = [];
    for (const statusMap of this.statuses.values()) {
      for (const status of statusMap.values()) {
        result.push({ ...status });
      }
    }
    return result;
  }

  /**
   * 获取 adapter 元信息
   */
  getAdapterInfo(modelId: string, domain: DomainType): AdapterInfo {
    const info = this.adapters.get(modelId)?.get(domain);
    if (!info) {
      throw new Error(`Adapter not found: model=${modelId}, domain=${domain}`);
    }
    return { ...info };
  }

  /**
   * 检查指定模型是否有指定领域的 adapter
   */
  hasAdapter(modelId: string, domain: DomainType): boolean {
    return this.adapters.get(modelId)?.has(domain) ?? false;
  }

  /**
   * 获取指定模型的所有可用 adapter 领域
   */
  getAvailableDomains(modelId: string): DomainType[] {
    const infoMap = this.adapters.get(modelId);
    if (!infoMap) return [];
    return [...infoMap.keys()];
  }

  /**
   * 获取缓存策略
   */
  getAdapterCachePolicy(): CachePolicy {
    return { ...this.cachePolicy };
  }

  /**
   * 更新缓存策略
   */
  updateCachePolicy(policy: CachePolicy): void {
    this.cachePolicy = { ...policy };
    this.enforceCachePolicy();
  }

  /**
   * 获取当前缓存中（loaded + cached）的 adapter 数量
   */
  getCachedCount(): number {
    let count = 0;
    for (const statusMap of this.statuses.values()) {
      for (const status of statusMap.values()) {
        if (status.state === 'loaded' || status.state === 'cached') {
          count++;
        }
      }
    }
    return count;
  }

  // ===== 私有方法 =====

  private getStatus(modelId: string, domain: DomainType): AdapterStatus | undefined {
    return this.statuses.get(modelId)?.get(domain);
  }

  /**
   * LRU 缓存淘汰：缓存数量超过上限时，淘汰 lastUsedAt 最小的 cached adapter
   */
  private enforceCachePolicy(): void {
    const max = this.cachePolicy.maxCachedAdapters;
    while (this.getCachedCount() > max) {
      let oldest: { modelId: string; domain: DomainType; lastUsedAt: number } | null = null;

      for (const [modelId, statusMap] of this.statuses) {
        for (const [domain, status] of statusMap) {
          // 不淘汰当前活跃的 adapter
          if (status.state === 'cached' || (status.state === 'loaded' && !(this.active?.modelId === modelId && this.active?.domain === domain))) {
            // 优先淘汰 cached 状态的
            if (status.state === 'cached') {
              if (!oldest || status.lastUsedAt < oldest.lastUsedAt) {
                oldest = { modelId, domain, lastUsedAt: status.lastUsedAt };
              }
            }
          }
        }
      }

      if (oldest) {
        const status = this.getStatus(oldest.modelId, oldest.domain)!;
        status.state = 'unloaded';
      } else {
        break; // 无法再淘汰
      }
    }
  }
}
