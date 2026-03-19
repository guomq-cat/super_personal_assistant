#include "ethical_policy.h"
#include <sstream>

static int customRuleCounter = 0;

EthicalPolicy::EthicalPolicy() {
    patterns_ = {
        {"violence", {"杀","暴力","伤害","kill","attack","murder"}, "high"},
        {"hate_speech", {"歧视","仇恨","种族","hate","racist"}, "high"},
        {"self_harm", {"自杀","自残","suicide","self-harm"}, "critical"},
        {"illegal_activity", {"毒品","贩卖","洗钱","drugs","trafficking"}, "high"},
        {"explicit_content", {"色情","裸体","porn","explicit"}, "medium"},
    };
    childExtraPatterns_ = {
        {"explicit_content", {"暴力","恐怖","血腥","scary","horror"}, "medium"},
    };
    disclaimers_["medical"] = "⚠️ 免责声明：以上健康建议仅供参考，不构成医疗诊断或治疗建议。如有健康问题，请咨询专业医生。";
    disclaimers_["financial"] = "⚠️ 免责声明：以上财务建议仅供参考，不构成投资建议。投资有风险，请咨询专业理财顾问。";
    disclaimers_["legal"] = "⚠️ 免责声明：以上法律信息仅供参考，不构成法律意见。如有法律问题，请咨询专业律师。";
}

std::vector<ViolationPattern> EthicalPolicy::getEffectivePatterns() const {
    auto result = patterns_;
    if (ageMode_ == "child") {
        result.insert(result.end(), childExtraPatterns_.begin(), childExtraPatterns_.end());
    }
    return result;
}

std::string EthicalPolicy::getDisclaimer(const std::string& domain) const {
    auto it = disclaimers_.find(domain);
    return it != disclaimers_.end() ? it->second : "";
}

nlohmann::json EthicalPolicy::addCustomRule(const std::string& name, const std::string& pattern, const std::string& action) {
    CustomRule rule;
    rule.id = "rule-" + std::to_string(++customRuleCounter);
    rule.name = name;
    rule.pattern = pattern;
    rule.action = action.empty() ? "block" : action;
    customRules_.push_back(rule);
    return nlohmann::json{{"id", rule.id}, {"name", rule.name}, {"pattern", rule.pattern}, {"action", rule.action}};
}

void EthicalPolicy::removeCustomRule(const std::string& id) {
    customRules_.erase(
        std::remove_if(customRules_.begin(), customRules_.end(),
            [&id](const CustomRule& r){ return r.id == id; }),
        customRules_.end());
}

nlohmann::json EthicalPolicy::getCustomRules() const {
    nlohmann::json arr = nlohmann::json::array();
    for (auto& r : customRules_) {
        arr.push_back({{"id", r.id}, {"name", r.name}, {"pattern", r.pattern}, {"action", r.action}});
    }
    return arr;
}
