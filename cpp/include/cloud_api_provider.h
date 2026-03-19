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

struct CostLimits {
    double dailyLimitUSD = -1;    // -1 = no limit
    double monthlyLimitUSD = -1;
};

class CloudAPIProvider {
public:
    bool isHybridModeEnabled() const { return hybridMode_; }
    void setHybridMode(bool e) { hybridMode_ = e; }
    bool isOnline() const { return online_; }
    void setOnline(bool o) { online_ = o; }
    CostSummary getCostSummary() const { return summary_; }
    CostLimits getCostLimits() const { return limits_; }
    void setCostLimit(double daily, double monthly) {
        limits_.dailyLimitUSD = daily;
        limits_.monthlyLimitUSD = monthly;
    }
    bool isCostLimitReached() const {
        if (limits_.dailyLimitUSD > 0 && summary_.dailyCostUSD >= limits_.dailyLimitUSD) return true;
        if (limits_.monthlyLimitUSD > 0 && summary_.monthlyCostUSD >= limits_.monthlyLimitUSD) return true;
        return false;
    }
private:
    bool hybridMode_ = false;
    bool online_ = true;
    CostSummary summary_;
    CostLimits limits_;
};
