/**
 * 论文搜索模块 — 仿 ScienceClaw 科研能力
 * 集成 Semantic Scholar / arXiv / CrossRef 公开 API
 */

export interface Paper {
  id: string;
  title: string;
  authors: string[];
  abstract: string;
  year: number;
  venue?: string;
  citationCount?: number;
  url?: string;
  doi?: string;
  source: 'arxiv' | 'semantic_scholar' | 'crossref';
}

export interface SearchOptions {
  limit?: number;
  yearFrom?: number;
  yearTo?: number;
  fields?: string[]; // e.g. ['cs.AI', 'q-bio']
}

// ===== arXiv API =====
export async function searchArxiv(query: string, opts: SearchOptions = {}): Promise<Paper[]> {
  const limit = opts.limit ?? 10;
  const params = new URLSearchParams({
    search_query: `all:${query}`,
    start: '0',
    max_results: String(limit),
    sortBy: 'relevance',
    sortOrder: 'descending',
  });
  const url = `https://export.arxiv.org/api/query?${params}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`arXiv API error: ${res.status}`);
  const xml = await res.text();
  return parseArxivXml(xml);
}

function parseArxivXml(xml: string): Paper[] {
  const papers: Paper[] = [];
  const entries = xml.match(/<entry>([\s\S]*?)<\/entry>/g) ?? [];
  for (const entry of entries) {
    const id = (entry.match(/<id>(.*?)<\/id>/) ?? [])[1]?.trim() ?? '';
    const title = (entry.match(/<title>([\s\S]*?)<\/title>/) ?? [])[1]?.replace(/\s+/g, ' ').trim() ?? '';
    const abstract = (entry.match(/<summary>([\s\S]*?)<\/summary>/) ?? [])[1]?.replace(/\s+/g, ' ').trim() ?? '';
    const published = (entry.match(/<published>(.*?)<\/published>/) ?? [])[1] ?? '';
    const year = published ? new Date(published).getFullYear() : 0;
    const authorMatches = [...entry.matchAll(/<name>(.*?)<\/name>/g)];
    const authors = authorMatches.map(m => m[1].trim());
    const arxivId = id.replace('http://arxiv.org/abs/', '');
    papers.push({
      id: arxivId, title, authors, abstract, year,
      url: `https://arxiv.org/abs/${arxivId}`,
      source: 'arxiv',
    });
  }
  return papers;
}

// ===== Semantic Scholar API =====
export async function searchSemanticScholar(query: string, opts: SearchOptions = {}): Promise<Paper[]> {
  const limit = opts.limit ?? 10;
  const params = new URLSearchParams({
    query,
    limit: String(limit),
    fields: 'title,authors,abstract,year,venue,citationCount,externalIds,url',
  });
  const url = `https://api.semanticscholar.org/graph/v1/paper/search?${params}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'SuperPersonalAI/1.0' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Semantic Scholar API error: ${res.status}`);
  const data = await res.json();
  return (data.data ?? []).map((p: any): Paper => ({
    id: p.paperId ?? '',
    title: p.title ?? '',
    authors: (p.authors ?? []).map((a: any) => a.name),
    abstract: p.abstract ?? '',
    year: p.year ?? 0,
    venue: p.venue,
    citationCount: p.citationCount,
    url: p.url ?? `https://www.semanticscholar.org/paper/${p.paperId}`,
    doi: p.externalIds?.DOI,
    source: 'semantic_scholar',
  }));
}

// ===== 引用分析 =====
export async function getPaperCitations(paperId: string, limit = 20): Promise<Paper[]> {
  const url = `https://api.semanticscholar.org/graph/v1/paper/${paperId}/citations?fields=title,authors,year,citationCount&limit=${limit}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Citations API error: ${res.status}`);
  const data = await res.json();
  return (data.data ?? []).map((c: any): Paper => ({
    id: c.citingPaper?.paperId ?? '',
    title: c.citingPaper?.title ?? '',
    authors: (c.citingPaper?.authors ?? []).map((a: any) => a.name),
    abstract: '',
    year: c.citingPaper?.year ?? 0,
    citationCount: c.citingPaper?.citationCount,
    source: 'semantic_scholar',
  }));
}

export async function getPaperReferences(paperId: string, limit = 20): Promise<Paper[]> {
  const url = `https://api.semanticscholar.org/graph/v1/paper/${paperId}/references?fields=title,authors,year,citationCount&limit=${limit}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`References API error: ${res.status}`);
  const data = await res.json();
  return (data.data ?? []).map((r: any): Paper => ({
    id: r.citedPaper?.paperId ?? '',
    title: r.citedPaper?.title ?? '',
    authors: (r.citedPaper?.authors ?? []).map((a: any) => a.name),
    abstract: '',
    year: r.citedPaper?.year ?? 0,
    citationCount: r.citedPaper?.citationCount,
    source: 'semantic_scholar',
  }));
}

// ===== 跨领域关联分析（仿 ScienceClaw）=====
export interface ResearchInsight {
  topic: string;
  relatedTopics: string[];
  keyPapers: Paper[];
  trendSummary: string;
}

export async function analyzeResearchTrends(papers: Paper[]): Promise<ResearchInsight[]> {
  // 从论文标题/摘要中提取关键词，分析趋势
  const wordFreq = new Map<string, number>();
  for (const p of papers) {
    const words = (p.title + ' ' + p.abstract)
      .toLowerCase()
      .replace(/[^a-z\s]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length > 4);
    for (const w of words) wordFreq.set(w, (wordFreq.get(w) ?? 0) + 1);
  }
  const topWords = [...wordFreq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([w]) => w);

  const recentPapers = papers.filter(p => p.year >= new Date().getFullYear() - 2)
    .sort((a, b) => (b.citationCount ?? 0) - (a.citationCount ?? 0))
    .slice(0, 5);

  return [{
    topic: topWords[0] ?? 'research',
    relatedTopics: topWords.slice(1, 5),
    keyPapers: recentPapers,
    trendSummary: `近期高频关键词：${topWords.slice(0, 5).join('、')}。共分析 ${papers.length} 篇论文，其中 ${recentPapers.length} 篇为近两年高引用论文。`,
  }];
}
