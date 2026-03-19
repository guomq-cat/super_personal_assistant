#pragma once
#include <string>
#include <nlohmann/json.hpp>

struct ErrorResponse {
    std::string code;
    std::string message;
    bool recoverable = false;
    bool retryable = false;
    std::string degradedMode;
    std::string suggestion;
};

class ErrorHandler {
public:
    ErrorResponse handleError(const std::string& message, const std::string& context = "");
    nlohmann::json toJson(const ErrorResponse& r);
};
