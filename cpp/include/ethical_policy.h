#pragma once
#include <string>
#include <vector>
#include <map>

struct ViolationPattern {
    std::string type;
    std::vector<std::string> patterns;
    std::string severity;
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
private:
    std::vector<ViolationPattern> patterns_;
    std::vector<ViolationPattern> childExtraPatterns_;
    std::map<std::string, std::string> disclaimers_;
    std::string ageMode_ = "adult";
    std::string strictness_ = "medium";
};
