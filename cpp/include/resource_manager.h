#pragma once
#include "types.h"

class ResourceManager {
public:
    ResourceUsage getResourceUsage() const { return usage_; }
    void setResourceUsage(const ResourceUsage& u) { usage_ = u; }
    int getAvailableVRAMMB() const { return usage_.gpuMemoryTotalMB - usage_.gpuMemoryUsedMB; }
private:
    ResourceUsage usage_;
};
