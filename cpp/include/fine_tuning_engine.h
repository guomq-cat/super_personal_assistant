#pragma once
#include "types.h"
#include <map>
#include <set>
#include <nlohmann/json.hpp>

class FineTuningEngine {
public:
    void recordInteraction(const std::string& modelId, DomainType domain, int count = 1);
    bool shouldTriggerFineTune(const std::string& modelId, DomainType domain) const;
    int getThreshold() const { return 50; }
    bool isFineTuning(const std::string& modelId, DomainType domain) const;
    nlohmann::json fineTune(const std::string& modelId, DomainType domain, int sampleCount);
    nlohmann::json getFineTuneHistory(const std::string& modelId, DomainType domain) const;
private:
    std::map<std::string, std::map<DomainType, int>> interactionCounts_;
    std::map<std::string, std::map<DomainType, nlohmann::json>> history_;
    std::set<std::string> inProgress_;
};
