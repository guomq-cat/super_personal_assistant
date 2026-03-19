#!/usr/bin/env python3
"""生成 DayDayUP 超级个人助理系统架构图 PDF"""

from reportlab.lib.pagesizes import A3, landscape
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import os, sys

# ── 字体注册（macOS 系统字体）──────────────────────────────────────────
FONT_PATHS = [
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/STHeiti Light.ttc",
    "/Library/Fonts/Arial Unicode MS.ttf",
    "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
]
FONT_NAME = "CJK"
registered = False
for fp in FONT_PATHS:
    if os.path.exists(fp):
        try:
            pdfmetrics.registerFont(TTFont(FONT_NAME, fp))
            registered = True
            print(f"使用字体: {fp}")
            break
        except Exception as e:
            print(f"字体加载失败 {fp}: {e}")

if not registered:
    print("警告: 未找到中文字体，将使用 Helvetica（中文可能显示为方块）")
    FONT_NAME = "Helvetica"

# ── 颜色主题 ──────────────────────────────────────────────────────────
BG_DARK      = colors.HexColor("#0d1117")
BG_CARD      = colors.HexColor("#161b22")
BG_CARD2     = colors.HexColor("#1c2128")
ACCENT_GREEN = colors.HexColor("#10a37f")
ACCENT_BLUE  = colors.HexColor("#6366f1")
ACCENT_PURPLE= colors.HexColor("#a855f7")
ACCENT_ORANGE= colors.HexColor("#f59e0b")
ACCENT_CYAN  = colors.HexColor("#06b6d4")
ACCENT_RED   = colors.HexColor("#ef4444")
TEXT_WHITE   = colors.HexColor("#ffffff")
TEXT_GRAY    = colors.HexColor("#8b949e")
TEXT_LIGHT   = colors.HexColor("#c9d1d9")
BORDER_GREEN = colors.HexColor("#1a3a2e")
BORDER_BLUE  = colors.HexColor("#1e2a4a")
ARROW_COLOR  = colors.HexColor("#30363d")

OUTPUT = "docs/architecture.pdf"
PAGE_W, PAGE_H = landscape(A3)  # 420 x 297 mm

def draw_rounded_rect(c, x, y, w, h, r=6, fill_color=None, stroke_color=None, stroke_width=1):
    p = c.beginPath()
    p.moveTo(x + r, y)
    p.lineTo(x + w - r, y)
    p.arcTo(x + w - r, y, x + w, y + r, 270, 90)
    p.lineTo(x + w, y + h - r)
    p.arcTo(x + w - r, y + h - r, x + w, y + h, 0, 90)
    p.lineTo(x + r, y + h)
    p.arcTo(x, y + h - r, x + r, y + h, 90, 90)
    p.lineTo(x, y + r)
    p.arcTo(x, y, x + r, y + r, 180, 90)
    p.close()
    if fill_color:
        c.setFillColor(fill_color)
    if stroke_color:
        c.setStrokeColor(stroke_color)
        c.setLineWidth(stroke_width)
    if fill_color and stroke_color:
        c.drawPath(p, fill=1, stroke=1)
    elif fill_color:
        c.drawPath(p, fill=1, stroke=0)
    elif stroke_color:
        c.drawPath(p, fill=0, stroke=1)

def draw_top_border_rect(c, x, y, w, h, accent, r=5):
    """带顶部彩色边框的卡片"""
    draw_rounded_rect(c, x, y, w, h, r, fill_color=BG_CARD2,
                      stroke_color=colors.HexColor("#21262d"), stroke_width=0.5)
    # 顶部彩色线
    c.setFillColor(accent)
    c.setStrokeColor(accent)
    c.setLineWidth(2.5)
    c.line(x + r, y + h, x + w - r, y + h)

def text(c, txt, x, y, size=9, color=TEXT_WHITE, font=None, align="left"):
    f = font or FONT_NAME
    c.setFont(f, size)
    c.setFillColor(color)
    if align == "center":
        c.drawCentredString(x, y, txt)
    elif align == "right":
        c.drawRightString(x, y, txt)
    else:
        c.drawString(x, y, txt)

def arrow(c, x1, y1, x2, y2, color=ARROW_COLOR, width=1.2):
    c.setStrokeColor(color)
    c.setLineWidth(width)
    c.line(x1, y1, x2, y2)
    # 箭头头部
    import math
    angle = math.atan2(y2 - y1, x2 - x1)
    size = 5
    c.setFillColor(color)
    p = c.beginPath()
    p.moveTo(x2, y2)
    p.lineTo(x2 - size * math.cos(angle - 0.4), y2 - size * math.sin(angle - 0.4))
    p.lineTo(x2 - size * math.cos(angle + 0.4), y2 - size * math.sin(angle + 0.4))
    p.close()
    c.drawPath(p, fill=1, stroke=0)

def dashed_arrow(c, x1, y1, x2, y2, color=ACCENT_BLUE):
    c.setStrokeColor(color)
    c.setLineWidth(0.8)
    c.setDash([4, 3])
    c.line(x1, y1, x2, y2)
    c.setDash([])


def generate():
    c = canvas.Canvas(OUTPUT, pagesize=landscape(A3))
    W, H = PAGE_W, PAGE_H

    # ── 背景 ──────────────────────────────────────────────────────────
    c.setFillColor(BG_DARK)
    c.rect(0, 0, W, H, fill=1, stroke=0)

    # 背景装饰光晕
    from reportlab.lib.colors import HexColor
    for i in range(8, 0, -1):
        alpha_color = HexColor("#10a37f")
        c.setFillAlpha(0.015 * i)
        c.setFillColor(alpha_color)
        c.circle(W * 0.85, H * 0.75, i * 40, fill=1, stroke=0)
    c.setFillAlpha(1)
    for i in range(6, 0, -1):
        c.setFillAlpha(0.012 * i)
        c.setFillColor(ACCENT_BLUE)
        c.circle(W * 0.15, H * 0.25, i * 35, fill=1, stroke=0)
    c.setFillAlpha(1)

    # ── 标题区 ────────────────────────────────────────────────────────
    # 顶部渐变条
    c.setFillColor(colors.HexColor("#0f1923"))
    c.rect(0, H - 38*mm, W, 38*mm, fill=1, stroke=0)
    c.setStrokeColor(ACCENT_GREEN)
    c.setLineWidth(0.5)
    c.line(0, H - 38*mm, W, H - 38*mm)

    text(c, "DayDayUP 超级个人助理", W/2, H - 16*mm, size=22, color=TEXT_WHITE, align="center")
    text(c, "系统架构图  ·  System Architecture Diagram", W/2, H - 26*mm, size=11,
         color=TEXT_GRAY, align="center")

    # 右上角标签
    draw_rounded_rect(c, W - 52*mm, H - 30*mm, 44*mm, 14*mm, r=7,
                      fill_color=colors.HexColor("#0d2a1f"),
                      stroke_color=ACCENT_GREEN, stroke_width=0.8)
    text(c, "● 本地优先  ·  隐私保护", W - 30*mm, H - 21*mm, size=8,
         color=ACCENT_GREEN, align="center")

    # 左上角版本
    text(c, "v2.0  |  2026.03", 10*mm, H - 21*mm, size=8, color=TEXT_GRAY)

    # ── 布局常量 ──────────────────────────────────────────────────────
    TOP    = H - 44*mm   # 内容区顶部
    BOT    = 12*mm       # 内容区底部
    LEFT   = 8*mm
    RIGHT  = W - 8*mm
    CONTENT_H = TOP - BOT

    # 六层 Y 坐标（从上到下）
    layer_h = CONTENT_H / 6
    L = [TOP - i * layer_h for i in range(7)]  # L[0]=顶, L[6]=底

    # ── 层标签（左侧竖排） ────────────────────────────────────────────
    layer_labels = [
        ("表现层", ACCENT_GREEN),
        ("安全层", ACCENT_RED),
        ("路由层", ACCENT_ORANGE),
        ("推理层", ACCENT_BLUE),
        ("业务层", ACCENT_PURPLE),
        ("数据层", ACCENT_CYAN),
    ]
    label_x = LEFT
    label_w = 14*mm
    for i, (lbl, col) in enumerate(layer_labels):
        ly = L[i+1]
        lh = L[i] - L[i+1]
        # 层背景条
        c.setFillColor(col)
        c.setFillAlpha(0.06)
        c.rect(label_x, ly, W - 2*LEFT, lh, fill=1, stroke=0)
        c.setFillAlpha(1)
        # 左侧彩色竖条
        c.setFillColor(col)
        c.rect(label_x, ly + 1*mm, 3*mm, lh - 2*mm, fill=1, stroke=0)
        # 层名
        c.saveState()
        c.translate(label_x + 9*mm, ly + lh/2)
        c.rotate(90)
        text(c, lbl, 0, 0, size=7, color=col, align="center")
        c.restoreState()

    CARD_LEFT = LEFT + 16*mm
    CARD_RIGHT = RIGHT
    CW = CARD_RIGHT - CARD_LEFT  # 可用宽度

    # ── 第1层：表现层 ─────────────────────────────────────────────────
    y1 = L[1]; h1 = L[0] - L[1]
    pad = 3*mm
    card_h = h1 - 2*pad
    card_y = y1 + pad

    # Web UI 卡片
    wx = CARD_LEFT + pad
    ww = CW * 0.55 - pad
    draw_top_border_rect(c, wx, card_y, ww, card_h, ACCENT_GREEN)
    text(c, "🌐  Web UI", wx + ww/2, card_y + card_h - 7*mm, size=10, color=TEXT_WHITE, align="center")
    text(c, "ChatGPT 风格  ·  13 个功能面板", wx + ww/2, card_y + card_h - 13*mm,
         size=7.5, color=TEXT_GRAY, align="center")
    panels = ["💬对话", "✅任务", "💰财务", "🏥健康", "📚知识库", "⚙️系统",
              "📋简报", "🔗洞察", "📈进化", "🔍审计", "🔬科研", "📖知识", "👶儿童"]
    pw = (ww - 2*pad) / 7
    for idx, p in enumerate(panels[:7]):
        px = wx + pad + idx * pw
        draw_rounded_rect(c, px, card_y + pad, pw - 1.5*mm, (card_h - 2*pad)*0.42,
                          r=3, fill_color=colors.HexColor("#1a2332"),
                          stroke_color=colors.HexColor("#2d3748"), stroke_width=0.4)
        text(c, p, px + pw/2 - 0.75*mm, card_y + pad + (card_h - 2*pad)*0.42/2 - 2,
             size=6.5, color=TEXT_LIGHT, align="center")
    for idx, p in enumerate(panels[7:]):
        px = wx + pad + idx * pw
        draw_rounded_rect(c, px, card_y + pad + (card_h - 2*pad)*0.42 + 1.5*mm,
                          pw - 1.5*mm, (card_h - 2*pad)*0.42,
                          r=3, fill_color=colors.HexColor("#1a2332"),
                          stroke_color=colors.HexColor("#2d3748"), stroke_width=0.4)
        text(c, p, px + pw/2 - 0.75*mm,
             card_y + pad + (card_h - 2*pad)*0.42 + 1.5*mm + (card_h - 2*pad)*0.42/2 - 2,
             size=6.5, color=TEXT_LIGHT, align="center")

    # CLI 卡片
    cx2 = wx + ww + pad
    cw2 = CW - ww - 3*pad
    draw_top_border_rect(c, cx2, card_y, cw2, card_h, ACCENT_CYAN)
    text(c, "⌨️  CLI", cx2 + cw2/2, card_y + card_h - 7*mm, size=10, color=TEXT_WHITE, align="center")
    text(c, "命令行界面", cx2 + cw2/2, card_y + card_h - 13*mm, size=7.5, color=TEXT_GRAY, align="center")
    text(c, "npm start", cx2 + cw2/2, card_y + card_h/2, size=8,
         color=ACCENT_CYAN, align="center")


    # ── 第2层：安全层 ─────────────────────────────────────────────────
    y2 = L[2]; h2 = L[1] - L[2]
    pad2 = 2.5*mm
    card_y2 = y2 + pad2
    card_h2 = h2 - 2*pad2
    sw = (CW - 4*pad2) / 3

    safety_cards = [
        ("🛡️  Content_Safety_Guard", "内容安全护栏", "输入/输出实时审查\nPrompt注入检测\n越狱攻击防御", ACCENT_RED),
        ("⚖️  Ethical_Policy", "道德策略引擎", "有害内容拦截\n年龄适配过滤\n偏见缓解 · 免责声明", ACCENT_ORANGE),
        ("📋  Audit_Logger", "审计日志器", "安全事件记录\nJSON/CSV 导出\n按类型/会话筛选", ACCENT_PURPLE),
    ]
    for i, (title, sub, desc, col) in enumerate(safety_cards):
        sx = CARD_LEFT + pad2 + i * (sw + pad2)
        draw_top_border_rect(c, sx, card_y2, sw, card_h2, col)
        text(c, title, sx + sw/2, card_y2 + card_h2 - 6*mm, size=9.5, color=TEXT_WHITE, align="center")
        text(c, sub, sx + sw/2, card_y2 + card_h2 - 11*mm, size=8, color=col, align="center")
        for j, line in enumerate(desc.split("\n")):
            text(c, "· " + line, sx + 3*mm, card_y2 + card_h2 - 17*mm - j*5*mm,
                 size=8, color=TEXT_GRAY)

    # ── 第3层：路由层 ─────────────────────────────────────────────────
    y3 = L[3]; h3 = L[2] - L[3]
    pad3 = 2.5*mm
    card_y3 = y3 + pad3
    card_h3 = h3 - 2*pad3

    draw_top_border_rect(c, CARD_LEFT + pad3, card_y3, CW - 2*pad3, card_h3, ACCENT_ORANGE)
    text(c, "🔀  Domain_Router  —  领域路由器", CARD_LEFT + pad3 + (CW - 2*pad3)/2,
         card_y3 + card_h3 - 6*mm, size=9, color=TEXT_WHITE, align="center")

    domains = ["⏰ 时间管理", "💰 财富规划", "🏥 健康规划", "👶 儿童教育", "📚 知识导师", "🔬 科研助手", "💼 专业工作"]
    dw = (CW - 4*pad3) / 7
    for i, d in enumerate(domains):
        dx = CARD_LEFT + 2*pad3 + i * dw
        draw_rounded_rect(c, dx, card_y3 + pad3, dw - 1.5*mm, card_h3 - 3*pad3 - 6*mm,
                          r=4, fill_color=colors.HexColor("#1e2a1a"),
                          stroke_color=ACCENT_ORANGE, stroke_width=0.5)
        text(c, d, dx + (dw - 1.5*mm)/2, card_y3 + pad3 + (card_h3 - 3*pad3 - 6*mm)/2 - 2,
             size=8, color=TEXT_LIGHT, align="center")

    text(c, "三层路由策略：关键词匹配  →  语义分析  →  上下文推断  |  支持多领域消息识别与标注",
         CARD_LEFT + pad3 + (CW - 2*pad3)/2, card_y3 + 2*mm, size=8, color=TEXT_GRAY, align="center")

    # ── 第4层：推理层 ─────────────────────────────────────────────────
    y4 = L[4]; h4 = L[3] - L[4]
    pad4 = 2*mm
    card_y4 = y4 + pad4
    card_h4 = h4 - 2*pad4

    # 推理层分为左中右三组
    inf_cards = [
        # (x_ratio, w_ratio, title, sub, items, color)
        (0, 0.28, "🧠  Model_Registry + Model_Selector", "模型注册表 · 智能选择器",
         ["Qwen2.5-VL-7B  ~5GB", "ERNIE-4.5-VL-28B  ~2GB", "Qwen2.5-Coder-7B  ~4.5GB",
          "用户自定义 GGUF 模型", "多维能力评分匹配算法"], ACCENT_BLUE),
        (0.29, 0.22, "🔌  LoRA_Adapter_Manager", "Multi-LoRA 热切换",
         ["7领域 × N模型 独立adapter", "毫秒级热切换", "50-85MB / adapter",
          "版本管理 · 回滚支持"], ACCENT_GREEN),
        (0.52, 0.22, "📖  RAG_Engine + CLIP", "检索增强生成",
         ["向量语义检索", "BM25 关键词检索", "RRF 重排序融合",
          "CLIP 跨模态嵌入 512维"], ACCENT_PURPLE),
        (0.75, 0.25, "⚡  Speculative_Decoder\n☁️  Cloud_API_Provider", "推测解码 · 混合云",
         ["0.5B draft → 2-3x加速", "Privacy_Filter PII脱敏",
          "Claude / GPT-4 / DeepSeek", "费用上限控制"], ACCENT_CYAN),
    ]
    for x_r, w_r, title, sub, items, col in inf_cards:
        ix = CARD_LEFT + pad4 + x_r * (CW - 2*pad4)
        iw = w_r * (CW - 2*pad4) - pad4
        draw_top_border_rect(c, ix, card_y4, iw, card_h4, col)
        # 多行标题处理
        lines = title.split("\n")
        for li, line in enumerate(lines):
            text(c, line, ix + iw/2, card_y4 + card_h4 - 6*mm - li*5*mm,
                 size=7.5, color=TEXT_WHITE, align="center")
        text(c, sub, ix + iw/2, card_y4 + card_h4 - 6*mm - len(lines)*5*mm - 1*mm,
             size=7.5, color=col, align="center")
        for j, item in enumerate(items):
            text(c, "▸ " + item, ix + 2.5*mm,
                 card_y4 + card_h4 - 6*mm - len(lines)*5*mm - 7*mm - j*4.5*mm,
                 size=7.5, color=TEXT_GRAY)


    # ── 第5层：业务层 ─────────────────────────────────────────────────
    y5 = L[5]; h5 = L[4] - L[5]
    pad5 = 2*mm
    card_y5 = y5 + pad5
    card_h5 = h5 - 2*pad5

    biz_cards = [
        ("🎯  Fine_Tuning_Engine", "QLoRA 微调引擎", ["8GB VRAM 微调7B", "增量微调几分钟", "质量验证后替换"], ACCENT_ORANGE),
        ("🔄  Model_Update_Manager", "模型更新管理", ["模型生命周期", "版本控制", "自动触发微调"], ACCENT_BLUE),
        ("💻  Resource_Manager", "智能资源调度", ["CPU/GPU 负载均衡", "内存管理", "并发控制"], ACCENT_GREEN),
        ("🎙️  STT / TTS Engine", "语音处理引擎", ["Whisper V3 Turbo", "99+ 语言识别", "本地语音合成"], ACCENT_CYAN),
        ("🔔  Proactive_Engine", "主动智能引擎", ["每日晨间简报", "任务/健康/财务预警", "通知偏好配置"], ACCENT_PURPLE),
        ("🔗  Cross_Domain_Analyzer", "跨领域分析器", ["财务↔健康关联", "工作↔睡眠关联", "月度洞察报告"], ACCENT_RED),
        ("📈  Evolution_Tracker", "进化追踪器", ["👍/👎 反馈驱动", "满意度趋势统计", "触发针对性微调"], ACCENT_ORANGE),
    ]
    bw = (CW - 2*pad5) / len(biz_cards)
    for i, (title, sub, items, col) in enumerate(biz_cards):
        bx = CARD_LEFT + pad5 + i * bw
        draw_top_border_rect(c, bx, card_y5, bw - 1.5*mm, card_h5, col)
        text(c, title, bx + (bw - 1.5*mm)/2, card_y5 + card_h5 - 5.5*mm,
             size=8, color=TEXT_WHITE, align="center")
        text(c, sub, bx + (bw - 1.5*mm)/2, card_y5 + card_h5 - 10*mm,
             size=7, color=col, align="center")
        for j, item in enumerate(items):
            text(c, "· " + item, bx + 1.5*mm,
                 card_y5 + card_h5 - 15*mm - j*4*mm, size=7, color=TEXT_GRAY)

    # ── 第6层：数据层 ─────────────────────────────────────────────────
    y6 = L[6]; h6 = L[5] - L[6]
    pad6 = 2*mm
    card_y6 = y6 + pad6
    card_h6 = h6 - 2*pad6

    data_cards = [
        (0, 0.38, "🗄️  Local_Data_Store", "本地数据存储  ·  AES-256-GCM 加密",
         ["会话历史  ·  健康数据  ·  财务数据  ·  审计日志  ·  用户偏好  ·  微调训练数据"], ACCENT_CYAN),
        (0.39, 0.32, "🔍  Vector_DB (ChromaDB)", "向量数据库",
         ["知识库向量索引  ·  CLIP 跨模态向量  ·  BM25 倒排索引"], ACCENT_BLUE),
        (0.72, 0.28, "📁  原始文件存储", "多模态文件  ·  加密存储",
         ["PDF · Markdown · HTML · 图片 · 音频  ·  本地加密文件系统"], ACCENT_GREEN),
    ]
    for x_r, w_r, title, sub, items, col in data_cards:
        dx = CARD_LEFT + pad6 + x_r * (CW - 2*pad6)
        dw = w_r * (CW - 2*pad6) - pad6
        draw_top_border_rect(c, dx, card_y6, dw, card_h6, col)
        text(c, title, dx + dw/2, card_y6 + card_h6 - 5.5*mm, size=8, color=TEXT_WHITE, align="center")
        text(c, sub, dx + dw/2, card_y6 + card_h6 - 10.5*mm, size=8, color=col, align="center")
        for j, item in enumerate(items):
            text(c, item, dx + dw/2, card_y6 + card_h6 - 16*mm - j*4.5*mm,
                 size=8, color=TEXT_GRAY, align="center")

    # ── 层间连接箭头 ──────────────────────────────────────────────────
    mid_x = CARD_LEFT + CW / 2
    arrow_color = colors.HexColor("#2ea043")
    for i in range(1, 6):
        ay = L[i]
        arrow(c, mid_x, ay + 1*mm, mid_x, ay - 1*mm, color=arrow_color, width=1.5)

    # HTTP API 标签
    text(c, "HTTP REST API", mid_x + 3*mm, L[1] - 1*mm, size=8, color=ACCENT_GREEN)

    # ── 图例 ──────────────────────────────────────────────────────────
    legend_x = W - 52*mm
    legend_y = BOT + 2*mm
    legend_items = [
        (ACCENT_GREEN,  "表现层 / 数据流"),
        (ACCENT_RED,    "安全层"),
        (ACCENT_ORANGE, "路由层 / 业务层"),
        (ACCENT_BLUE,   "推理层"),
        (ACCENT_PURPLE, "业务层"),
        (ACCENT_CYAN,   "数据层"),
    ]
    draw_rounded_rect(c, legend_x - 2*mm, legend_y - 1*mm, 46*mm, len(legend_items)*5*mm + 8*mm,
                      r=4, fill_color=colors.HexColor("#0f1923"),
                      stroke_color=colors.HexColor("#21262d"), stroke_width=0.5)
    text(c, "图例", legend_x + 21*mm, legend_y + len(legend_items)*5*mm + 4*mm,
         size=7, color=TEXT_GRAY, align="center")
    for i, (col, label) in enumerate(legend_items):
        ly = legend_y + (len(legend_items) - 1 - i) * 5*mm + 2*mm
        c.setFillColor(col)
        c.roundRect(legend_x, ly, 8*mm, 3.5*mm, 1.5, fill=1, stroke=0)
        text(c, label, legend_x + 10*mm, ly + 0.5*mm, size=8, color=TEXT_LIGHT)

    # ── 底部信息栏 ────────────────────────────────────────────────────
    c.setStrokeColor(colors.HexColor("#21262d"))
    c.setLineWidth(0.5)
    c.line(0, BOT - 1*mm, W, BOT - 1*mm)
    text(c, "DayDayUP 超级个人助理  ·  本地优先 · 隐私保护 · 开源免费", W/2, 5*mm,
         size=7, color=TEXT_GRAY, align="center")
    text(c, "TypeScript (Node.js) + C++ 双后端  ·  Ollama / DeepSeek / Claude / Qwen  ·  148 测试用例",
         W/2, 1.5*mm, size=7.5, color=colors.HexColor("#484f58"), align="center")

    c.save()
    print(f"✅ 架构图已生成: {OUTPUT}")

if __name__ == "__main__":
    generate()
