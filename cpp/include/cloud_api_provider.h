#pragma once
#include <string>
#include <map>
#include <nlohmann/json.hpp>

struct CostSummary {
    double totalCostUSD = 0;
    double dailyCostUSD = 0;
    double monthlyCostUSD = 0;
    int callCount = 0;
};

class CloudAPIProvider {
public:
    bool isHybridModeEnabled() const { return hybridMode_; }
    void setHybridMode(bool e) { hybridMode_ = e; }
    bool isOnline() const { return online_; }
    void setOnline(bool o) { online_ = o; }
    CostSummary getCostSummary() const { return summary_; }
private:
    bool hybridMode_ = false;
    bool online_ = true;
    CostSummary summary_;
};
