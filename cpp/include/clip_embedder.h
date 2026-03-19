#pragma once
#include <vector>
#include <string>

class CLIPEmbedder {
public:
    std::vector<float> encodeText(const std::string& text);
    double computeSimilarity(const std::vector<float>& a, const std::vector<float>& b);
    bool isReady() const { return true; }
private:
    static const int DIM = 512;
};
