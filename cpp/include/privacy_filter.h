#pragma once
#include <string>
#include <vector>
#include <map>
#include <nlohmann/json.hpp>

struct FilterResult {
    std::string filteredText;
    int detectedCount = 0;
    std::vector<std::string> detectedTypes;
};

class PrivacyFilter {
public:
    FilterResult filterSensitiveData(const std::string& text);
    std::string restoreSensitiveData(const std::string& text, const std::map<std::string, std::string>& mappings);
private:
    std::map<std::string, int> stats_;
};
