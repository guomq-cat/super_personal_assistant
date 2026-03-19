#pragma once
#include "types.h"
#include <map>
#include <vector>
#include <string>
#include <optional>

class RAGEngine {
public:
    std::string ingest(const std::string& content, const KnowledgeMetadata& metadata);
    std::vector<RetrievalResult> retrieve(const std::string& query, int topK = 5,
        double minSimilarity = 0.7, std::optional<DomainType> domain = std::nullopt);
    int getDocumentCount() const { return (int)documents_.size(); }
private:
    struct StoredDocument {
        std::string id;
        std::string content;
        std::vector<std::string> chunks;
        std::vector<std::vector<double>> vectors;
        KnowledgeMetadata metadata;
    };
    std::map<std::string, StoredDocument> documents_;

    static std::vector<double> simpleEmbed(const std::string& text);
    static double cosineSimilarity(const std::vector<double>& a, const std::vector<double>& b);
    static double bm25Score(const std::string& query, const std::string& doc);
    static std::vector<std::string> chunkText(const std::string& text, int chunkSize = 512);
};
