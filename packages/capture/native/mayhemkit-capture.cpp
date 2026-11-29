// mayhemkit-capture.cpp — DXGI Desktop Duplication 采集子进程
//
// 协议（stdin/stdout，stdout 为二进制模式）：
//   输入:  CAP x y w h\n     抓取桌面矩形，返回一行 JSON 头 + w*h*4 字节 RGBA
//          RELEASE\n         释放桌面复制，下次 CAP 时自动重建
//   输出:  {"kind":"frame","width":w,"height":h,"channels":4,"luma":L,"fresh":B,"ms":M}\n<RGBA bytes>
//
// 编译（MSVC / Windows SDK）：
//   cl /O2 /EHsc /std:c++17 mayhemkit-capture.cpp d3d11.lib dxgi.lib -o mayhemkit-capture.exe
//
#include <windows.h>
#include <d3d11.h>
#include <dxgi1_2.h>
#include <wrl/client.h>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <io.h>
#include <fcntl.h>
#include <string>
#include <vector>

#pragma comment(lib, "d3d11.lib")
#pragma comment(lib, "dxgi.lib")

using Microsoft::WRL::ComPtr;

namespace {

struct OutputFrame {
    uint32_t width = 0;
    uint32_t height = 0;
    std::vector<uint8_t> rgba;
    float luma = 0.0f;
    bool fresh = true;
    double ms = 0.0;
};

class Duplicator {
public:
    bool Initialize() {
        UINT flags = D3D11_CREATE_DEVICE_BGRA_SUPPORT;
        D3D_FEATURE_LEVEL levels[] = {D3D_FEATURE_LEVEL_11_1, D3D_FEATURE_LEVEL_11_0};
        HRESULT hr = D3D11CreateDevice(nullptr, D3D_DRIVER_TYPE_HARDWARE, nullptr, flags,
                                       levels, ARRAYSIZE(levels), D3D11_SDK_VERSION,
                                       &device_, nullptr, &context_);
        if (FAILED(hr)) return false;

        ComPtr<IDXGIFactory1> factory;
        hr = CreateDXGIFactory1(IID_PPV_ARGS(&factory));
        if (FAILED(hr)) return false;

        ComPtr<IDXGIAdapter1> adapter;
        hr = factory->EnumAdapters1(0, &adapter);
        if (FAILED(hr)) return false;

        ComPtr<IDXGIOutput> output;
        hr = adapter->EnumOutputs(0, &output);
        if (FAILED(hr)) return false;

        ComPtr<IDXGIOutput1> output1;
        hr = output.As(&output1);
        if (FAILED(hr)) return false;

        return CreateDuplication(output1.Get());
    }

    bool Acquire(OutputFrame& out, int x, int y, int w, int h) {
        if (!duplication_) {
            // 尝试重建
            ComPtr<IDXGIFactory1> factory;
            if (SUCCEEDED(CreateDXGIFactory1(IID_PPV_ARGS(&factory)))) {
                ComPtr<IDXGIAdapter1> adapter;
                if (SUCCEEDED(factory->EnumAdapters1(0, &adapter))) {
                    ComPtr<IDXGIOutput> output;
                    if (SUCCEEDED(adapter->EnumOutputs(0, &output))) {
                        ComPtr<IDXGIOutput1> o1;
                        if (SUCCEEDED(output.As(&o1))) CreateDuplication(o1.Get());
                    }
                }
            }
        }
        if (!duplication_) return false;

        LARGE_INTEGER t0, t1, freq;
        QueryPerformanceFrequency(&freq);
        QueryPerformanceCounter(&t0);

        DXGI_OUTDUPL_FRAME_INFO info{};
        ComPtr<IDXGIResource> res;
        HRESULT hr = duplication_->AcquireNextFrame(16, &info, &res);
        if (hr == DXGI_ERROR_WAIT_TIMEOUT) return false;
        if (hr == DXGI_ERROR_ACCESS_LOST) {
            duplication_.Reset();
            return false;
        }
        if (FAILED(hr)) {
            duplication_->ReleaseFrame();
            return false;
        }

        ComPtr<ID3D11Texture2D> tex;
        hr = res.As(&tex);
        if (FAILED(hr)) {
            duplication_->ReleaseFrame();
            return false;
        }

        D3D11_TEXTURE2D_DESC desc{};
        tex->GetDesc(&desc);

        D3D11_TEXTURE2D_DESC stagingDesc = desc;
        stagingDesc.Usage = D3D11_USAGE_STAGING;
        stagingDesc.BindFlags = 0;
        stagingDesc.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
        stagingDesc.MiscFlags = 0;
        ComPtr<ID3D11Texture2D> staging;
        hr = device_->CreateTexture2D(&stagingDesc, nullptr, &staging);
        if (FAILED(hr)) {
            duplication_->ReleaseFrame();
            return false;
        }
        context_->CopyResource(staging.Get(), tex.Get());

        D3D11_MAPPED_SUBRESOURCE mapped{};
        hr = context_->Map(staging.Get(), 0, D3D11_MAP_READ, 0, &mapped);
        if (FAILED(hr)) {
            duplication_->ReleaseFrame();
            return false;
        }

        int bx = x < 0 ? 0 : x;
        int by = y < 0 ? 0 : y;
        if (bx + w > static_cast<int>(desc.Width)) w = desc.Width - bx;
        if (by + h > static_cast<int>(desc.Height)) h = desc.Height - by;
        if (w <= 0 || h <= 0) {
            context_->Unmap(staging.Get(), 0);
            duplication_->ReleaseFrame();
            return false;
        }

        out.width = static_cast<uint32_t>(w);
        out.height = static_cast<uint32_t>(h);
        out.rgba.resize(static_cast<size_t>(w) * h * 4);

        const uint8_t* src = static_cast<const uint8_t*>(mapped.pData);
        double lumaSum = 0.0;
        uint64_t lumaN = 0;
        const int stride = 4; // 假定 BGRA，每像素 4 字节
        for (int row = 0; row < h; ++row) {
            const uint8_t* srcRow = src + (by + row) * mapped.RowPitch + bx * stride;
            uint8_t* dstRow = out.rgba.data() + static_cast<size_t>(row) * w * 4;
            memcpy(dstRow, srcRow, static_cast<size_t>(w) * 4);
            // 每 16 个像素采一个样估算亮度
            for (int col = 0; col < w; col += 16) {
                const uint8_t* p = dstRow + col * 4;
                lumaSum += 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]; // BGR 顺序近似
                lumaN++;
            }
        }
        out.luma = lumaN ? static_cast<float>(lumaSum / (lumaN * 255.0)) : 0.0f;
        out.fresh = (info.LastPresentTime.QuadPart != lastPresent_);
        lastPresent_ = info.LastPresentTime.QuadPart;

        context_->Unmap(staging.Get(), 0);
        duplication_->ReleaseFrame();

        QueryPerformanceCounter(&t1);
        out.ms = static_cast<double>(t1.QuadPart - t0.QuadPart) * 1000.0 / freq.QuadPart;
        return true;
    }

    void ReleaseDuplication() {
        if (duplication_) {
            duplication_->ReleaseFrame();
            duplication_.Reset();
        }
    }

private:
    bool CreateDuplication(IDXGIOutput1* output) {
        duplication_.Reset();
        HRESULT hr = output->DuplicateOutput(device_.Get(), &duplication_);
        return SUCCEEDED(hr);
    }

    ComPtr<ID3D11Device> device_;
    ComPtr<ID3D11DeviceContext> context_;
    ComPtr<IDXGIOutputDuplication> duplication_;
    LARGE_INTEGER lastPresent_{};
};

void writeJsonHeader(const OutputFrame& f) {
    char line[512];
    snprintf(line, sizeof(line),
             "{\"kind\":\"frame\",\"width\":%u,\"height\":%u,\"channels\":4,\"luma\":%.4f,\"fresh\":%s,\"ms\":%.2f}\n",
             f.width, f.height, f.luma, f.fresh ? "true" : "false", f.ms);
    fwrite(line, 1, strlen(line), stdout);
}

} // namespace

int main() {
    _setmode(_fileno(stdout), _O_BINARY);
    _setmode(_fileno(stdin), _O_BINARY);

    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);

    Duplicator dup;
    if (!dup.Initialize()) {
        fprintf(stdout, "{\"kind\":\"error\",\"message\":\"init failed\",\"width\":0,\"height\":0,\"channels\":0,\"luma\":0,\"fresh\":false,\"ms\":0}\n");
        fflush(stdout);
        return 1;
    }

    std::string line;
    while (std::getline(std::cin, line)) {
        if (line.rfind("CAP ", 0) == 0) {
            int x = 0, y = 0, w = 0, h = 0;
            if (sscanf(line.c_str(), "CAP %d %d %d %d", &x, &y, &w, &h) != 4) {
                fprintf(stdout, "{\"kind\":\"error\",\"message\":\"bad command\",\"width\":0,\"height\":0,\"channels\":0,\"luma\":0,\"fresh\":false,\"ms\":0}\n");
                fflush(stdout);
                continue;
            }
            OutputFrame frame;
            if (dup.Acquire(frame, x, y, w, h)) {
                writeJsonHeader(frame);
                fwrite(frame.rgba.data(), 1, frame.rgba.size(), stdout);
                fflush(stdout);
            } else {
                fprintf(stdout, "{\"kind\":\"error\",\"message\":\"acquire timeout\",\"width\":0,\"height\":0,\"channels\":0,\"luma\":0,\"fresh\":false,\"ms\":0}\n");
                fflush(stdout);
            }
        } else if (line == "RELEASE") {
            dup.ReleaseDuplication();
        } else if (line == "PING") {
            fprintf(stdout, "{\"kind\":\"frame\",\"width\":0,\"height\":0,\"channels\":0,\"luma\":0,\"fresh\":true,\"ms\":0}\n");
            fflush(stdout);
        }
    }
    return 0;
}
