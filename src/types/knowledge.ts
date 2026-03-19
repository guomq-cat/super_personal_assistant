/**
 * 知识库与 RAG 检索相关类型定义
 */

import type { DomainType } from './common.js';

// ===== 知识库 =====

export interface KnowledgeBase {
  id: string;
  name: string;
  description: string;
  domain?: string;
  itemCount: number;
  totalSizeMB: number;
  createdAt: number;
  updatedAt: number;
}

export type DocumentFormat = 'text' | 'pdf' | 'markdown' | 'html' | 'image' | 'audio';

export interface KnowledgeItemEntry {
  id: string;
  knowledgeBaseId: string;
  title: string;
  content: string;
  source: string;
  format: DocumentFormat;
  tags: string[];
  category?: string;
  createdAt: number;
  updatedAt: number;
}

export interface DocumentInput {
  name: string;
  content: Buffer | string;
  mimeType: string;
}

export interface ImageImportMetadata {
  tags?: string[];
  description?: string;
  category?: string;
}

export interface AudioImportMetadata {
  tags?: string[];
  language?: string;
  category?: string;
}

export interface KnowledgeImportResult {
  itemId: string;
  chunksCreated: number;
  vectorsCreated: number;
  success: boolean;
  error?: string;
}

export interface MultimodalImportResult {
  itemId: string;
  modality: 'image' | 'audio';
  generatedDescription?: string;
  generatedTags?: string[];
  transcription?: string;
  clipVectorCreated: boolean;
  textVectorsCreated: number;
  success: boolean;
  error?: string;
}

// ===== 检索 =====

export interface KnowledgeMetadata {
  domain: DomainType;
  category: string;
  userId: string;
  timestamp: number;
  knowledgeBaseId?: string;
}

export interface KnowledgeItem {
  content: string;
  metadata: KnowledgeMetadata;
}

export interface RetrievalOptions {
  domain?: DomainType;
  knowledgeBaseId?: string;
  topK?: number;
  minSimilarity?: number;
  useHybridSearch?: boolean;
}

export interface RetrievalResult {
  documentId: string;
  content: string;
  similarity: number;
  metadata: KnowledgeMetadata;
  sourceReference?: string;
}

export interface VectorDBStats {
  totalDocuments: number;
  totalSizeMB: number;
  domainDistribution: Record<DomainType, number>;
  knowledgeBaseCount: number;
  knowledgeItemCount: number;
}

export interface KBSearchOptions {
  topK?: number;
  minScore?: number;
  tags?: string[];
  useHybridSearch?: boolean;
}

export interface KBSearchResult {
  itemId: string;
  knowledgeBaseId: string;
  content: string;
  score: number;
  vectorScore: number;
  bm25Score: number;
  sourceReference: string;
  tags: string[];
}

export interface CrossModalSearchOptions {
  kbId?: string;
  topK?: number;
  minScore?: number;
  targetModality?: 'text' | 'image' | 'all';
}

export interface CrossModalSearchResult {
  itemId: string;
  knowledgeBaseId: string;
  modality: 'text' | 'image' | 'audio';
  content: string;
  thumbnailData?: Buffer;
  clipScore: number;
  sourceReference: string;
  tags: string[];
}

export interface KBItemFilter {
  tags?: string[];
  category?: string;
  format?: DocumentFormat;
  createdAfter?: number;
  createdBefore?: number;
}
