/**
 * 资源管理与数据存储类型定义
 */

import type { DomainType } from './common.js';

// ===== 资源管理 =====

export interface ResourceUsage {
  gpuMemoryTotalMB: number;
  gpuMemoryUsedMB: number;
  cpuMemoryTotalMB: number;
  cpuMemoryUsedMB: number;
  gpuUtilizationPercent: number;
  activeAdapterCount: number;
}

export interface DegradationResult {
  action: 'reduce_quantization' | 'disable_speculative' | 'reduce_model_size' | 'none';
  previousConfig: string;
  newConfig: string;
  freedMemoryMB: number;
}

export interface CachePolicy {
  maxCachedAdapters: number;
  evictionStrategy: 'lru';
  preloadDomains: DomainType[];
}

// ===== 数据存储 =====

export interface BackupInfo {
  id: string;
  timestamp: number;
  sizeMB: number;
  itemCount: number;
}

export interface SecurityEvent {
  type: 'unauthorized_access' | 'data_corruption' | 'backup_created' | 'data_deleted';
  timestamp: number;
  details: string;
}
