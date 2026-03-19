#include "cross_domain_analyzer.h"
#include "uuid.h"
#include <ctime>

nlohmann::json CrossDomainAnalyzer::analyzeCorrelations(const std::string& userId) {
    nlohmann::json insights = nlohmann::json::array();
    struct Corr { std::string type; std::string title; std::vector<std::string> domains; };
    std::vector<Corr> corrs = {
        {"financial_health", "财务-健康关联", {"wealth_planning","health_planning"}},
        {"academic_parenting", "学业-家长时间关联", {"academic_tutoring","child_education"}},
        {"health_productivity", "健康-工作效率关联", {"health_planning","professional_work"}},
    };
    for (auto& c : corrs) {
        insights.push_back({
            {"id", generate_uuid()}, {"insightType", c.type}, {"title", c.title},
            {"description", c.title + "分析结果"},
            {"suggestion", "建议关注两个领域的平衡"},
            {"confidence", 0.85}, {"sourceDomains", c.domains},
            {"generatedAt", now_ms()}
        });
    }
    return insights;
}

nlohmann::json CrossDomainAnalyzer::generateMonthlyReport(const std::string& userId) {
    auto t = std::time(nullptr);
    char buf[16];
    std::strftime(buf, sizeof(buf), "%Y-%m", std::localtime(&t));
    return {
        {"month", buf},
        {"insights", analyzeCorrelations(userId)},
        {"trendSummary", "本月各领域整体表现稳定，健康与工作效率呈正相关"},
        {"recommendations", nlohmann::json::array({"建议增加运动时间以提升工作效率","关注财务支出与健康投入的平衡"})},
        {"generatedAt", now_ms()}
    };
}
