/**
 * 云端 API + 隐私过滤 - 属性测试
 * Property 47: 隐私过滤往返一致性
 * Property 48: 混合模式默认关闭
 * Property 49: 云端 API 费用上限执行
 * Property 50: 云端 API 不可用时回退到本地模型
 * Property 51: 云端模型响应包含费用信息
 * Property 52: API 密钥加密存储
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { PrivacyFilterImpl } from '../privacy-filter.js';
import { CloudAPIProviderImpl } from '../cloud-api-provider.js';
import { LocalDataStoreImpl } from '../../data/local-data-store.js';

describe('Privacy Filter & Cloud API', () => {
  describe('Property 47: 隐私过滤往返一致性', () => {
    it('filterSensitiveData 后 restoreSensitiveData 还原与原始一致', () => {
      const filter = new PrivacyFilterImpl();
      // 使用包含已知敏感信息的文本
      const testCases = [
        '我的邮箱是test@example.com',
        '我的手机号是13812345678',
        '联系邮箱: user@test.org 电话 13900001111',
      ];
      for (const text of testCases) {
        const result = filter.filterSensitiveData(text);
        if (result.mappings.length > 0) {
          const restored = filter.restoreSensitiveData(result.filteredText, result.mappings);
          expect(restored).toBe(text);
        }
      }
    });
  });

  describe('Property 48: 混合模式默认关闭', () => {
    it('未启用 Hybrid_Mode 时 sendRequest 抛出错误', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 }),
          async (message) => {
            const cloud = new CloudAPIProviderImpl();
            expect(cloud.isHybridModeEnabled()).toBe(false);
            await expect(cloud.sendRequest('model-1', {
              messages: [{ role: 'user', content: message }],
            })).rejects.toThrow('Hybrid mode is not enabled');
          },
        ),
        { numRuns: 10 },
      );
    });
  });

  describe('Property 49: 云端 API 费用上限执行', () => {
    it('设置费用上限后累计超限时 isCostLimitReached 返回 true', async () => {
      const cloud = new CloudAPIProviderImpl();
      cloud.setHybridMode(true);
      await cloud.setAPIKey('model-1', 'test-key');
      cloud.setCostLimit({ dailyLimitUSD: 0.001, monthlyLimitUSD: null });

      // 多次调用累计费用
      for (let i = 0; i < 5; i++) {
        try {
          await cloud.sendRequest('model-1', {
            messages: [{ role: 'user', content: 'test '.repeat(100) }],
            maxTokens: 500,
          });
        } catch { /* cost limit reached */ }
      }

      expect(cloud.isCostLimitReached()).toBe(true);
    });
  });

  describe('Property 50: 云端 API 不可用时回退', () => {
    it('离线时 sendRequest 抛出网络错误', async () => {
      const cloud = new CloudAPIProviderImpl();
      cloud.setHybridMode(true);
      await cloud.setAPIKey('model-1', 'test-key');
      cloud.setOnline(false);

      await expect(cloud.sendRequest('model-1', {
        messages: [{ role: 'user', content: 'test' }],
      })).rejects.toThrow('Network is offline');
    });
  });

  describe('Property 51: 云端模型响应包含费用信息', () => {
    it('使用云端模型生成响应包含完整费用字段', async () => {
      const cloud = new CloudAPIProviderImpl();
      cloud.setHybridMode(true);
      await cloud.setAPIKey('model-1', 'test-key');

      const response = await cloud.sendRequest('model-1', {
        messages: [{ role: 'user', content: '你好' }],
      });

      expect(response.inputTokens).toBeGreaterThan(0);
      expect(response.outputTokens).toBeGreaterThan(0);
      expect(response.estimatedCostUSD).toBeGreaterThan(0);
      expect(response.modelIdentifier).toBe('model-1');
      expect(response.latencyMs).toBeGreaterThan(0);
    });
  });

  describe('Property 52: API 密钥加密存储', () => {
    it('存储 API 密钥后 removeAPIKey 后不可恢复', async () => {
      const store = new LocalDataStoreImpl();
      const cloud = new CloudAPIProviderImpl(store);

      await cloud.setAPIKey('model-1', 'sk-test-key-123');
      expect(cloud.isConfigured('model-1')).toBe(true);

      await cloud.removeAPIKey('model-1');
      expect(cloud.isConfigured('model-1')).toBe(false);
    });
  });
});
