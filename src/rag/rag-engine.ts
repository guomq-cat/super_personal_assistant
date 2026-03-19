/**
 * RAG 检索引擎
 * 管理本地向量数据库，将用户个人知识向量化存储
 * 支持混合检索策略（向量语义 + BM25 关键词 + CLIP 跨模态）
 */

import type { DomainType } from '../types/common.js';
import type {
  KnowledgeMetadata, KnowledgeItem, RetrievalOptions, RetrievalResult,
  VectorDBStats, KnowledgeBase, KnowledgeItemEntry, KBSearchOptions,
  KBSearchResult, KBItemFilter, KnowledgeImportResult, DocumentInput, DocumentFormat,
  CrossModalSearchOptions, CrossModalSearchResult, MultimodalImportResult,
  ImageImportMetadata, AudioImportMetadata,
} from '../types/knowledge.js';
import { v4 as uuidv4 } from 'uuid';

const DEFAULT_TOP_K = 5;
const DEFAULT_MIN_SIMILARITY = 0.7;
const CHUNK_SIZE = 512;
const CHUNK_OVERLAP = 64;

/** 内部存储的文档 */
interface StoredDocument {
  id: string;
  content: string;
  chunks: string[];
  vectors: number[][];
  metadata: KnowledgeMetadata;
}

/** 内部存储的知识库条目 */
interface StoredKBItem extends KnowledgeItemEntry {
  chunks: string[];
  vectors: number[][];
}

/**
 * 简单的文本嵌入（模拟）
 * 实际实现中使用本地嵌入模型（如 all-MiniLM-L6-v2）
 */
function simpleEmbed(text: string): number[] {
  const vec = new Array(384).fill(0);
  for (let i = 0; i < text.length && i < 384; i++) {
    vec[i] = text.charCodeAt(i) / 65536;
  }
  // 归一化
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map(v => v / norm);
}

/** 余弦相似度 */
function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB) || 1);
}

/** BM25 简单实现 */
function bm25Score(query: string, document: string, k1 = 1.5, b = 0.75): number {
  const queryTerms = query.toLowerCase().split(/\s+/);
  const docTerms = document.toLowerCase().split(/\s+/);
  const avgDl = 100; // 简化：假设平均文档长度
  const dl = docTerms.length;
  let score = 0;
  for (const term of queryTerms) {
    const tf = docTerms.filter(t => t === term).length;
    const idf = Math.log(1 + 1 / (1 + tf)); // 简化 IDF
    score += idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgDl));
  }
  return score;
}

/** RRF 重排序 */
function rrfScore(ranks: number[], k = 60): number {
  return ranks.reduce((sum, rank) => sum + 1 / (k + rank), 0);
}

/** 文本分块 */
function chunkText(text: string, chunkSize: number = CHUNK_SIZE, overlap: number = CHUNK_OVERLAP): string[] {
  const words = text.split(/\s+/);
  if (words.length <= chunkSize) return [text];
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += chunkSize - overlap) {
    chunks.push(words.slice(i, i + chunkSize).join(' '));
    if (i + chunkSize >= words.length) break;
  }
  return chunks;
}

export class RAGEngineImpl {
  private documents = new Map<string, StoredDocument>();
  private knowledgeBases = new Map<string, KnowledgeBase>();
  private kbItems = new Map<string, StoredKBItem>();

  /**
   * 将文本内容向量化并存入向量数据库
   */
  async ingest(content: string, metadata: KnowledgeMetadata): Promise<string> {
    const id = uuidv4();
    const chunks = chunkText(content);
    const vectors = chunks.map(c => simpleEmbed(c));
    this.documents.set(id, { id, content, chunks, vectors, metadata });
    return id;
  }

  /**
   * 批量导入知识
   */
  async batchIngest(items: KnowledgeItem[]): Promise<string[]> {
    const ids: string[] = [];
    for (const item of items) {
      ids.push(await this.ingest(item.content, item.metadata));
    }
    return ids;
  }

  /**
   * 根据查询检索相关知识片段
   * 混合检索：向量语义 + BM25 关键词 → RRF 重排序
   */
  async retrieve(query: string, options?: RetrievalOptions): Promise<RetrievalResult[]> {
    const topK = options?.topK ?? DEFAULT_TOP_K;
    const minSimilarity = options?.minSimilarity ?? DEFAULT_MIN_SIMILARITY;
    const useHybrid = options?.useHybridSearch ?? true;

    const queryVec = simpleEmbed(query);
    const candidates: { docId: string; content: string; vectorSim: number; bm25: number; metadata: KnowledgeMetadata }[] = [];

    for (const doc of this.documents.values()) {
      // 领域过滤
      if (options?.domain && doc.metadata.domain !== options.domain) continue;
      if (options?.knowledgeBaseId && doc.metadata.knowledgeBaseId !== options.knowledgeBaseId) continue;

      for (let i = 0; i < doc.chunks.length; i++) {
        const vectorSim = cosineSimilarity(queryVec, doc.vectors[i]);
        const bm25 = useHybrid ? bm25Score(query, doc.chunks[i]) : 0;
        candidates.push({ docId: doc.id, content: doc.chunks[i], vectorSim, bm25, metadata: doc.metadata });
      }
    }

    // RRF 重排序
    const vectorRanked = [...candidates].sort((a, b) => b.vectorSim - a.vectorSim);
    const bm25Ranked = useHybrid ? [...candidates].sort((a, b) => b.bm25 - a.bm25) : vectorRanked;

    const scored = candidates.map(c => {
      const vRank = vectorRanked.indexOf(c) + 1;
      const bRank = bm25Ranked.indexOf(c) + 1;
      const combined = rrfScore([vRank, bRank]);
      return { ...c, combined };
    });

    scored.sort((a, b) => b.combined - a.combined);

    return scored
      .filter(c => c.vectorSim >= minSimilarity)
      .slice(0, topK)
      .map(c => ({
        documentId: c.docId,
        content: c.content,
        similarity: c.vectorSim,
        metadata: c.metadata,
      }));
  }

  /**
   * 删除指定知识条目
   */
  async deleteKnowledge(documentId: string): Promise<void> {
    this.documents.delete(documentId);
  }

  /**
   * 更新已有知识条目
   */
  async updateKnowledge(documentId: string, content: string): Promise<void> {
    const doc = this.documents.get(documentId);
    if (!doc) throw new Error(`Document not found: ${documentId}`);
    const chunks = chunkText(content);
    const vectors = chunks.map(c => simpleEmbed(c));
    doc.content = content;
    doc.chunks = chunks;
    doc.vectors = vectors;
  }

  /**
   * 获取向量数据库统计信息
   */
  getStats(): VectorDBStats {
    const domainDist = {} as Record<DomainType, number>;
    for (const doc of this.documents.values()) {
      domainDist[doc.metadata.domain] = (domainDist[doc.metadata.domain] || 0) + 1;
    }
    return {
      totalDocuments: this.documents.size,
      totalSizeMB: 0,
      domainDistribution: domainDist,
      knowledgeBaseCount: this.knowledgeBases.size,
      knowledgeItemCount: this.kbItems.size,
    };
  }

  // ===== 个人知识库管理 =====

  async createKnowledgeBase(name: string, description: string, domain?: string): Promise<KnowledgeBase> {
    const kb: KnowledgeBase = {
      id: uuidv4(), name, description, domain,
      itemCount: 0, totalSizeMB: 0,
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    this.knowledgeBases.set(kb.id, kb);
    return kb;
  }

  async listKnowledgeBases(): Promise<KnowledgeBase[]> {
    return [...this.knowledgeBases.values()];
  }

  async getKnowledgeBase(kbId: string): Promise<KnowledgeBase | null> {
    return this.knowledgeBases.get(kbId) ?? null;
  }

  async deleteKnowledgeBase(kbId: string): Promise<void> {
    this.knowledgeBases.delete(kbId);
    for (const [id, item] of this.kbItems) {
      if (item.knowledgeBaseId === kbId) this.kbItems.delete(id);
    }
  }

  async importDocument(kbId: string, file: DocumentInput, format: DocumentFormat): Promise<KnowledgeImportResult> {
    const kb = this.knowledgeBases.get(kbId);
    if (!kb) throw new Error(`Knowledge base not found: ${kbId}`);

    const content = typeof file.content === 'string' ? file.content : file.content.toString('utf8');
    const chunks = chunkText(content);
    const vectors = chunks.map(c => simpleEmbed(c));
    const itemId = uuidv4();

    const item: StoredKBItem = {
      id: itemId, knowledgeBaseId: kbId, title: file.name,
      content, source: file.name, format, tags: [], chunks, vectors,
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    this.kbItems.set(itemId, item);
    kb.itemCount++;
    kb.updatedAt = Date.now();

    return { itemId, chunksCreated: chunks.length, vectorsCreated: vectors.length, success: true };
  }

  /**
   * 在知识库中搜索（混合检索）
   */
  async searchKnowledge(query: string, kbId?: string, options?: KBSearchOptions): Promise<KBSearchResult[]> {
    const topK = options?.topK ?? DEFAULT_TOP_K;
    const minScore = options?.minScore ?? 0;
    const useHybrid = options?.useHybridSearch ?? true;
    const queryVec = simpleEmbed(query);

    const candidates: { item: StoredKBItem; vectorScore: number; bm25: number }[] = [];

    for (const item of this.kbItems.values()) {
      if (kbId && item.knowledgeBaseId !== kbId) continue;
      if (options?.tags?.length && !options.tags.some(t => item.tags.includes(t))) continue;

      let bestVectorScore = 0;
      for (const vec of item.vectors) {
        const sim = cosineSimilarity(queryVec, vec);
        if (sim > bestVectorScore) bestVectorScore = sim;
      }
      const bm25 = useHybrid ? bm25Score(query, item.content) : 0;
      candidates.push({ item, vectorScore: bestVectorScore, bm25 });
    }

    // RRF 重排序
    const vectorRanked = [...candidates].sort((a, b) => b.vectorScore - a.vectorScore);
    const bm25Ranked = useHybrid ? [...candidates].sort((a, b) => b.bm25 - a.bm25) : vectorRanked;

    const scored = candidates.map(c => {
      const vRank = vectorRanked.indexOf(c) + 1;
      const bRank = bm25Ranked.indexOf(c) + 1;
      return { ...c, score: rrfScore([vRank, bRank]) };
    });

    scored.sort((a, b) => b.score - a.score);

    return scored
      .filter(c => c.score >= minScore)
      .slice(0, topK)
      .map(c => ({
        itemId: c.item.id,
        knowledgeBaseId: c.item.knowledgeBaseId,
        content: c.item.content,
        score: c.score,
        vectorScore: c.vectorScore,
        bm25Score: c.bm25,
        sourceReference: c.item.source,
        tags: c.item.tags,
      }));
  }

  async listKnowledgeItems(kbId: string, filter?: KBItemFilter): Promise<KnowledgeItemEntry[]> {
    const items: KnowledgeItemEntry[] = [];
    for (const item of this.kbItems.values()) {
      if (item.knowledgeBaseId !== kbId) continue;
      if (filter?.tags?.length && !filter.tags.some(t => item.tags.includes(t))) continue;
      if (filter?.format && item.format !== filter.format) continue;
      if (filter?.category && item.category !== filter.category) continue;
      if (filter?.createdAfter && item.createdAt < filter.createdAfter) continue;
      if (filter?.createdBefore && item.createdAt > filter.createdBefore) continue;
      items.push({
        id: item.id, knowledgeBaseId: item.knowledgeBaseId, title: item.title,
        content: item.content, source: item.source, format: item.format,
        tags: item.tags, category: item.category,
        createdAt: item.createdAt, updatedAt: item.updatedAt,
      });
    }
    return items;
  }

  async updateKnowledgeItem(itemId: string, content: string, tags?: string[]): Promise<void> {
    const item = this.kbItems.get(itemId);
    if (!item) throw new Error(`Knowledge item not found: ${itemId}`);
    item.content = content;
    item.chunks = chunkText(content);
    item.vectors = item.chunks.map(c => simpleEmbed(c));
    if (tags) item.tags = tags;
    item.updatedAt = Date.now();
  }

  async deleteKnowledgeItem(itemId: string): Promise<void> {
    const item = this.kbItems.get(itemId);
    if (item) {
      const kb = this.knowledgeBases.get(item.knowledgeBaseId);
      if (kb) { kb.itemCount--; kb.updatedAt = Date.now(); }
      this.kbItems.delete(itemId);
    }
  }

  async tagKnowledgeItem(itemId: string, tags: string[]): Promise<void> {
    const item = this.kbItems.get(itemId);
    if (!item) throw new Error(`Knowledge item not found: ${itemId}`);
    item.tags = tags;
    item.updatedAt = Date.now();
  }

  async exportKnowledgeBase(kbId: string, format: 'json' | 'markdown'): Promise<string> {
    const kb = this.knowledgeBases.get(kbId);
    if (!kb) throw new Error(`Knowledge base not found: ${kbId}`);
    const items = await this.listKnowledgeItems(kbId);
    if (format === 'json') return JSON.stringify({ knowledgeBase: kb, items }, null, 2);
    return items.map(i => `# ${i.title}\n\n${i.content}\n`).join('\n---\n\n');
  }

  // ===== 跨模态检索 =====

  /** CLIP 向量存储: itemId → Float32Array */
  private clipVectors = new Map<string, Float32Array>();
  /** 多模态条目的模态类型 */
  private itemModalities = new Map<string, 'text' | 'image' | 'audio'>();

  /**
   * 跨模态检索：支持文搜图、图搜文、图搜图
   */
  async crossModalSearch(query: string | Float32Array, options?: CrossModalSearchOptions): Promise<CrossModalSearchResult[]> {
    const topK = options?.topK ?? 5;
    const minScore = options?.minScore ?? 0;

    // 如果 query 是字符串，生成简单向量模拟 CLIP 文本编码
    let queryVec: Float32Array;
    if (typeof query === 'string') {
      queryVec = this.textToClipVector(query);
    } else {
      queryVec = query;
    }

    const results: CrossModalSearchResult[] = [];

    for (const [itemId, clipVec] of this.clipVectors) {
      const item = this.kbItems.get(itemId);
      if (!item) continue;
      if (options?.kbId && item.knowledgeBaseId !== options.kbId) continue;

      const modality = this.itemModalities.get(itemId) ?? 'text';
      if (options?.targetModality && options.targetModality !== 'all' && modality !== options.targetModality) continue;

      const clipScore = this.clipCosineSimilarity(queryVec, clipVec);
      if (clipScore >= minScore) {
        results.push({
          itemId, knowledgeBaseId: item.knowledgeBaseId,
          modality, content: item.content,
          clipScore, sourceReference: item.source, tags: item.tags,
        });
      }
    }

    results.sort((a, b) => b.clipScore - a.clipScore);
    return results.slice(0, topK);
  }

  /**
   * 导入图片到知识库
   */
  async importImage(kbId: string, imageData: Buffer, metadata?: ImageImportMetadata): Promise<MultimodalImportResult> {
    const kb = this.knowledgeBases.get(kbId);
    if (!kb) throw new Error(`Knowledge base not found: ${kbId}`);

    const itemId = uuidv4();
    const description = metadata?.description ?? `图片 (${imageData.length} bytes)`;
    const tags = metadata?.tags ?? ['image'];

    // 文本向量化（基于描述）
    const chunks = chunkText(description);
    const vectors = chunks.map(c => simpleEmbed(c));

    const item: StoredKBItem = {
      id: itemId, knowledgeBaseId: kbId, title: `image-${itemId.slice(0, 8)}`,
      content: description, source: 'image-import', format: 'image',
      tags, chunks, vectors, category: metadata?.category,
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    this.kbItems.set(itemId, item);

    // CLIP 向量
    const clipVec = this.imageToClipVector(imageData);
    this.clipVectors.set(itemId, clipVec);
    this.itemModalities.set(itemId, 'image');

    kb.itemCount++;
    kb.updatedAt = Date.now();

    return {
      itemId, modality: 'image', generatedDescription: description,
      generatedTags: tags, clipVectorCreated: true,
      textVectorsCreated: vectors.length, success: true,
    };
  }

  /**
   * 导入音频到知识库
   */
  async importAudio(kbId: string, audioData: Buffer, metadata?: AudioImportMetadata): Promise<MultimodalImportResult> {
    const kb = this.knowledgeBases.get(kbId);
    if (!kb) throw new Error(`Knowledge base not found: ${kbId}`);

    const itemId = uuidv4();
    const transcription = `音频转录内容 (${metadata?.language ?? 'zh'})`;
    const tags = metadata?.tags ?? ['audio'];

    const chunks = chunkText(transcription);
    const vectors = chunks.map(c => simpleEmbed(c));

    const item: StoredKBItem = {
      id: itemId, knowledgeBaseId: kbId, title: `audio-${itemId.slice(0, 8)}`,
      content: transcription, source: 'audio-import', format: 'audio',
      tags, chunks, vectors, category: metadata?.category,
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    this.kbItems.set(itemId, item);
    this.itemModalities.set(itemId, 'audio');

    kb.itemCount++;
    kb.updatedAt = Date.now();

    return {
      itemId, modality: 'audio', transcription,
      generatedTags: tags, clipVectorCreated: false,
      textVectorsCreated: vectors.length, success: true,
    };
  }

  /**
   * 注册外部 CLIP 向量（由 CLIPEmbedder 生成）
   */
  registerClipVector(itemId: string, vector: Float32Array): void {
    this.clipVectors.set(itemId, vector);
  }

  // ===== 私有辅助方法 =====

  private textToClipVector(text: string): Float32Array {
    const vec = new Float32Array(512);
    const buf = Buffer.from(text, 'utf-8');
    for (let i = 0; i < 512; i++) {
      vec[i] = (buf[i % buf.length] / 255.0) * 2 - 1;
      vec[i] += Math.sin(i * 0.1 + buf[i % buf.length]) * 0.1;
    }
    let norm = 0;
    for (let i = 0; i < 512; i++) norm += vec[i] * vec[i];
    norm = Math.sqrt(norm);
    if (norm > 0) for (let i = 0; i < 512; i++) vec[i] /= norm;
    return vec;
  }

  private imageToClipVector(data: Buffer): Float32Array {
    const vec = new Float32Array(512);
    for (let i = 0; i < 512; i++) {
      vec[i] = (data[i % data.length] / 255.0) * 2 - 1;
      vec[i] += Math.sin(i * 0.1 + data[i % data.length]) * 0.1;
    }
    let norm = 0;
    for (let i = 0; i < 512; i++) norm += vec[i] * vec[i];
    norm = Math.sqrt(norm);
    if (norm > 0) for (let i = 0; i < 512; i++) vec[i] /= norm;
    return vec;
  }

  private clipCosineSimilarity(a: Float32Array, b: Float32Array): number {
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    return dot / (Math.sqrt(normA) * Math.sqrt(normB) || 1);
  }
}
