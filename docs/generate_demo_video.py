#!/usr/bin/env python3
"""
DayDayUP 超级个人助理 — 项目演示视频生成器
用 Pillow 逐帧绘制，ffmpeg 合成 MP4
分辨率: 1920x1080  帧率: 30fps  时长: ~44秒
"""

from PIL import Image, ImageDraw, ImageFont
import os, math, subprocess, shutil

# ── 配置 ──────────────────────────────────────────────────────────────
W, H = 1920, 1080
FPS  = 30
OUT_DIR   = "/tmp/ddp_frames"
OUT_VIDEO = "docs/demo-video.mp4"
os.makedirs(OUT_DIR, exist_ok=True)

# ── 颜色 ──────────────────────────────────────────────────────────────
BG        = (13, 17, 23)
BG_SIDE   = (1, 4, 9)
BG_CARD   = (22, 27, 34)
BG_CARD2  = (28, 33, 40)
BORDER    = (48, 54, 61)
ACCENT    = (232, 66, 10)
ACCENT2   = (255, 107, 53)
GREEN     = (16, 163, 127)
CYAN      = (6, 182, 212)
BLUE      = (99, 102, 241)
PURPLE    = (168, 85, 247)
AMBER     = (245, 158, 11)
TEXT      = (230, 237, 243)
TEXT2     = (139, 148, 158)
TEXT_DIM  = (72, 79, 88)
WHITE     = (255, 255, 255)

# ── 字体 ──────────────────────────────────────────────────────────────
FONT_PATHS = [
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/STHeiti Light.ttc",
]
def fnt(size):
    for fp in FONT_PATHS:
        if os.path.exists(fp):
            try: return ImageFont.truetype(fp, size)
            except: pass
    return ImageFont.load_default()

F = {s: fnt(s) for s in [14,15,16,17,18,20,22,24,26,28,32,36,42,48,56,64,72]}

# ── 工具函数 ──────────────────────────────────────────────────────────
def rr(draw, x, y, w, h, r=8, fill=None, outline=None, lw=1):
    if w <= 0 or h <= 0: return
    draw.rounded_rectangle([x, y, x+w, y+h], radius=r, fill=fill, outline=outline, width=lw)

def txt(draw, text, x, y, size=16, color=TEXT, anchor="la"):
    s = max(14, size)
    draw.text((x, y), text, font=F.get(s, F[16]), fill=color, anchor=anchor)

def blend(c1, c2, t):
    t = max(0.0, min(1.0, t))
    return tuple(int(c1[i] + (c2[i]-c1[i])*t) for i in range(3))

def ease_in_out(t):
    t = max(0.0, min(1.0, t))
    return t*t*(3-2*t)

def ease_out(t):
    t = max(0.0, min(1.0, t))
    return 1-(1-t)**3

# ── 龙虾 Logo 绘制（几何图形，不依赖 emoji）─────────────────────────
def draw_lobster(draw, cx, cy, size=60, glow=False):
    """
    用几何图形绘制龙虾 logo。
    cx, cy: 中心坐标；size: 整体半径（圆形背景）
    """
    s = size / 60.0  # 缩放因子，基准 size=60

    # 外圆背景
    r = int(size)
    draw.ellipse([cx-r, cy-r, cx+r, cy+r], fill=BG_CARD, outline=ACCENT, width=max(1, int(2*s)))

    # 发光效果（多层半透明圆）
    if glow:
        for gi in range(5, 0, -1):
            gr = r + gi*4
            alpha_col = blend(BG, ACCENT, 0.04*gi)
            draw.ellipse([cx-gr, cy-gr, cx+gr, cy+gr], outline=alpha_col, width=1)

    # 身体（多段椭圆，从上到下）
    body_segs = [
        (0, -28, 22, 14),   # 头胸甲
        (0, -12, 20, 12),
        (0,   2, 18, 11),
        (0,  14, 16, 10),
        (0,  24, 12,  9),
    ]
    for bx, by, bw, bh in body_segs:
        draw.ellipse([
            cx + int(bx*s) - int(bw*s),
            cy + int(by*s) - int(bh*s),
            cx + int(bx*s) + int(bw*s),
            cy + int(by*s) + int(bh*s),
        ], fill=ACCENT)

    # 尾扇（底部三角形）
    tail_pts = [
        (cx,            cy + int(36*s)),
        (cx - int(14*s), cy + int(28*s)),
        (cx + int(14*s), cy + int(28*s)),
    ]
    draw.polygon(tail_pts, fill=blend(ACCENT, (150,30,0), 0.4))

    # 左大螯
    claw_l = [
        (cx - int(18*s), cy - int(20*s)),
        (cx - int(36*s), cy - int(32*s)),
        (cx - int(44*s), cy - int(24*s)),
        (cx - int(38*s), cy - int(16*s)),
        (cx - int(28*s), cy - int(18*s)),
    ]
    draw.polygon(claw_l, fill=ACCENT2)
    # 右大螯
    claw_r = [
        (cx + int(18*s), cy - int(20*s)),
        (cx + int(36*s), cy - int(32*s)),
        (cx + int(44*s), cy - int(24*s)),
        (cx + int(38*s), cy - int(16*s)),
        (cx + int(28*s), cy - int(18*s)),
    ]
    draw.polygon(claw_r, fill=ACCENT2)

    # 步足（左右各3条）
    for i, (lx, ly, lx2, ly2) in enumerate([
        (cx-20, cy+0,  cx-38, cy+14),
        (cx-20, cy+10, cx-36, cy+26),
        (cx-18, cy+20, cx-32, cy+36),
    ]):
        draw.line([(int(lx*s/s), int(ly*s/s+cy-cy)), (int(lx2*s/s), int(ly2*s/s+cy-cy))],
                  fill=blend(ACCENT, (100,20,0), 0.3), width=max(1, int(2*s)))
    # 简化：直接用偏移
    leg_pairs = [
        (-20,  0, -38, 14),
        (-20, 10, -36, 26),
        (-18, 20, -32, 36),
    ]
    for lx1, ly1, lx2, ly2 in leg_pairs:
        draw.line([
            (cx + int(lx1*s), cy + int(ly1*s)),
            (cx + int(lx2*s), cy + int(ly2*s)),
        ], fill=blend(ACCENT, (80,15,0), 0.4), width=max(1, int(2*s)))
        draw.line([
            (cx - int(lx1*s), cy + int(ly1*s)),
            (cx - int(lx2*s), cy + int(ly2*s)),
        ], fill=blend(ACCENT, (80,15,0), 0.4), width=max(1, int(2*s)))

    # 触角（两条长线）
    draw.line([
        (cx - int(10*s), cy - int(30*s)),
        (cx - int(40*s), cy - int(55*s)),
    ], fill=ACCENT2, width=max(1, int(2*s)))
    draw.line([
        (cx + int(10*s), cy - int(30*s)),
        (cx + int(40*s), cy - int(55*s)),
    ], fill=ACCENT2, width=max(1, int(2*s)))

    # 眼睛（青色）
    eye_r = max(3, int(5*s))
    draw.ellipse([cx - int(12*s)-eye_r, cy - int(32*s)-eye_r,
                  cx - int(12*s)+eye_r, cy - int(32*s)+eye_r], fill=CYAN)
    draw.ellipse([cx + int(12*s)-eye_r, cy - int(32*s)-eye_r,
                  cx + int(12*s)+eye_r, cy - int(32*s)+eye_r], fill=CYAN)
    # 眼睛高光
    hl = max(1, int(2*s))
    draw.ellipse([cx - int(12*s)-hl, cy - int(34*s)-hl,
                  cx - int(12*s)+hl, cy - int(34*s)+hl], fill=WHITE)
    draw.ellipse([cx + int(12*s)-hl, cy - int(34*s)-hl,
                  cx + int(12*s)+hl, cy - int(34*s)+hl], fill=WHITE)


# ── 基础 UI ──────────────────────────────────────────────────────────
SIDEBAR_W = 240
LINE_H    = 30

NAV_ITEMS = [
    ("对话",),("任务",),("财务",),("健康",),
    ("知识库",),("系统",),("简报",),("洞察",),
    ("进化",),("审计",),("科研",),("知识",),("儿童",),
]
NAV_ICONS = ["💬","✅","💰","🏥","📚","⚙️","📋","🔗","📈","🔍","🔬","📖","👶"]

def draw_sidebar(draw, active_idx=0):
    draw.rectangle([0, 0, SIDEBAR_W, H], fill=BG_SIDE)
    draw.line([(SIDEBAR_W, 0), (SIDEBAR_W, H)], fill=BORDER, width=1)
    # 顶部光晕
    for i in range(8, 0, -1):
        r2 = i*20
        col = blend(BG_SIDE, ACCENT, 0.015*i)
        draw.ellipse([-r2, -r2, r2, r2], fill=col)
    # Logo 区（龙虾图形）
    rr(draw, 12, 12, SIDEBAR_W-24, 64, r=8, fill=BG_CARD, outline=BORDER, lw=1)
    draw_lobster(draw, 42, 44, size=24, glow=False)
    txt(draw, "DayDayUP", 74, 24, size=18, color=WHITE)
    txt(draw, "超级个人助理", 74, 48, size=14, color=TEXT2)
    rr(draw, SIDEBAR_W-58, 24, 42, 20, r=10,
       fill=blend(BG_CARD, ACCENT, 0.2), outline=ACCENT, lw=1)
    txt(draw, "v2.0", SIDEBAR_W-37, 34, size=14, color=ACCENT2, anchor="mm")
    # 新建对话
    rr(draw, 12, 86, SIDEBAR_W-24, 38, r=6, fill=BG_CARD, outline=BORDER, lw=1)
    txt(draw, "+ 新建对话", SIDEBAR_W//2, 105, size=15, color=TEXT2, anchor="mm")
    # 导航
    for i, (label,) in enumerate(NAV_ITEMS):
        ny = 136 + i*46
        icon = NAV_ICONS[i]
        if i == active_idx:
            rr(draw, 8, ny, SIDEBAR_W-16, 40, r=6,
               fill=blend(BG_CARD, ACCENT, 0.15), outline=ACCENT, lw=1)
            draw.rectangle([8, ny, 12, ny+40], fill=ACCENT)
            txt(draw, f"{icon} {label}", 24, ny+20, size=16, color=ACCENT2, anchor="lm")
        else:
            txt(draw, f"{icon} {label}", 24, ny+20, size=16, color=TEXT2, anchor="lm")

def draw_panel_header(draw, title, subtitle=""):
    draw.rectangle([SIDEBAR_W, 0, W, 64], fill=blend(BG_SIDE, BG, 0.5))
    draw.line([(SIDEBAR_W, 64), (W, 64)], fill=BORDER, width=1)
    for i in range(W-SIDEBAR_W):
        x = SIDEBAR_W+i
        t = math.sin(i/(W-SIDEBAR_W)*math.pi)
        col = blend(BG, ACCENT, 0.3*t)
        draw.line([(x, 64), (x, 65)], fill=col)
    txt(draw, title, SIDEBAR_W+28, 32, size=20, color=WHITE, anchor="lm")
    if subtitle:
        txt(draw, subtitle, SIDEBAR_W+28+len(title)*12+20, 32, size=15, color=TEXT2, anchor="lm")

def draw_grid_bg(draw):
    for x in range(SIDEBAR_W, W, 40):
        draw.line([(x, 0), (x, H)], fill=blend(BG, ACCENT, 0.015), width=1)
    for y in range(0, H, 40):
        draw.line([(SIDEBAR_W, y), (W, y)], fill=blend(BG, ACCENT, 0.015), width=1)

def base_frame(active_idx=0):
    img = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(img)
    draw_grid_bg(draw)
    draw_sidebar(draw, active_idx)
    return img, draw

frame_idx = [0]
def save_frame(img, count=1):
    for _ in range(count):
        img.save(f"{OUT_DIR}/frame_{frame_idx[0]:05d}.png")
        frame_idx[0] += 1

def frames_for(seconds):
    return int(seconds * FPS)


# ══════════════════════════════════════════════════════════════════════
# 场景定义
# ══════════════════════════════════════════════════════════════════════

def scene_intro():
    """片头 3秒 — 龙虾 logo 淡入"""
    total = frames_for(3)
    for f in range(total):
        t = f / total
        img = Image.new("RGB", (W, H), (0, 0, 0))
        draw = ImageDraw.Draw(img)
        # 背景光晕
        alpha = ease_out(min(t*2, 1))
        for i in range(14, 0, -1):
            r2 = i*55
            col = blend((0,0,0), ACCENT, 0.018*i*alpha)
            draw.ellipse([W//2-r2, H//2-r2, W//2+r2, H//2+r2], fill=col)
        # 龙虾 logo（几何绘制，带发光）
        logo_alpha = ease_out(max(0, t*3-0.2))
        if logo_alpha > 0:
            logo_y = int(H//2 - 100 - (1-logo_alpha)*40)
            draw_lobster(draw, W//2, logo_y, size=int(80*logo_alpha), glow=True)
        # 标题
        title_alpha = ease_out(max(0, t*3-0.55))
        if title_alpha > 0:
            txt(draw, "DayDayUP 超级个人助理", W//2, H//2+10,
                size=56, color=blend((0,0,0), WHITE, title_alpha), anchor="mm")
            txt(draw, "本地优先 · 隐私保护 · 七大领域智能助理", W//2, H//2+76,
                size=24, color=blend((0,0,0), TEXT2, title_alpha), anchor="mm")
        if t > 0.72:
            sub_alpha = ease_out((t-0.72)/0.28)
            txt(draw, "你的数据，只属于你", W//2, H//2+128,
                size=20, color=blend((0,0,0), ACCENT2, sub_alpha), anchor="mm")
        save_frame(img)


def scene_overview():
    """功能概览 4秒"""
    total = frames_for(4)
    domains = [
        ("⏰","时间管理","任务解析 · 优先级推理", ACCENT),
        ("💰","财富规划","收支记录 · 异常检测",   AMBER),
        ("🏥","健康规划","数据追踪 · AI建议",      GREEN),
        ("👶","儿童教育","适龄规划 · 进度评估",    CYAN),
        ("📚","知识导师","知识图谱·苏格拉底引导", BLUE),
        ("🔬","科研助手","论文搜索 · 图表生成", BLUE),
        ("💼","专业工作","文档分析 · 报告生成",    ACCENT2),
    ]
    card_w, card_h = 230, 148
    cols = 4
    for f in range(total):
        t = f / total
        img = Image.new("RGB", (W, H), BG)
        draw = ImageDraw.Draw(img)
        draw_grid_bg(draw)
        title_t = ease_out(min(t*4, 1))
        txt(draw, "七大智能领域，一站式覆盖", W//2, 80,
            size=40, color=blend(BG, WHITE, title_t), anchor="mm")
        txt(draw, "智能路由自动识别领域，无感切换专业模型", W//2, 128,
            size=20, color=blend(BG, TEXT2, title_t), anchor="mm")
        for i, (icon, name, desc, col) in enumerate(domains):
            card_t = ease_out(max(0, t*5 - i*0.4))
            if card_t <= 0: continue
            row, col_idx = i//cols, i%cols
            total_w = cols*card_w + (cols-1)*20
            start_x = (W - total_w)//2
            cx = start_x + col_idx*(card_w+20)
            cy = 168 + row*(card_h+20)
            cy_anim = int(cy + (1-card_t)*60)
            rr(draw, cx, cy_anim, card_w, card_h, r=12,
               fill=blend(BG_CARD, col, 0.08*card_t),
               outline=blend(BORDER, col, 0.5*card_t), lw=2)
            draw.rectangle([cx+14, cy_anim, cx+card_w-14, cy_anim+4], fill=col)
            txt(draw, icon, cx+card_w//2, cy_anim+38, size=28, anchor="mm")
            txt(draw, name, cx+card_w//2, cy_anim+82,
                size=18, color=blend(BG_CARD, WHITE, card_t), anchor="mm")
            txt(draw, desc, cx+card_w//2, cy_anim+112,
                size=14, color=blend(BG_CARD, TEXT2, card_t), anchor="mm")
        save_frame(img)


def scene_chat():
    """对话演示 12秒"""
    img_base, draw_base = base_frame(0)
    draw_panel_header(draw_base, "对话", "· 智能领域路由")
    draw_base.rectangle([SIDEBAR_W, 65, W, H-110], fill=BG)
    rr(draw_base, SIDEBAR_W+40, H-100, W-SIDEBAR_W-90, 68, r=14,
       fill=BG_CARD, outline=BORDER, lw=1)
    txt(draw_base, "Enter 发送 · Shift+Enter 换行",
        W//2, H-20, size=14, color=TEXT_DIM, anchor="mm")
    rr(draw_base, W-106, H-94, 52, 52, r=10, fill=ACCENT)
    txt(draw_base, "↑", W-80, H-68, size=22, color=WHITE, anchor="mm")

    MAX_BUBBLE_W = 700
    conversations = [
        ("user", ["帮我分析一下本月的财务状况，支出有点多"]),
        ("ai",   ["📊 财务分析报告",
                  "",
                  "本月支出概览：",
                  "  • 餐饮：¥2,340（↑18%）",
                  "  • 交通：¥680（正常）",
                  "  • 娱乐：¥1,200（↑35%）",
                  "",
                  "⚠️  娱乐支出超出历史均值 2.3σ，建议下月控制在 ¥800 以内"]),
        ("user", ["最近睡眠质量很差，有什么建议？"]),
        ("ai",   ["🏥 健康分析",
                  "",
                  "过去两周平均睡眠 5.8 小时，低于建议的 7-9 小时。",
                  "",
                  "跨领域关联：财务压力 ↔ 睡眠质量，工作积压 ↔ 入睡困难",
                  "",
                  "💡 建议：22:00 后避免查看财务数据，睡前 10 分钟冥想"]),
    ]
    total = frames_for(12)
    msg_timeline = [0.05, 0.28, 0.58, 0.75]

    for f in range(total):
        t = f / total
        img = img_base.copy()
        draw = ImageDraw.Draw(img)
        cy = 88
        for i, (role, lines) in enumerate(conversations):
            if t < msg_timeline[i]: break
            all_text = "\n".join(lines)
            if i == len(conversations)-1 and t < msg_timeline[i]+0.06:
                char_t = (t - msg_timeline[i]) / 0.06
                chars = max(1, int(len(all_text)*char_t))
                display_lines = all_text[:chars].split("\n")
            else:
                display_lines = lines

            if role == "user":
                bh = len(display_lines)*LINE_H + 24
                bh = max(bh, 52)
                bx = W - 60 - MAX_BUBBLE_W
                if cy + bh > H - 120: break
                rr(draw, bx, cy, MAX_BUBBLE_W, bh, r=16,
                   fill=blend(BG_CARD, ACCENT, 0.65))
                for li, line in enumerate(display_lines):
                    txt(draw, line, bx+18, cy+12+li*LINE_H, size=16, color=WHITE)
                cy += bh + 20
            else:
                # 头像（龙虾图形）
                draw_lobster(draw, SIDEBAR_W+43, cy+17, size=18)
                rr(draw, SIDEBAR_W+66, cy+4, 100, 24, r=12,
                   fill=blend(BG_CARD, GREEN, 0.2), outline=GREEN, lw=1)
                txt(draw, "财务 · 健康", SIDEBAR_W+116, cy+16, size=14, color=GREEN, anchor="mm")
                cy += 40
                bh = len(display_lines)*LINE_H + 24
                bh = max(bh, 52)
                if cy + bh > H - 120: break
                rr(draw, SIDEBAR_W+28, cy, MAX_BUBBLE_W, bh, r=12,
                   fill=BG_CARD, outline=BORDER, lw=1)
                for li, line in enumerate(display_lines):
                    col = ACCENT2 if line.startswith("📊") or line.startswith("🏥") else \
                          AMBER   if line.startswith("⚠️") else \
                          GREEN   if line.startswith("💡") else \
                          TEXT2   if line == "" else TEXT
                    txt(draw, line, SIDEBAR_W+44, cy+12+li*LINE_H, size=16, color=col)
                cy += bh + 20

        if t < 0.05 or (0.58 <= t < 0.75):
            if int(t*4) % 2 == 0:
                draw.rectangle([SIDEBAR_W+44, cy-4, SIDEBAR_W+46, cy+18], fill=ACCENT)
        if t < 0.05:
            query = "帮我分析一下本月的财务状况，支出有点多"
            chars = int(len(query)*(t/0.05))
            txt(draw, query[:chars], SIDEBAR_W+56, H-72, size=16, color=TEXT)
            if int(t*20) % 2 == 0:
                cx2 = SIDEBAR_W+56 + chars*9
                draw.rectangle([cx2, H-74, cx2+2, H-52], fill=ACCENT)
        save_frame(img)


def scene_features():
    """功能展示 10秒"""
    panels = [
        (1, "任务管理", [
            ("紧急", "明天下午3点产品评审会议",  ACCENT),
            ("重要", "完成 Q1 财务报告",          AMBER),
            ("普通", "更新项目文档",               TEXT_DIM),
            ("普通", "回复邮件",                   TEXT_DIM),
        ]),
        (2, "财务管理", None),
        (3, "健康管理", None),
        (4, "知识库",   None),
    ]
    total = frames_for(10)
    for f in range(total):
        t = f / total
        panel_idx = min(int(t * len(panels)), len(panels)-1)
        panel_t   = (t * len(panels)) - panel_idx
        nav_idx, title, items = panels[panel_idx]
        img, draw = base_frame(nav_idx)
        draw_panel_header(draw, title)
        slide_t  = ease_out(min(panel_t*6, 1))
        offset_x = int((1-slide_t)*80)
        PX = SIDEBAR_W + 28 + offset_x
        PW = W - SIDEBAR_W - 56

        if nav_idx == 1:
            rr(draw, PX, 80, PW-70, 48, r=8, fill=BG_CARD, outline=BORDER, lw=1)
            txt(draw, "添加任务，例如：明天下午3点开会 紧急",
                PX+16, 104, size=16, color=TEXT_DIM, anchor="lm")
            rr(draw, PX+PW-64, 80, 60, 48, r=8, fill=ACCENT)
            txt(draw, "添加", PX+PW-34, 104, size=16, color=WHITE, anchor="mm")
            rr(draw, PX, 140, PW, 56, r=8,
               fill=blend(BG_CARD, GREEN, 0.08), outline=blend(BORDER, GREEN, 0.4), lw=1)
            txt(draw, "🤖 AI建议：建议优先处理产品评审会议，预留2小时准备材料",
                PX+16, 168, size=16, color=GREEN, anchor="lm")
            if items:
                for i, (priority, task, col) in enumerate(items):
                    item_t = ease_out(max(0, panel_t*8 - i*0.8))
                    if item_t <= 0: continue
                    iy = 212 + i*72 + int((1-item_t)*30)
                    rr(draw, PX, iy, PW, 58, r=8, fill=BG_CARD, outline=BORDER, lw=1)
                    rr(draw, PX+14, iy+17, 52, 24, r=12,
                       fill=blend(BG_CARD, col, 0.25), outline=col, lw=1)
                    txt(draw, priority, PX+40, iy+29, size=14, color=col, anchor="mm")
                    txt(draw, task, PX+80, iy+29, size=17, color=TEXT, anchor="lm")

        elif nav_idx == 2:
            stats = [("本月支出","¥8,420",ACCENT),("本月收入","¥18,000",GREEN),
                     ("净结余","¥9,580",CYAN),("异常检测","2 项",AMBER)]
            sw = (PW - 3*20) // 4
            for i, (label, val, col) in enumerate(stats):
                sx = PX + i*(sw+20)
                rr(draw, sx, 80, sw, 100, r=10, fill=BG_CARD, outline=BORDER, lw=1)
                draw.rectangle([sx+14, 80, sx+sw-14, 84], fill=col)
                txt(draw, label, sx+sw//2, 108, size=15, color=TEXT2, anchor="mm")
                txt(draw, val,   sx+sw//2, 148, size=26, color=col,   anchor="mm")
            categories = [("餐饮",2340,0.56),("交通",680,0.16),
                          ("娱乐",1200,0.29),("购物",1800,0.43),("其他",400,0.10)]
            txt(draw, "支出分类", PX, 200, size=16, color=TEXT2)
            for i, (cat, amt, ratio) in enumerate(categories):
                by = 228 + i*52
                txt(draw, cat, PX, by+14, size=16, color=TEXT)
                bar_w = int((PW-180)*ratio*slide_t)
                rr(draw, PX+80, by+4, max(bar_w,4), 28, r=4,
                   fill=blend(BG_CARD, ACCENT, 0.6+ratio*0.4))
                txt(draw, f"¥{amt:,}", PX+90+bar_w, by+18, size=15, color=TEXT2, anchor="lm")

        elif nav_idx == 3:
            metrics = [("体重","68.5 kg",GREEN),("睡眠","5.8 h",AMBER),("血压","118/76",CYAN)]
            mw = (PW - 2*20) // 3
            for i, (label, val, col) in enumerate(metrics):
                mx = PX + i*(mw+20)
                rr(draw, mx, 80, mw, 110, r=10, fill=BG_CARD, outline=BORDER, lw=1)
                draw.rectangle([mx+14, 80, mx+mw-14, 84], fill=col)
                txt(draw, label, mx+mw//2, 112, size=16, color=TEXT2, anchor="mm")
                txt(draw, val,   mx+mw//2, 154, size=28, color=col,   anchor="mm")
            rr(draw, PX, 210, PW, 88, r=8,
               fill=blend(BG_CARD, GREEN, 0.08), outline=blend(BORDER, GREEN, 0.4), lw=1)
            txt(draw, "🤖 健康洞察：睡眠不足可能与本月财务压力相关（跨领域分析）",
                PX+16, 238, size=16, color=GREEN, anchor="lm")
            txt(draw, "建议：22:00 后避免查看财务数据，睡前进行 10 分钟冥想",
                PX+16, 272, size=16, color=TEXT2, anchor="lm")

        elif nav_idx == 4:
            kbs = [("📁 工作文档","12 条","上次更新 2小时前",BLUE),
                   ("📁 学习笔记","34 条","上次更新 1天前",PURPLE),
                   ("📁 健康记录","8 条","上次更新 3天前",GREEN)]
            for i, (name, count, time, col) in enumerate(kbs):
                ky = 80 + i*88
                rr(draw, PX, ky, PW, 72, r=10, fill=BG_CARD, outline=BORDER, lw=1)
                draw.rectangle([PX, ky, PX+5, ky+72], fill=col)
                txt(draw, name,  PX+22, ky+22, size=18, color=WHITE)
                txt(draw, count, PX+22, ky+50, size=15, color=col)
                txt(draw, time,  W-80,  ky+36, size=14, color=TEXT_DIM, anchor="rm")
            rr(draw, PX, 80+3*88+8, PW, 52, r=8,
               fill=BG_CARD, outline=blend(BORDER, BLUE, 0.5), lw=1)
            txt(draw, "🔍 语义搜索知识库…",
                PX+20, 80+3*88+34, size=16, color=TEXT_DIM, anchor="lm")

        save_frame(img)


def scene_research():
    """科研助手面板 5秒"""
    total = frames_for(5)
    # 模拟论文搜索结果
    papers = [
        ("Attention Is All You Need",
         "Vaswani et al. · NeurIPS 2017 · 引用 120,000+",
         "提出 Transformer 架构，奠定现代 NLP 基础",
         BLUE),
        ("BERT: Pre-training of Deep Bidirectional Transformers",
         "Devlin et al. · NAACL 2019 · 引用 80,000+",
         "双向预训练语言模型，刷新多项 NLP 基准",
         PURPLE),
        ("GPT-4 Technical Report",
         "OpenAI · 2023 · 引用 15,000+",
         "大规模多模态语言模型，展示涌现能力",
         CYAN),
    ]
    # AgentSkills 列表
    skills = [
        ("bash_exec",    "执行 Shell 命令",   ACCENT),
        ("web_search",   "网络搜索",           BLUE),
        ("file_read",    "读取文件",           GREEN),
        ("python_exec",  "运行 Python 代码",  AMBER),
        ("arxiv_search", "arXiv 论文搜索",    PURPLE),
    ]

    for f in range(total):
        t = f / total
        img, draw = base_frame(10)   # 科研 = 第10项（0-indexed）
        draw_panel_header(draw, "🔬 科研助手", "· Semantic Scholar · arXiv · PaperBanana")

        slide_t  = ease_out(min(t*5, 1))
        offset_x = int((1-slide_t)*80)
        PX = SIDEBAR_W + 28 + offset_x
        PW = W - SIDEBAR_W - 56

        # ── 左半区：论文搜索 ──────────────────────────────────────────
        LEFT_W = int(PW * 0.58)

        # 搜索框
        rr(draw, PX, 80, LEFT_W-60, 48, r=8, fill=BG_CARD, outline=BORDER, lw=1)
        txt(draw, "transformer attention mechanism", PX+16, 104,
            size=16, color=TEXT, anchor="lm")
        rr(draw, PX+LEFT_W-54, 80, 50, 48, r=8, fill=ACCENT)
        txt(draw, "搜索", PX+LEFT_W-29, 104, size=16, color=WHITE, anchor="mm")

        # 来源选择标签
        for si, (src, scol) in enumerate([("Semantic Scholar", BLUE), ("arXiv", CYAN)]):
            sx = PX + si*180
            rr(draw, sx, 140, 168, 30, r=15,
               fill=blend(BG_CARD, scol, 0.2 if si==0 else 0.05),
               outline=scol if si==0 else BORDER, lw=1)
            txt(draw, src, sx+84, 155, size=14,
                color=scol if si==0 else TEXT2, anchor="mm")

        # 论文结果卡片
        txt(draw, "搜索结果", PX, 186, size=15, color=TEXT_DIM)
        for i, (title, meta, abstract, col) in enumerate(papers):
            paper_t = ease_out(max(0, t*6 - i*0.7))
            if paper_t <= 0: continue
            py = 210 + i*130 + int((1-paper_t)*40)
            if py + 118 > H - 20: break
            rr(draw, PX, py, LEFT_W, 118, r=10,
               fill=blend(BG_CARD, col, 0.06), outline=blend(BORDER, col, 0.4), lw=1)
            draw.rectangle([PX, py+8, PX+5, py+110], fill=col)
            txt(draw, title,    PX+18, py+18, size=17, color=WHITE)
            txt(draw, meta,     PX+18, py+46, size=14, color=col)
            txt(draw, abstract, PX+18, py+74, size=14, color=TEXT2)
            # 引用/参考按钮
            rr(draw, PX+LEFT_W-180, py+86, 78, 24, r=12,
               fill=blend(BG_CARD, col, 0.15), outline=col, lw=1)
            txt(draw, "引用该文", PX+LEFT_W-141, py+98, size=13, color=col, anchor="mm")
            rr(draw, PX+LEFT_W-94, py+86, 82, 24, r=12,
               fill=blend(BG_CARD, col, 0.15), outline=col, lw=1)
            txt(draw, "参考文献", PX+LEFT_W-53, py+98, size=13, color=col, anchor="mm")

        # ── 右半区：PaperBanana + AgentSkills ────────────────────────
        RX = PX + LEFT_W + 24
        RW = PW - LEFT_W - 24

        # PaperBanana 图表生成
        rr(draw, RX, 80, RW, 200, r=10, fill=BG_CARD, outline=BORDER, lw=1)
        draw.rectangle([RX+14, 80, RX+RW-14, 84], fill=PURPLE)
        txt(draw, "学术图表生成", RX+16, 100, size=17, color=WHITE)
        txt(draw, "PaperBanana 多智能体", RX+16, 124, size=14, color=PURPLE)

        # 方法描述输入框
        rr(draw, RX+12, 148, RW-24, 56, r=6,
           fill=BG_CARD2, outline=blend(BORDER, PURPLE, 0.3), lw=1)
        desc_lines = [
            "We propose a transformer-based encoder-",
            "decoder with sparse attention routing...",
        ]
        for li, dl in enumerate(desc_lines):
            txt(draw, dl, RX+22, 158+li*22, size=14, color=TEXT2)

        # 生成按钮
        pb_t = ease_out(max(0, t*4-0.5))
        rr(draw, RX+12, 214, RW-24, 40, r=8,
           fill=blend(BG_CARD, PURPLE, 0.5*pb_t), outline=PURPLE, lw=1)
        txt(draw, "生成图表", RX+RW//2, 234, size=16,
            color=blend(TEXT_DIM, WHITE, pb_t), anchor="mm")

        # 生成结果预览（简化示意图）
        if t > 0.55:
            res_t = ease_out((t-0.55)/0.45)
            rr(draw, RX+12, 264, RW-24, 80, r=8,
               fill=blend(BG_CARD, PURPLE, 0.1*res_t), outline=blend(BORDER, PURPLE, 0.5*res_t), lw=1)
            # 简化架构图示意（方框+箭头）
            bw, bh = 60, 24
            boxes = [(RX+30, 278), (RX+110, 278), (RX+190, 278), (RX+110, 310)]
            box_labels = ["Input", "Encoder", "Decoder", "Output"]
            box_cols   = [CYAN, BLUE, PURPLE, GREEN]
            for (bx, by), bl, bc in zip(boxes, box_labels, box_cols):
                rr(draw, bx, by, bw, bh, r=4,
                   fill=blend(BG_CARD2, bc, 0.3*res_t), outline=bc, lw=1)
                txt(draw, bl, bx+bw//2, by+bh//2, size=14,
                    color=blend(TEXT_DIM, WHITE, res_t), anchor="mm")
            # 箭头
            for (x1,y1),(x2,y2) in [
                (boxes[0], boxes[1]), (boxes[1], boxes[2]), (boxes[1], boxes[3])
            ]:
                ax1, ay1 = x1+bw, y1+bh//2
                ax2, ay2 = x2,    y2+bh//2
                draw.line([(ax1,ay1),(ax2,ay2)], fill=blend(BORDER, CYAN, 0.5*res_t), width=2)
                draw.polygon([(ax2,ay2-4),(ax2,ay2+4),(ax2+8,ay2)],
                             fill=blend(BORDER, CYAN, 0.5*res_t))

        # AgentSkills
        rr(draw, RX, 356, RW, 30, r=0, fill=BG)
        txt(draw, "AgentSkills", RX, 360, size=16, color=TEXT_DIM)
        for i, (skill_name, skill_desc, col) in enumerate(skills):
            sk_t = ease_out(max(0, t*7 - i*0.5))
            if sk_t <= 0: continue
            sy = 392 + i*58
            if sy + 46 > H - 20: break
            rr(draw, RX, sy, RW, 46, r=8,
               fill=blend(BG_CARD, col, 0.07), outline=blend(BORDER, col, 0.35), lw=1)
            draw.rectangle([RX, sy+6, RX+4, sy+40], fill=col)
            txt(draw, skill_name, RX+16, sy+14, size=15, color=col)
            txt(draw, skill_desc, RX+16, sy+34, size=14, color=TEXT2)
            rr(draw, RX+RW-60, sy+11, 48, 24, r=12,
               fill=blend(BG_CARD, col, 0.2), outline=col, lw=1)
            txt(draw, "执行", RX+RW-36, sy+23, size=14, color=col, anchor="mm")

        save_frame(img)


def scene_tutor():
    """知识导师面板 5秒"""
    total = frames_for(5)
    steps = [
        ("📌 题目", "已知 f(x) = x² + 2x - 3，求 f(x) 的零点", ACCENT),
        ("💡 引导", "你能想到什么方法来找到让 f(x)=0 的 x 值？", BLUE),
        ("🔍 分析", "尝试因式分解：f(x) = (x+3)(x-1)，令每个因子为零", CYAN),
        ("✅ 结论", "零点为 x = -3 和 x = 1，验证：f(-3)=0 ✓  f(1)=0 ✓", GREEN),
    ]
    weak_points = [
        ("二次方程", 72, AMBER),
        ("因式分解", 58, ACCENT),
        ("函数图像", 85, GREEN),
        ("导数应用", 45, ACCENT),
    ]
    for f in range(total):
        t = f / total
        img, draw = base_frame(11)  # 知识 = 第11项（0-indexed）
        draw_panel_header(draw, "📖 知识导师", "· OpenMagic 知识图谱 · 苏格拉底式引导")
        slide_t = ease_out(min(t * 5, 1))
        offset_x = int((1 - slide_t) * 80)
        PX = SIDEBAR_W + 28 + offset_x
        PW = W - SIDEBAR_W - 56
        LEFT_W = int(PW * 0.62)
        # 解题引导区
        rr(draw, PX, 80, LEFT_W, 36, r=8, fill=BG_CARD, outline=BORDER, lw=1)
        txt(draw, "请输入题目或知识点…", PX + 16, 98, size=16, color=TEXT_DIM, anchor="lm")
        rr(draw, PX + LEFT_W - 54, 80, 50, 36, r=8, fill=ACCENT)
        txt(draw, "提问", PX + LEFT_W - 29, 98, size=15, color=WHITE, anchor="mm")
        txt(draw, "解题引导", PX, 130, size=15, color=TEXT_DIM)
        for i, (label, content, col) in enumerate(steps):
            step_t = ease_out(max(0, t * 6 - i * 0.8))
            if step_t <= 0:
                continue
            sy = 158 + i * 96 + int((1 - step_t) * 40)
            if sy + 80 > H - 20:
                break
            rr(draw, PX, sy, LEFT_W, 80, r=10,
               fill=blend(BG_CARD, col, 0.08), outline=blend(BORDER, col, 0.4), lw=1)
            draw.rectangle([PX, sy + 8, PX + 5, sy + 72], fill=col)
            txt(draw, label, PX + 18, sy + 20, size=15, color=col)
            # 打字机效果（最后一步）
            if i == len(steps) - 1 and t < 0.9:
                chars = max(1, int(len(content) * min(step_t * 2, 1)))
                display = content[:chars]
            else:
                display = content
            txt(draw, display, PX + 18, sy + 48, size=15, color=TEXT)
        # 右侧：薄弱点分析
        RX = PX + LEFT_W + 24
        RW = PW - LEFT_W - 24
        rr(draw, RX, 80, RW, 30, r=0, fill=BG)
        txt(draw, "薄弱点分析", RX, 84, size=16, color=TEXT_DIM)
        for i, (topic, score, col) in enumerate(weak_points):
            wt = ease_out(max(0, t * 5 - i * 0.5))
            if wt <= 0:
                continue
            wy = 118 + i * 72
            rr(draw, RX, wy, RW, 58, r=8, fill=BG_CARD, outline=BORDER, lw=1)
            txt(draw, topic, RX + 14, wy + 16, size=15, color=TEXT)
            bar_w = int((RW - 28) * (score / 100) * wt)
            rr(draw, RX + 14, wy + 36, RW - 28, 12, r=6, fill=blend(BG_CARD2, BORDER, 0.5))
            rr(draw, RX + 14, wy + 36, max(bar_w, 4), 12, r=6, fill=col)
            txt(draw, f"{score}%", RX + RW - 14, wy + 16, size=14, color=col, anchor="rm")
        # 学习计划提示
        if t > 0.6:
            plan_t = ease_out((t - 0.6) / 0.4)
            plan_y = 118 + len(weak_points) * 72 + 12
            rr(draw, RX, plan_y, RW, 72, r=8,
               fill=blend(BG_CARD, BLUE, 0.1 * plan_t),
               outline=blend(BORDER, BLUE, 0.4 * plan_t), lw=1)
            txt(draw, "📅 个性化学习计划", RX + 14, plan_y + 18, size=15, color=BLUE)
            txt(draw, "今日重点：因式分解 · 间隔重复复习", RX + 14, plan_y + 44, size=14, color=TEXT2)
        save_frame(img)


def scene_child():
    """儿童教育面板 5秒"""
    total = frames_for(5)
    # Gardner 8维度多元智能
    intelligences = [
        ("语言", 78, BLUE),
        ("逻辑", 65, CYAN),
        ("空间", 82, PURPLE),
        ("音乐", 55, AMBER),
        ("运动", 70, GREEN),
        ("自然", 88, GREEN),
        ("人际", 60, ACCENT),
        ("内省", 72, ACCENT2),
    ]
    milestones = [
        ("✅ 认识 100 个汉字", "已完成", GREEN),
        ("✅ 能数到 100", "已完成", GREEN),
        ("🔄 学会系鞋带", "进行中", AMBER),
        ("⏳ 独立阅读绘本", "待开始", TEXT_DIM),
    ]
    for f in range(total):
        t = f / total
        img, draw = base_frame(12)  # 儿童 = 第12项（0-indexed）
        draw_panel_header(draw, "👶 儿童教育", "· Gardner 多元智能 · 发展里程碑")
        slide_t = ease_out(min(t * 5, 1))
        offset_x = int((1 - slide_t) * 80)
        PX = SIDEBAR_W + 28 + offset_x
        PW = W - SIDEBAR_W - 56
        LEFT_W = int(PW * 0.55)
        # 多元智能雷达图（简化为条形图）
        txt(draw, "多元智能评估（Gardner 8维度）", PX, 84, size=16, color=TEXT_DIM)
        bar_area_h = 320
        bh = (bar_area_h - len(intelligences) * 4) // len(intelligences)
        for i, (name, score, col) in enumerate(intelligences):
            it = ease_out(max(0, t * 6 - i * 0.4))
            if it <= 0:
                continue
            iy = 112 + i * (bh + 4)
            txt(draw, name, PX, iy + bh // 2, size=14, color=TEXT2, anchor="lm")
            bar_x = PX + 60
            bar_w_total = LEFT_W - 100
            rr(draw, bar_x, iy + 4, bar_w_total, bh - 8, r=4,
               fill=blend(BG_CARD2, BORDER, 0.5))
            filled_w = int(bar_w_total * (score / 100) * it)
            rr(draw, bar_x, iy + 4, max(filled_w, 4), bh - 8, r=4, fill=col)
            txt(draw, f"{score}", bar_x + bar_w_total + 8, iy + bh // 2,
                size=13, color=col, anchor="lm")
        # AI 教育建议
        if t > 0.5:
            adv_t = ease_out((t - 0.5) / 0.5)
            adv_y = 112 + len(intelligences) * (bh + 4) + 12
            rr(draw, PX, adv_y, LEFT_W, 72, r=8,
               fill=blend(BG_CARD, GREEN, 0.08 * adv_t),
               outline=blend(BORDER, GREEN, 0.4 * adv_t), lw=1)
            txt(draw, "🤖 AI 教育建议", PX + 14, adv_y + 18, size=15, color=GREEN)
            txt(draw, "自然智能突出，建议增加户外探索活动", PX + 14, adv_y + 44, size=14, color=TEXT2)
        # 右侧：发展里程碑
        RX = PX + LEFT_W + 24
        RW = PW - LEFT_W - 24
        txt(draw, "发展里程碑", RX, 84, size=16, color=TEXT_DIM)
        for i, (milestone, status, col) in enumerate(milestones):
            mt = ease_out(max(0, t * 5 - i * 0.6))
            if mt <= 0:
                continue
            my = 112 + i * 80
            rr(draw, RX, my, RW, 64, r=8,
               fill=blend(BG_CARD, col, 0.07 * mt),
               outline=blend(BORDER, col, 0.35 * mt), lw=1)
            txt(draw, milestone, RX + 14, my + 20, size=15, color=TEXT)
            rr(draw, RX + 14, my + 38, 72, 18, r=9,
               fill=blend(BG_CARD2, col, 0.3 * mt), outline=col, lw=1)
            txt(draw, status, RX + 50, my + 47, size=13, color=col, anchor="mm")
        # 活动推荐
        if t > 0.65:
            act_t = ease_out((t - 0.65) / 0.35)
            act_y = 112 + len(milestones) * 80 + 12
            rr(draw, RX, act_y, RW, 88, r=8,
               fill=blend(BG_CARD, CYAN, 0.08 * act_t),
               outline=blend(BORDER, CYAN, 0.4 * act_t), lw=1)
            txt(draw, "🎯 本周推荐活动", RX + 14, act_y + 18, size=15, color=CYAN)
            activities = ["🌿 自然观察日记", "🎨 创意绘画", "📖 亲子阅读"]
            for ai, act in enumerate(activities):
                txt(draw, act, RX + 14, act_y + 40 + ai * 18, size=13, color=TEXT2)
        save_frame(img)


def scene_arch():
    """系统架构 6秒"""
    total = frames_for(6)
    layers = [
        ("表现层",  "Web UI · CLI · 11个功能面板",                              ACCENT2),
        ("安全层",  "Content_Safety_Guard · Ethical_Policy · Audit_Logger",     ACCENT),
        ("路由层",  "Domain_Router · 七领域智能路由 · 多领域标注",               AMBER),
        ("推理层",  "Model_Registry · LoRA_Adapter · RAG_Engine · Speculative_Decoder", BLUE),
        ("业务层",  "Fine_Tuning · Proactive_Engine · Cross_Domain_Analyzer",   PURPLE),
        ("数据层",  "Local_Data_Store (AES-256-GCM) · Vector_DB · 原始文件",    CYAN),
    ]
    LH = 108
    LW = W - 200
    LX = 100
    for f in range(total):
        t = f / total
        img = Image.new("RGB", (W, H), BG)
        draw = ImageDraw.Draw(img)
        draw_grid_bg(draw)
        txt(draw, "六层系统架构", W//2, 52, size=36, color=WHITE, anchor="mm")
        txt(draw, "本地优先 · 隐私保护 · 高性能推理", W//2, 94, size=20, color=TEXT2, anchor="mm")
        for i, (name, desc, col) in enumerate(layers):
            layer_t = ease_out(max(0, t*8 - i*0.6))
            if layer_t <= 0: continue
            ly = 118 + i*(LH+8)
            rr(draw, LX, ly, int(LW*layer_t), LH, r=10,
               fill=blend(BG_CARD, col, 0.08), outline=blend(BORDER, col, 0.4*layer_t), lw=2)
            draw.rectangle([LX, ly+10, LX+6, ly+LH-10], fill=col)
            txt(draw, name, LX+26, ly+LH//2-8, size=20, color=col,   anchor="lm")
            txt(draw, desc, LX+120, ly+LH//2-8, size=16, color=TEXT2, anchor="lm")
            if i < len(layers)-1 and layer_t > 0.8:
                arrow_t = (layer_t-0.8)/0.2
                ay = ly+LH+4
                draw.polygon([(W//2-10, ay), (W//2+10, ay), (W//2, ay+10)],
                             fill=blend(BORDER, col, 0.5*arrow_t))
        if t > 0.7:
            perf_t = ease_out((t-0.7)/0.3)
            metrics = [("2-3x","推测解码加速",ACCENT),("50-75%","量化内存节省",GREEN),
                       ("毫秒级","LoRA热切换",CYAN),("148","测试用例",AMBER)]
            mw = 200
            total_mw = len(metrics)*mw + (len(metrics)-1)*20
            mx0 = (W-total_mw)//2
            for i, (val, label, col) in enumerate(metrics):
                mx = mx0 + i*(mw+20)
                my = H - 130
                rr(draw, mx, my, mw, 90, r=10,
                   fill=blend(BG_CARD, col, 0.1*perf_t),
                   outline=blend(BORDER, col, 0.5*perf_t), lw=1)
                txt(draw, val,   mx+mw//2, my+32, size=28, color=col,  anchor="mm")
                txt(draw, label, mx+mw//2, my+66, size=15, color=TEXT2, anchor="mm")
        save_frame(img)


def scene_outro():
    """片尾 4秒 — 龙虾 logo 居中"""
    total = frames_for(4)
    for f in range(total):
        t = f / total
        img = Image.new("RGB", (W, H), (0, 0, 0))
        draw = ImageDraw.Draw(img)
        for i in range(12, 0, -1):
            r2 = i*60
            col = blend((0,0,0), ACCENT, 0.018*i)
            draw.ellipse([W//2-r2, H//2-r2, W//2+r2, H//2+r2], fill=col)
        fade_t = ease_in_out(min(t*2, 1)) * (1 - ease_in_out(max(0, t*2-1)))
        # 龙虾 logo（几何绘制）
        logo_size = int(80 * ease_out(min(t*3, 1)))
        if logo_size > 10:
            draw_lobster(draw, W//2, H//2-80, size=logo_size, glow=True)
        txt(draw, "DayDayUP 超级个人助理", W//2, H//2+20,
            size=48, color=blend((0,0,0), WHITE, fade_t), anchor="mm")
        txt(draw, "本地优先 · 隐私保护 · 开源免费", W//2, H//2+80,
            size=22, color=blend((0,0,0), TEXT2, fade_t), anchor="mm")
        tags = ["🔒 AES-256-GCM 加密","⚡ 无限制 Token","🧠 自动微调进化","🌐 Web + CLI 双入口"]
        for i, tag in enumerate(tags):
            tag_t = ease_out(max(0, t*4-0.5-i*0.2))
            tx = W//2 + (i-1.5)*240
            ty = H//2+130
            rr(draw, int(tx-100), ty, 200, 40, r=20,
               fill=blend((0,0,0), blend(BG_CARD, ACCENT, 0.2), tag_t),
               outline=blend((0,0,0), ACCENT, 0.5*tag_t), lw=1)
            txt(draw, tag, tx, ty+20, size=16,
                color=blend((0,0,0), TEXT, tag_t), anchor="mm")
        save_frame(img)


# ══════════════════════════════════════════════════════════════════════
# 主程序
# ══════════════════════════════════════════════════════════════════════
def main():
    print("🎬 开始生成演示视频帧...")
    scenes = [
        ("片头 (3s)",       scene_intro),
        ("功能概览 (4s)",   scene_overview),
        ("对话演示 (12s)",  scene_chat),
        ("功能展示 (10s)",  scene_features),
        ("科研助手 (5s)",   scene_research),
        ("知识导师 (5s)",   scene_tutor),
        ("儿童教育 (5s)",   scene_child),
        ("系统架构 (6s)",   scene_arch),
        ("片尾 (4s)",       scene_outro),
    ]
    for name, fn in scenes:
        print(f"  场景: {name}")
        fn()
        print(f"  已生成 {frame_idx[0]} 帧")

    print(f"\n  总计 {frame_idx[0]} 帧 ({frame_idx[0]/FPS:.1f}秒)")
    print("\n🎞️  合成 MP4 视频...")
    cmd = [
        "ffmpeg", "-y",
        "-framerate", str(FPS),
        "-i", f"{OUT_DIR}/frame_%05d.png",
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "18",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        OUT_VIDEO
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode == 0:
        size = os.path.getsize(OUT_VIDEO) / 1024 / 1024
        print(f"✅ 视频已生成: {OUT_VIDEO}  ({size:.1f} MB)")
    else:
        print("❌ ffmpeg 错误:", result.stderr[-500:])
    shutil.rmtree(OUT_DIR)
    print("🧹 临时帧已清理")

if __name__ == "__main__":
    main()
