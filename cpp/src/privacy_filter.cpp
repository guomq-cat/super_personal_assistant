#include "privacy_filter.h"
#include <regex>

FilterResult PrivacyFilter::filterSensitiveData(const std::string& text) {
    FilterResult result;
    result.filteredText = text;
    int counter = 0;

    // Email pattern
    std::regex emailRe(R"([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})");
    if (std::regex_search(text, emailRe)) {
        result.filteredText = std::regex_replace(result.filteredText, emailRe, "[EMAIL_" + std::to_string(counter++) + "]");
        result.detectedTypes.push_back("email");
    }

    // Phone pattern (Chinese mobile)
    std::regex phoneRe(R"(1[3-9]\d{9})");
    if (std::regex_search(result.filteredText, phoneRe)) {
        result.filteredText = std::regex_replace(result.filteredText, phoneRe, "[PHONE_" + std::to_string(counter++) + "]");
        result.detectedTypes.push_back("phone");
    }

    result.detectedCount = counter;
    return result;
}

std::string PrivacyFilter::restoreSensitiveData(const std::string& text, const std::map<std::string, std::string>& mappings) {
    std::string result = text;
    for (auto& [placeholder, original] : mappings) {
        auto pos = result.find(placeholder);
        if (pos != std::string::npos) result.replace(pos, placeholder.size(), original);
    }
    return result;
}
