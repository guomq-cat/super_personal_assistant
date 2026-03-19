#pragma once
#include <string>
#include <vector>
#include <nlohmann/json.hpp>

class TTSEngine {
public:
    nlohmann::json synthesize(const std::string& text, double speed = 1.0);
    nlohmann::json getAvailableVoices() const;
    bool isReady() const { return true; }
};
