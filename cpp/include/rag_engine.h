#pragma once
#include "types.h"
#include <map>
#include <vector>
#include <string>
#include <optional>
#include <nlohmann/json.hpp>

struct KnowledgeBase {
    std::string id;
    std::string name;
    std::string description;
    std::string domain;
    int64_t createdAt = 0;
    int itemCount = 0;
};

class RAGEngine {
public:
    std::string ingest(const std::string& content, const KnowledgeMetadata& metadata);
    std::vector<RetrievalResult> retrieve(const std::string& query, int topK = 5,
        double minSimilarity = 0.7, std::optional<DomainType> domain = std::nullopt);
    int getDocumentCount() const { return (int)documents_.size(); }

    // Knowledge base management
    nlohmann::json createKnowledgeBase(const std::string& name, const std::string& desc, const std::string& domain);
    nlohmann::json listKnowledgeBases() const;
    nlohmann::json getKnowledgeBase(const std::string& id) const;
    void deleteKnowledgeBase(const std::string& id);
    nlohmann::json listKnowledgeItems(const std::string& kbId) const;
    void deleteKnowledgeItem(const std::string& itemId);
    std::string exportKnowledgeBase(const std::string& kbId, const std::string& format) const;
    nlohmann::json getStats() const;

private:
    struct StoredDocument {
        std::string id;
        std::string content;
        std::string kbId;
        std::vector<std::string> chunks;
        std::vector<std::vector<double>> vectors;
        KnowledgeMetadata metadata;
    };
    std::map<std::string, StoredDocument> documents_;
    std::map<std::string, KnowledgeBase> knowledgeBases_;

    static std::vector<double> simpleEmbed(const std::string& text);
    static double cosineSimilarity(const std::vector<double>& a, const std::vector<double>& b);
    static double bm25Score(const std::string& query, const std::string& doc);
    static std::vector<std::string> chunkText(const std::string& text, int chunkSize = 512);
};
