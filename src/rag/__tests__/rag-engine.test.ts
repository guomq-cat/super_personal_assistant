/**
 * RAG Engine 属性测试
 * Property 29: RAG 检索与知识往返一致性
 */

import { describe, it, expect, beforeEach } from 'vitest';
import fc from 'fast-check';
import { RAGEngineImpl } from '../rag-engine.js';
import type { DomainType } from '../../types/common.js';

const arbDomain = fc.constantFrom<DomainType>(
  'time_management', 'wealth_planning', 'health_planning',
  'child_education', 'academic_tutoring', 'research_assistant', 'professional_work',
);

let engine: RAGEngineImpl;

beforeEach(() => {
  engine = new RAGEngineImpl();
});

describe('Property 29: RAG 检索与知识往返一致性', () => {
  it('ingest 后 retrieve 应包含该条目', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ minLength: 10, maxLength: 200 }),
        arbDomain,
        async (content, domain) => {
          const docId = await engine.ingest(content, {
            domain,
            category: 'test',
            userId: 'user-1',
            timestamp: Date.now(),
          });

          // 用相同内容检索
          const results = await engine.retrieve(content, {
            domain,
            minSimilarity: 0,
            topK: 10,
          });

          // 应该能找到刚插入的文档
          expect(results.length).toBeGreaterThan(0);
          expect(results.some(r => r.documentId === docId)).toBe(true);
        },
      ),
      { numRuns: 20 },
    );
  });

  it('删除后 retrieve 不应返回该条目', async () => {
    const docId = await engine.ingest('important knowledge about TypeScript', {
      domain: 'professional_work',
      category: 'tech',
      userId: 'user-1',
      timestamp: Date.now(),
    });

    await engine.deleteKnowledge(docId);
    const results = await engine.retrieve('TypeScript', { minSimilarity: 0 });
    expect(results.every(r => r.documentId !== docId)).toBe(true);
  });

  it('batchIngest 应返回正确数量的 ID', async () => {
    const items = Array.from({ length: 5 }, (_, i) => ({
      content: `Knowledge item number ${i} about various topics`,
      metadata: {
        domain: 'time_management' as DomainType,
        category: 'test',
        userId: 'user-1',
        timestamp: Date.now(),
      },
    }));

    const ids = await engine.batchIngest(items);
    expect(ids).toHaveLength(5);
    expect(new Set(ids).size).toBe(5); // 所有 ID 唯一
  });

  it('getStats 应反映当前数据库状态', async () => {
    await engine.ingest('test content', {
      domain: 'health_planning',
      category: 'test',
      userId: 'user-1',
      timestamp: Date.now(),
    });

    const stats = engine.getStats();
    expect(stats.totalDocuments).toBe(1);
    expect(stats.domainDistribution.health_planning).toBe(1);
  });
});

describe('知识库管理', () => {
  it('创建、导入、搜索、删除知识库完整流程', async () => {
    const kb = await engine.createKnowledgeBase('测试知识库', '用于测试', 'tech');
    expect(kb.id).toBeTruthy();
    expect(kb.name).toBe('测试知识库');

    const result = await engine.importDocument(kb.id, {
      name: 'test.md',
      content: 'TypeScript is a typed superset of JavaScript',
      mimeType: 'text/markdown',
    }, 'markdown');
    expect(result.success).toBe(true);
    expect(result.chunksCreated).toBeGreaterThan(0);

    const searchResults = await engine.searchKnowledge('TypeScript', kb.id);
    expect(searchResults.length).toBeGreaterThan(0);

    await engine.deleteKnowledgeBase(kb.id);
    const deleted = await engine.getKnowledgeBase(kb.id);
    expect(deleted).toBeNull();
  });

  it('exportKnowledgeBase 应导出有效内容', async () => {
    const kb = await engine.createKnowledgeBase('export-test', 'test');
    await engine.importDocument(kb.id, {
      name: 'doc.txt', content: 'Hello world', mimeType: 'text/plain',
    }, 'text');

    const jsonExport = await engine.exportKnowledgeBase(kb.id, 'json');
    expect(() => JSON.parse(jsonExport)).not.toThrow();

    const mdExport = await engine.exportKnowledgeBase(kb.id, 'markdown');
    expect(mdExport).toContain('Hello world');
  });
});
