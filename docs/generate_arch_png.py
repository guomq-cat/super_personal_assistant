#!/usr/bin/env python3
"""直接用 Pillow 绘制高清系统架构图 PNG（2x 分辨率，适合嵌入文档）"""

from PIL import Image, ImageDraw, ImageFont
import os, math

# ── 输出配置 ──────────────────────────────────────────────────────────
OUTPUT = "docs/architecture.png"
SCALE  = 3          # 3x 超清，最终 ~3500x2480px
W_PT   = 1190       # A3 横向 pt 宽
H_PT   = 842        # A3 横向 pt 高
W = W_PT * SCALE
H = H_PT * SCALE
S = SCALE           # 简写

# ── 颜色 ──────────────────────────────────────────────────────────────
def c(h): return tuple(int(h[i:i+2],16) for i in (1,3,5))
BG_DARK      = c("#0d1117")
BG_HEADER    = c("#0f1923")
BG_CARD      = c("#161b22")
BG_CARD2     = c("#1c2128")
BG_CARD3     = c("#0d1f17")
ACCENT_GREEN = c("#10a37f")
ACCENT_BLUE  = c("#6366f1")
ACCENT_PURPLE= c("#a855f7")
ACCENT_ORANGE= c("#f59e0b")
ACCENT_CYAN  = c("#06b6d4")
ACCENT_RED   = c("#ef4444")
TEXT_WHITE   = c("#ffffff")
TEXT_GRAY    = c("#8b949e")
TEXT_LIGHT   = c("#c9d1d9")
BORDER_DIM   = c("#21262d")
BORDER_MID   = c("#30363d")

# ── 字体加载 ──────────────────────────────────────────────────────────
FONT_PATHS = [
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/STHeiti Light.ttc",
    "/Library/Fonts/Arial Unicode MS.ttf",
]
def load_font(size):
    for fp in FONT_PATHS:
        if os.path.exists(fp):
            try: return ImageFont.truetype(fp, size)
            except: pass
    return ImageFont.load_default()

# 预加载字体
F = {s: load_font(s*S) for s in [7, 8, 9, 10, 11, 12, 14, 17, 22, 26]}

# ── 绘图工具 ──────────────────────────────────────────────────────────
def rr(draw, x, y, w, h, r=8, fill=None, outline=None, width=1):
    """圆角矩形"""
    x,y,w,h,r = int(x),int(y),int(w),int(h),int(r)
    if fill:
        draw.rounded_rectangle([x, y, x+w, y+h], radius=r, fill=fill,
                                outline=outline, width=width)
    elif outline:
        draw.rounded_rectangle([x, y, x+w, y+h], radius=r, fill=None,
                                outline=outline, width=width)

def txt(draw, text, x, y, size=10, color=TEXT_WHITE, anchor="la"):
    draw.text((int(x), int(y)), text, font=F[size], fill=color, anchor=anchor)

def card(draw, x, y, w, h, accent, r=6*S):
    """带顶部彩色线的深色卡片"""
    rr(draw, x, y, w, h, r=r, fill=BG_CARD2, outline=BORDER_DIM, width=S)
    # 顶部彩色线
    draw.rounded_rectangle([int(x+r), int(y), int(x+w-r), int(y+3*S)],
                            radius=0, fill=accent)
    draw.rectangle([int(x+r), int(y), int(x+w-r), int(y+3*S)], fill=accent)

def arrow_down(draw, cx, y1, y2, color=ACCENT_GREEN):
    """向下箭头"""
    cx = int(cx)
    draw.line([(cx, int(y1)), (cx, int(y2-8*S))], fill=color, width=2*S)
    # 箭头头
    draw.polygon([(cx, int(y2)), (cx-5*S, int(y2-8*S)), (cx+5*S, int(y2-8*S))], fill=color)

def blend(color, alpha, bg=BG_DARK):
    """颜色混合（模拟透明度）"""
    return tuple(int(bg[i] + (color[i]-bg[i]) * alpha) for i in range(3))


def generate():
    img  = Image.new("RGB", (W, H), BG_DARK)
    draw = ImageDraw.Draw(img)

    # ── 背景光晕 ──────────────────────────────────────────────────────
    for i in range(12, 0, -1):
        overlay = Image.new("RGB", (W, H), BG_DARK)
        od = ImageDraw.Draw(overlay)
        r = i * 28 * S
        od.ellipse([W*0.82-r, H*0.72-r, W*0.82+r, H*0.72+r],
                   fill=blend(ACCENT_GREEN, 0.018*i))
        img = Image.blend(img, overlay, 0.5)
        draw = ImageDraw.Draw(img)
    for i in range(8, 0, -1):
        overlay = Image.new("RGB", (W, H), BG_DARK)
        od = ImageDraw.Draw(overlay)
        r = i * 22 * S
        od.ellipse([W*0.15-r, H*0.25-r, W*0.15+r, H*0.25+r],
                   fill=blend(ACCENT_BLUE, 0.015*i))
        img = Image.blend(img, overlay, 0.5)
        draw = ImageDraw.Draw(img)

    # ── 顶部标题栏 ────────────────────────────────────────────────────
    HEADER_H = 100*S
    draw.rectangle([0, 0, W, HEADER_H], fill=BG_HEADER)
    draw.line([(0, HEADER_H), (W, HEADER_H)], fill=ACCENT_GREEN, width=S)

    txt(draw, "DayDayUP 超级个人助理", W//2, 28*S, size=26, color=TEXT_WHITE, anchor="mm")
    txt(draw, "系统架构图  ·  System Architecture Diagram", W//2, 62*S, size=12,
        color=TEXT_GRAY, anchor="mm")
    txt(draw, "v2.0  |  2026.03", 22*S, 55*S, size=9, color=TEXT_GRAY, anchor="lm")

    # 右上角标签
    rr(draw, W-148*S, 28*S, 130*S, 44*S, r=8*S,
       fill=blend(ACCENT_GREEN, 0.12), outline=ACCENT_GREEN, width=S)
    txt(draw, "● 本地优先  ·  隐私保护", W-83*S, 50*S, size=9, color=ACCENT_GREEN, anchor="mm")

    # ── 布局常量 ──────────────────────────────────────────────────────
    TOP    = HEADER_H + 12*S
    BOT    = H - 28*S
    LEFT   = 20*S
    RIGHT  = W - 20*S
    CONTENT_H = BOT - TOP
    layer_h = CONTENT_H / 6

    L = [TOP + i * layer_h for i in range(7)]  # L[0]=顶, L[6]=底

    LABEL_W = 38*S
    CARD_LEFT  = LEFT + LABEL_W + 6*S
    CARD_RIGHT = RIGHT
    CW = CARD_RIGHT - CARD_LEFT

    # ── 层背景 + 左侧标签 ─────────────────────────────────────────────
    layer_meta = [
        ("表现层", ACCENT_GREEN),
        ("安全层", ACCENT_RED),
        ("路由层", ACCENT_ORANGE),
        ("推理层", ACCENT_BLUE),
        ("业务层", ACCENT_PURPLE),
        ("数据层", ACCENT_CYAN),
    ]
    for i, (lbl, col) in enumerate(layer_meta):
        ly = L[i]; lh = layer_h
        # 层背景
        overlay = Image.new("RGB", (W, H), BG_DARK)
        od = ImageDraw.Draw(overlay)
        od.rectangle([int(LEFT), int(ly), int(RIGHT), int(ly+lh)], fill=blend(col, 0.05))
        img = Image.blend(img, overlay, 1.0)
        draw = ImageDraw.Draw(img)
        # 左侧彩色竖条
        draw.rectangle([int(LEFT), int(ly+4*S), int(LEFT+6*S), int(ly+lh-4*S)], fill=col)
        # 层名（旋转文字）
        lbl_img = Image.new("RGBA", (int(lh*0.7), 28*S), (0,0,0,0))
        ld = ImageDraw.Draw(lbl_img)
        ld.text((int(lh*0.35), 14*S), lbl, font=F[9], fill=col, anchor="mm")
        lbl_rot = lbl_img.rotate(90, expand=True)
        lbl_rgb = Image.new("RGB", lbl_rot.size, BG_DARK)
        lbl_rgb.paste(lbl_rot, mask=lbl_rot.split()[3])
        px = int(LEFT + 10*S)
        py = int(ly + lh/2 - lbl_rot.height/2)
        img.paste(lbl_rgb, (px, py))
        draw = ImageDraw.Draw(img)

    PAD = 8*S

    # ── 层1：表现层 ───────────────────────────────────────────────────
    y1, h1 = L[0], layer_h
    # Web UI 卡片
    wx = CARD_LEFT + PAD
    ww = CW * 0.56 - PAD
    wh = h1 - 2*PAD
    card(draw, wx, y1+PAD, ww, wh, ACCENT_GREEN)
    txt(draw, "🌐  Web UI  —  ChatGPT 风格界面", wx+ww//2, y1+PAD+18*S, size=11, color=TEXT_WHITE, anchor="mm")
    txt(draw, "13 个功能面板", wx+ww//2, y1+PAD+32*S, size=9, color=ACCENT_GREEN, anchor="mm")
    panels = ["💬 对话", "✅ 任务", "💰 财务", "🏥 健康", "📚 知识库", "⚙️ 系统", "📋 简报",
              "🔗 洞察", "📈 进化", "🔍 审计", "🔬 科研", "📖 知识", "👶 儿童"]
    pw = (ww - 2*PAD) / 7
    ph = (wh - 44*S) / 2 - 3*S
    for idx, p in enumerate(panels[:7]):
        px2 = wx + PAD + idx * pw
        rr(draw, px2, y1+PAD+42*S, pw-3*S, ph, r=4*S,
           fill=blend(ACCENT_GREEN, 0.08), outline=BORDER_MID, width=S)
        txt(draw, p, px2+(pw-3*S)//2, y1+PAD+42*S+ph//2, size=8, color=TEXT_LIGHT, anchor="mm")
    for idx, p in enumerate(panels[7:]):
        px2 = wx + PAD + idx * pw
        rr(draw, px2, y1+PAD+42*S+ph+4*S, pw-3*S, ph, r=4*S,
           fill=blend(ACCENT_GREEN, 0.08), outline=BORDER_MID, width=S)
        txt(draw, p, px2+(pw-3*S)//2, y1+PAD+42*S+ph+4*S+ph//2, size=8, color=TEXT_LIGHT, anchor="mm")

    # CLI 卡片
    cx2 = wx + ww + PAD
    cw2 = CW - ww - 3*PAD
    card(draw, cx2, y1+PAD, cw2, wh, ACCENT_CYAN)
    txt(draw, "⌨️  CLI", cx2+cw2//2, y1+PAD+20*S, size=11, color=TEXT_WHITE, anchor="mm")
    txt(draw, "命令行界面", cx2+cw2//2, y1+PAD+34*S, size=9, color=TEXT_GRAY, anchor="mm")
    txt(draw, "npm start", cx2+cw2//2, y1+PAD+wh//2+4*S, size=10, color=ACCENT_CYAN, anchor="mm")

    # ── 层2：安全层 ───────────────────────────────────────────────────
    y2, h2 = L[1], layer_h
    safety = [
        ("🛡️  Content_Safety_Guard", "内容安全护栏",
         ["输入/输出实时审查", "Prompt 注入检测", "越狱攻击防御"], ACCENT_RED),
        ("⚖️  Ethical_Policy", "道德策略引擎",
         ["有害内容拦截", "年龄适配过滤", "偏见缓解 · 免责声明"], ACCENT_ORANGE),
        ("📋  Audit_Logger", "审计日志器",
         ["安全事件完整记录", "JSON/CSV 导出", "按类型/会话筛选"], ACCENT_PURPLE),
    ]
    sw = (CW - 4*PAD) / 3
    sh = h2 - 2*PAD
    for i, (title, sub, items, col) in enumerate(safety):
        sx = CARD_LEFT + PAD + i*(sw+PAD)
        card(draw, sx, y2+PAD, sw, sh, col)
        txt(draw, title, sx+sw//2, y2+PAD+18*S, size=11, color=TEXT_WHITE, anchor="mm")
        txt(draw, sub, sx+sw//2, y2+PAD+30*S, size=9, color=col, anchor="mm")
        for j, item in enumerate(items):
            txt(draw, "▸ "+item, sx+10*S, y2+PAD+42*S+j*16*S, size=9, color=TEXT_GRAY)


    # ── 层3：路由层 ───────────────────────────────────────────────────
    y3, h3 = L[2], layer_h
    rw = CW - 2*PAD
    rh = h3 - 2*PAD
    card(draw, CARD_LEFT+PAD, y3+PAD, rw, rh, ACCENT_ORANGE)
    txt(draw, "🔀  Domain_Router  —  领域路由器", CARD_LEFT+PAD+rw//2, y3+PAD+18*S,
        size=11, color=TEXT_WHITE, anchor="mm")
    txt(draw, "三层路由策略：关键词匹配  →  语义分析  →  上下文推断  |  支持多领域消息识别与标注",
        CARD_LEFT+PAD+rw//2, y3+PAD+30*S, size=8, color=TEXT_GRAY, anchor="mm")
    domains = ["⏰ 时间管理", "💰 财富规划", "🏥 健康规划", "👶 儿童教育", "📚 知识导师", "🔬 科研助手", "💼 专业工作"]
    dw = (rw - 2*PAD) / 7
    dh = rh - 44*S
    for i, d in enumerate(domains):
        dx = CARD_LEFT + 2*PAD + i*dw
        rr(draw, dx, y3+PAD+40*S, dw-4*S, dh, r=5*S,
           fill=blend(ACCENT_ORANGE, 0.12), outline=ACCENT_ORANGE, width=S)
        txt(draw, d, dx+(dw-4*S)//2, y3+PAD+40*S+dh//2, size=9, color=TEXT_LIGHT, anchor="mm")

    # ── 层4：推理层 ───────────────────────────────────────────────────
    y4, h4 = L[3], layer_h
    inf_cards = [
        (0.00, 0.28, "🧠  Model_Registry\n+ Model_Selector", "模型注册表 · 智能选择器",
         ["Qwen2.5-VL-7B  ~5GB", "ERNIE-4.5-VL-28B  ~2GB", "Qwen2.5-Coder-7B  ~4.5GB",
          "用户自定义 GGUF 模型", "多维能力评分匹配"], ACCENT_BLUE),
        (0.29, 0.22, "🔌  LoRA_Adapter\nManager", "Multi-LoRA 热切换",
         ["7领域 × N模型 独立adapter", "毫秒级热切换", "50-85MB / adapter",
          "版本管理 · 回滚"], ACCENT_GREEN),
        (0.52, 0.23, "📖  RAG_Engine\n+ CLIP_Embedder", "检索增强生成",
         ["向量语义检索", "BM25 关键词检索", "RRF 重排序融合",
          "CLIP 跨模态 512维"], ACCENT_PURPLE),
        (0.76, 0.24, "⚡  Speculative_Decoder\n☁️  Cloud_API_Provider", "推测解码 · 混合云",
         ["0.5B draft → 2-3x加速", "Privacy_Filter PII脱敏",
          "Claude/GPT-4/DeepSeek", "费用上限控制"], ACCENT_CYAN),
    ]
    for x_r, w_r, title, sub, items, col in inf_cards:
        ix = CARD_LEFT + PAD + x_r*(CW-2*PAD)
        iw = w_r*(CW-2*PAD) - PAD
        ih = h4 - 2*PAD
        card(draw, ix, y4+PAD, iw, ih, col)
        lines = title.split("\n")
        for li, line in enumerate(lines):
            txt(draw, line, ix+iw//2, y4+PAD+16*S+li*16*S, size=10, color=TEXT_WHITE, anchor="mm")
        txt(draw, sub, ix+iw//2, y4+PAD+16*S+len(lines)*16*S+4*S, size=9, color=col, anchor="mm")
        for j, item in enumerate(items):
            txt(draw, "▸ "+item, ix+8*S, y4+PAD+16*S+len(lines)*16*S+20*S+j*15*S,
                size=8, color=TEXT_GRAY)

    # ── 层5：业务层 ───────────────────────────────────────────────────
    y5, h5 = L[4], layer_h
    biz = [
        ("🎯 Fine_Tuning\nEngine", "QLoRA 微调",
         ["8GB VRAM 微调7B", "增量微调几分钟", "质量验证替换"], ACCENT_ORANGE),
        ("🔄 Model_Update\nManager", "模型更新管理",
         ["模型生命周期", "版本控制", "自动触发微调"], ACCENT_BLUE),
        ("💻 Resource\nManager", "智能资源调度",
         ["CPU/GPU 负载均衡", "内存管理", "并发控制"], ACCENT_GREEN),
        ("🎙️ STT / TTS\nEngine", "语音处理",
         ["Whisper V3 Turbo", "99+ 语言识别", "本地语音合成"], ACCENT_CYAN),
        ("🔔 Proactive\nEngine", "主动智能",
         ["每日晨间简报", "任务/健康预警", "通知偏好配置"], ACCENT_PURPLE),
        ("🔗 Cross_Domain\nAnalyzer", "跨领域分析",
         ["财务↔健康关联", "工作↔睡眠关联", "月度洞察报告"], ACCENT_RED),
        ("📈 Evolution\nTracker", "进化追踪",
         ["👍/👎 反馈驱动", "满意度趋势", "触发针对性微调"], ACCENT_ORANGE),
    ]
    bw = (CW - 2*PAD) / len(biz)
    bh = h5 - 2*PAD
    for i, (title, sub, items, col) in enumerate(biz):
        bx = CARD_LEFT + PAD + i*bw
        card(draw, bx, y5+PAD, bw-3*S, bh, col)
        lines = title.split("\n")
        for li, line in enumerate(lines):
            txt(draw, line, bx+(bw-3*S)//2, y5+PAD+14*S+li*14*S, size=9, color=TEXT_WHITE, anchor="mm")
        txt(draw, sub, bx+(bw-3*S)//2, y5+PAD+14*S+len(lines)*14*S+3*S, size=8, color=col, anchor="mm")
        for j, item in enumerate(items):
            txt(draw, "· "+item, bx+6*S, y5+PAD+14*S+len(lines)*14*S+18*S+j*13*S,
                size=8, color=TEXT_GRAY)

    # ── 层6：数据层 ───────────────────────────────────────────────────
    y6, h6 = L[5], layer_h
    data = [
        (0.00, 0.38, "🗄️  Local_Data_Store", "本地数据存储  ·  AES-256-GCM 加密",
         ["会话历史  ·  健康数据  ·  财务数据", "审计日志  ·  用户偏好  ·  微调训练数据"], ACCENT_CYAN),
        (0.39, 0.32, "🔍  Vector_DB (ChromaDB)", "向量数据库",
         ["知识库向量索引  ·  CLIP 跨模态向量", "BM25 倒排索引  ·  混合检索"], ACCENT_BLUE),
        (0.72, 0.28, "📁  原始文件存储", "多模态文件  ·  加密存储",
         ["PDF · Markdown · HTML", "图片 · 音频  ·  本地加密文件系统"], ACCENT_GREEN),
    ]
    for x_r, w_r, title, sub, items, col in data:
        dx = CARD_LEFT + PAD + x_r*(CW-2*PAD)
        dw = w_r*(CW-2*PAD) - PAD
        dh = h6 - 2*PAD
        card(draw, dx, y6+PAD, dw, dh, col)
        txt(draw, title, dx+dw//2, y6+PAD+18*S, size=11, color=TEXT_WHITE, anchor="mm")
        txt(draw, sub, dx+dw//2, y6+PAD+30*S, size=9, color=col, anchor="mm")
        for j, item in enumerate(items):
            txt(draw, item, dx+dw//2, y6+PAD+44*S+j*15*S, size=9, color=TEXT_GRAY, anchor="mm")

    # ── 层间箭头 ──────────────────────────────────────────────────────
    mid_x = CARD_LEFT + CW // 2
    for i in range(1, 6):
        arrow_down(draw, mid_x, L[i]-2*S, L[i]+14*S, color=ACCENT_GREEN)
    txt(draw, "HTTP REST API", mid_x+10*S, L[1]+4*S, size=9, color=ACCENT_GREEN)

    # ── 图例 ──────────────────────────────────────────────────────────
    leg_x = W - 160*S
    leg_y = H - 26*S
    legend = [
        (ACCENT_GREEN,  "表现层 / 数据流"),
        (ACCENT_RED,    "安全层"),
        (ACCENT_ORANGE, "路由层 / 业务层"),
        (ACCENT_BLUE,   "推理层"),
        (ACCENT_PURPLE, "业务层"),
        (ACCENT_CYAN,   "数据层"),
    ]
    rr(draw, leg_x-6*S, leg_y-6*S, 148*S, len(legend)*16*S+14*S, r=6*S,
       fill=BG_HEADER, outline=BORDER_DIM, width=S)
    txt(draw, "图例", leg_x+68*S, leg_y+2*S, size=8, color=TEXT_GRAY, anchor="mm")
    for i, (col, label) in enumerate(legend):
        ly2 = leg_y + 12*S + i*16*S
        rr(draw, leg_x, ly2, 22*S, 10*S, r=3*S, fill=col)
        txt(draw, label, leg_x+28*S, ly2+5*S, size=9, color=TEXT_LIGHT, anchor="lm")

    # ── 底部信息栏 ────────────────────────────────────────────────────
    draw.line([(0, H-26*S), (W, H-26*S)], fill=BORDER_DIM, width=S)
    txt(draw, "DayDayUP 超级个人助理  ·  本地优先 · 隐私保护 · 开源免费",
        W//2, H-16*S, size=10, color=TEXT_GRAY, anchor="mm")
    txt(draw, "TypeScript (Node.js) + C++ 双后端  ·  Ollama / DeepSeek / Claude / Qwen  ·  148 测试用例",
        W//2, H-6*S, size=9, color=BORDER_MID, anchor="mm")

    # ── 保存 ──────────────────────────────────────────────────────────
    img.save(OUTPUT, "PNG", dpi=(300, 300))
    print(f"✅ 架构图已生成: {OUTPUT}  ({W}x{H}px)")

if __name__ == "__main__":
    generate()
