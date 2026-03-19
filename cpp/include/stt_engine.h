#pragma once
#include <string>
#include <nlohmann/json.hpp>

class STTEngine {
public:
    nlohmann::json transcribe(size_t audioSize, const std::string& language = "zh");
    bool isReady() const { return true; }
};
