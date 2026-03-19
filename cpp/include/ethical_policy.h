#pragma once
#include <string>
#include <vector>
#include <map>
#include <nlohmann/json.hpp>

struct ViolationPattern {
    std::string type;
    std::vector<std::string> patterns;
    std::string severity;
};

struct CustomRule {
    std::string id;
    std::string name;
    std::string pattern;
    std::string action; // "block" | "warn"
};

class EthicalPolicy {
public:
    EthicalPolicy();
    std::vector<ViolationPattern> getEffectivePatterns() const;
    std::string getDisclaimer(const std::string& domain) const;
    std::string getAgeMode() const { return ageMode_; }
    void setAgeMode(const std::string& mode) { ageMode_ = mode; }
    std::string getStrictness() const { return strictness_; }
    void setStrictness(const std::string& level) { strictness_ = level; }
    // Custom rules
    nlohmann::json addCustomRule(const std::string& name, const std::string& pattern, const std::string& action);
    void removeCustomRule(const std::string& id);
    nlohmann::json getCustomRules() const;
private:
    std::vector<ViolationPattern> patterns_;
    std::vector<ViolationPattern> childExtraPatterns_;
    std::map<std::string, std::string> disclaimers_;
    std::string ageMode_ = "adult";
    std::string strictness_ = "medium";
    std::vector<CustomRule> customRules_;
};
