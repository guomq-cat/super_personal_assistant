#pragma once
#include "types.h"
#include <nlohmann/json.hpp>

class CrossDomainAnalyzer {
public:
    nlohmann::json analyzeCorrelations(const std::string& userId);
    nlohmann::json generateMonthlyReport(const std::string& userId);
};
