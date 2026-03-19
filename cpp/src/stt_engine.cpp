#include "stt_engine.h"

nlohmann::json STTEngine::transcribe(size_t audioSize, const std::string& language) {
    double duration = (double)audioSize / 16000.0;
    return {
        {"text", "转录文本内容 (" + language + ")"},
        {"language", language},
        {"durationSeconds", duration},
        {"confidence", 0.92}
    };
}
