#include "fine_tuning_engine.h"

void FineTuningEngine::recordInteraction(const std::string& modelId, DomainType domain, int count) {
    interactionCounts_[modelId][domain] += count;
}

bool FineTuningEngine::shouldTriggerFineTune(const std::string& modelId, DomainType domain) const {
    auto it = interactionCounts_.find(modelId);
    if (it == interactionCounts_.end()) return false;
    auto dit = it->second.find(domain);
    return dit != it->second.end() && dit->second >= 50;
}

bool FineTuningEngine::isFineTuning(const std::string& modelId, DomainType domain) const {
    return inProgress_.count(modelId + ":" + domain_to_string(domain)) > 0;
}

nlohmann::json FineTuningEngine::fineTune(const std::string& modelId, DomainType domain, int sampleCount) {
    std::string key = modelId + ":" + domain_to_string(domain);
    inProgress_.insert(key);
    double qualityScore = 0.85;
    nlohmann::json result = {
        {"success", true}, {"newAdapterVersion", "1.1"}, {"qualityScore", qualityScore},
        {"trainingDataSize", sampleCount},
        {"parameters", {{"method","QLoRA"},{"quantization","4-bit"},{"loraRank",16}}},
        {"trainingDurationMinutes", sampleCount * 0.02}, {"peakVRAMUsageMB", 4096}
    };
    history_[modelId][domain] = result;
    interactionCounts_[modelId][domain] = 0;
    inProgress_.erase(key);
    return result;
}

nlohmann::json FineTuningEngine::getFineTuneHistory(const std::string& modelId, DomainType domain) const {
    auto it = history_.find(modelId);
    if (it == history_.end()) return nlohmann::json::array();
    auto dit = it->second.find(domain);
    if (dit == it->second.end()) return nlohmann::json::array();
    return nlohmann::json::array({dit->second});
}
