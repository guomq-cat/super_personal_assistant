#include "rag_engine.h"
#include "uuid.h"
#include <algorithm>
#include <cmath>
#include <sstream>

std::vector<std::string> RAGEngine::chunkText(const std::string& text, int chunkSize) {
    std::vector<std::string> words;
    std::istringstream iss(text);
    std::string w;
    while (iss >> w) words.push_back(w);
    if ((int)words.size() <= chunkSize) return {text};
    std::vector<std::string> chunks;
    int overlap = 64;
    for (int i = 0; i < (int)words.size(); i += chunkSize - overlap) {
        std::string chunk;
        for (int j = i; j < std::min(i + chunkSize, (int)words.size()); j++) {
            if (!chunk.empty()) chunk += " ";
            chunk += words[j];
        }
        chunks.push_back(chunk);
        if (i + chunkSize >= (int)words.size()) break;
    }
    return chunks;
}

std::vector<double> RAGEngine::simpleEmbed(const std::string& text) {
    std::vector<double> vec(384, 0.0);
    for (size_t i = 0; i < text.size() && i < 384; i++) {
        vec[i] = (double)(unsigned char)text[i] / 65536.0;
    }
    double norm = 0;
    for (auto v : vec) norm += v * v;
    norm = std::sqrt(norm);
    if (norm > 0) for (auto& v : vec) v /= norm;
    return vec;
}

double RAGEngine::cosineSimilarity(const std::vector<double>& a, const std::vector<double>& b) {
    double dot = 0, na = 0, nb = 0;
    for (size_t i = 0; i < a.size(); i++) {
        dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i];
    }
    double denom = std::sqrt(na) * std::sqrt(nb);
    return denom > 0 ? dot / denom : 0;
}

double RAGEngine::bm25Score(const std::string& query, const std::string& doc) {
    // Simplified BM25
    std::vector<std::string> qterms, dterms;
    std::istringstream q(query), d(doc);
    std::string w;
    while (q >> w) qterms.push_back(w);
    while (d >> w) dterms.push_back(w);
    double score = 0, k1 = 1.5, b = 0.75, avgDl = 100;
    int dl = (int)dterms.size();
    for (auto& qt : qterms) {
        int tf = 0;
        for (auto& dt : dterms) if (dt == qt) tf++;
        double idf = std::log(1.0 + 1.0 / (1.0 + tf));
        score += idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * dl / avgDl));
    }
    return score;
}

std::string RAGEngine::ingest(const std::string& content, const KnowledgeMetadata& metadata) {
    std::string id = generate_uuid();
    StoredDocument doc;
    doc.id = id; doc.content = content; doc.metadata = metadata;
    doc.chunks = chunkText(content);
    for (auto& c : doc.chunks) doc.vectors.push_back(simpleEmbed(c));
    documents_[id] = std::move(doc);
    return id;
}

std::vector<RetrievalResult> RAGEngine::retrieve(const std::string& query, int topK,
    double minSimilarity, std::optional<DomainType> domain) {
    auto queryVec = simpleEmbed(query);
    struct Candidate { std::string docId; std::string content; double vecSim; double bm25; KnowledgeMetadata meta; };
    std::vector<Candidate> candidates;

    for (auto& [_, doc] : documents_) {
        if (domain && doc.metadata.domain != *domain) continue;
        for (size_t i = 0; i < doc.chunks.size(); i++) {
            double vs = cosineSimilarity(queryVec, doc.vectors[i]);
            double bs = bm25Score(query, doc.chunks[i]);
            candidates.push_back({doc.id, doc.chunks[i], vs, bs, doc.metadata});
        }
    }

    // RRF reranking
    auto vecRanked = candidates;
    std::sort(vecRanked.begin(), vecRanked.end(), [](auto& a, auto& b) { return a.vecSim > b.vecSim; });
    auto bm25Ranked = candidates;
    std::sort(bm25Ranked.begin(), bm25Ranked.end(), [](auto& a, auto& b) { return a.bm25 > b.bm25; });

    struct Scored { Candidate c; double score; };
    std::vector<Scored> scored;
    for (size_t i = 0; i < candidates.size(); i++) {
        int vRank = 1, bRank = 1;
        for (size_t j = 0; j < vecRanked.size(); j++)
            if (vecRanked[j].docId == candidates[i].docId && vecRanked[j].content == candidates[i].content) { vRank = (int)j + 1; break; }
        for (size_t j = 0; j < bm25Ranked.size(); j++)
            if (bm25Ranked[j].docId == candidates[i].docId && bm25Ranked[j].content == candidates[i].content) { bRank = (int)j + 1; break; }
        double rrf = 1.0 / (60 + vRank) + 1.0 / (60 + bRank);
        scored.push_back({candidates[i], rrf});
    }
    std::sort(scored.begin(), scored.end(), [](auto& a, auto& b) { return a.score > b.score; });

    std::vector<RetrievalResult> results;
    for (auto& s : scored) {
        if (s.c.vecSim < minSimilarity) continue;
        results.push_back({s.c.docId, s.c.content, s.c.vecSim, s.c.meta});
        if ((int)results.size() >= topK) break;
    }
    return results;
}

// ── Knowledge Base Management ─────────────────────────────────────────

nlohmann::json RAGEngine::createKnowledgeBase(const std::string& name, const std::string& desc, const std::string& domain) {
    KnowledgeBase kb;
    kb.id = generate_uuid();
    kb.name = name;
    kb.description = desc;
    kb.domain = domain;
    kb.createdAt = now_ms();
    kb.itemCount = 0;
    knowledgeBases_[kb.id] = kb;
    return nlohmann::json{{"id", kb.id}, {"name", kb.name}, {"description", kb.description},
                          {"domain", kb.domain}, {"createdAt", kb.createdAt}, {"itemCount", 0}};
}

nlohmann::json RAGEngine::listKnowledgeBases() const {
    nlohmann::json arr = nlohmann::json::array();
    for (auto& [id, kb] : knowledgeBases_) {
        int count = 0;
        for (auto& [_, doc] : documents_) if (doc.kbId == id) count++;
        arr.push_back({{"id", kb.id}, {"name", kb.name}, {"description", kb.description},
                       {"domain", kb.domain}, {"createdAt", kb.createdAt}, {"itemCount", count}});
    }
    return arr;
}

nlohmann::json RAGEngine::getKnowledgeBase(const std::string& id) const {
    auto it = knowledgeBases_.find(id);
    if (it == knowledgeBases_.end()) return nlohmann::json(nullptr);
    auto& kb = it->second;
    int count = 0;
    for (auto& [_, doc] : documents_) if (doc.kbId == id) count++;
    return nlohmann::json{{"id", kb.id}, {"name", kb.name}, {"description", kb.description},
                          {"domain", kb.domain}, {"createdAt", kb.createdAt}, {"itemCount", count}};
}

void RAGEngine::deleteKnowledgeBase(const std::string& id) {
    knowledgeBases_.erase(id);
    for (auto it = documents_.begin(); it != documents_.end(); ) {
        if (it->second.kbId == id) it = documents_.erase(it);
        else ++it;
    }
}

nlohmann::json RAGEngine::listKnowledgeItems(const std::string& kbId) const {
    nlohmann::json arr = nlohmann::json::array();
    for (auto& [id, doc] : documents_) {
        if (doc.kbId == kbId || kbId.empty()) {
            arr.push_back({{"id", id}, {"content", doc.content.substr(0, 200)},
                           {"kbId", doc.kbId}, {"timestamp", doc.metadata.timestamp}});
        }
    }
    return arr;
}

void RAGEngine::deleteKnowledgeItem(const std::string& itemId) {
    documents_.erase(itemId);
}

std::string RAGEngine::exportKnowledgeBase(const std::string& kbId, const std::string& format) const {
    nlohmann::json items = nlohmann::json::array();
    for (auto& [id, doc] : documents_) {
        if (doc.kbId == kbId || kbId.empty()) {
            items.push_back({{"id", id}, {"content", doc.content}});
        }
    }
    if (format == "markdown") {
        std::string md = "# 知识库导出\n\n";
        for (auto& item : items) {
            md += "## " + item["id"].get<std::string>() + "\n\n";
            md += item["content"].get<std::string>() + "\n\n---\n\n";
        }
        return md;
    }
    return items.dump(2);
}

nlohmann::json RAGEngine::getStats() const {
    return nlohmann::json{
        {"totalDocuments", (int)documents_.size()},
        {"totalKnowledgeBases", (int)knowledgeBases_.size()}
    };
}
