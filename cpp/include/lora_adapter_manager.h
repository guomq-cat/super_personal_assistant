#pragma once
#include "types.h"
#include <map>
#include <string>
#include <optional>

class LoraAdapterManager {
public:
    void registerModelAdapters(const std::string& modelId, const std::vector<AdapterInfo>& adapters);
    void switchAdapter(const std::string& modelId, DomainType domain);
    bool hasAdapter(const std::string& modelId, DomainType domain) const;
    struct ActiveAdapter { std::string modelId; DomainType domain; };
    std::optional<ActiveAdapter> getActiveAdapter() const;
private:
    // modelId -> domain -> AdapterInfo
    std::map<std::string, std::map<DomainType, AdapterInfo>> adapters_;
    std::map<std::string, std::map<DomainType, AdapterStatus>> statuses_;
    std::optional<ActiveAdapter> active_;
    int maxCached_ = 3;
    void enforceCachePolicy();
    int getCachedCount() const;
};
