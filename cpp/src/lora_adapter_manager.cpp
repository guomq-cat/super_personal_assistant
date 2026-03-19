#include "lora_adapter_manager.h"

void LoraAdapterManager::registerModelAdapters(const std::string& modelId, const std::vector<AdapterInfo>& adapters) {
    for (auto& a : adapters) {
        adapters_[modelId][a.domain] = a;
        AdapterStatus s;
        s.modelId = modelId; s.domain = a.domain; s.state = "unloaded";
        s.memorySizeMB = a.sizeMB;
        statuses_[modelId][a.domain] = s;
    }
}

void LoraAdapterManager::switchAdapter(const std::string& modelId, DomainType domain) {
    if (!hasAdapter(modelId, domain)) return;
    if (active_ && (active_->modelId != modelId || active_->domain != domain)) {
        auto& prev = statuses_[active_->modelId][active_->domain];
        prev.state = "cached";
    }
    auto& s = statuses_[modelId][domain];
    s.state = "loaded";
    s.lastUsedAt = now_ms();
    active_ = ActiveAdapter{modelId, domain};
    enforceCachePolicy();
}

bool LoraAdapterManager::hasAdapter(const std::string& modelId, DomainType domain) const {
    auto it = adapters_.find(modelId);
    if (it == adapters_.end()) return false;
    return it->second.count(domain) > 0;
}

std::optional<LoraAdapterManager::ActiveAdapter> LoraAdapterManager::getActiveAdapter() const {
    return active_;
}

int LoraAdapterManager::getCachedCount() const {
    int count = 0;
    for (auto& [_, dm] : statuses_)
        for (auto& [__, s] : dm)
            if (s.state == "loaded" || s.state == "cached") count++;
    return count;
}

void LoraAdapterManager::enforceCachePolicy() {
    while (getCachedCount() > maxCached_) {
        std::string oldestModel;
        DomainType oldestDomain = DomainType::professional_work;
        int64_t oldestTime = INT64_MAX;
        bool found = false;
        for (auto& [mid, dm] : statuses_) {
            for (auto& [d, s] : dm) {
                if (s.state == "cached" && s.lastUsedAt < oldestTime) {
                    oldestModel = mid; oldestDomain = d;
                    oldestTime = s.lastUsedAt; found = true;
                }
            }
        }
        if (!found) break;
        statuses_[oldestModel][oldestDomain].state = "unloaded";
    }
}
