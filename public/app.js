/**
 * 超级个人AI助理 — 前端交互
 */

const API = '';
let currentSessionId = null;

const DOMAIN_LABELS = {
  time_management:   '⏰ 时间管理',
  wealth_planning:   '💰 财富规划',
  health_planning:   '🏥 健康规划',
  child_education:   '👶 儿童教育',
  academic_tutoring: '📚 学业辅导',
  research_assistant:  '🔬 科研助手',
  professional_work: '💼 专业工作',
};

const PRIORITY_LABELS = {
  urgent_important: ['紧急重要', 'tag-urgent'],
  urgent:           ['紧急',     'tag-urgent'],
  important:        ['重要',     'tag-important'],
  low:              ['普通',     'tag-normal'],
};

// ===== API =====
async function api(path, opts = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  return res.json();
}

// ===== Panel switching =====
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('panel-' + btn.dataset.panel).classList.add('active');
    if (btn.dataset.panel === 'tasks')     loadTasks();
    if (btn.dataset.panel === 'finance')   loadFinanceReport();
    if (btn.dataset.panel === 'health')    loadHealthReport();
    if (btn.dataset.panel === 'system')    loadSystemStatus();
    if (btn.dataset.panel === 'briefing')  { loadBriefing(); loadNotifPrefs(); }
    if (btn.dataset.panel === 'insights')  loadInsights();
    if (btn.dataset.panel === 'evolution') loadEvolution();
    if (btn.dataset.panel === 'knowledge') loadKBList();
    if (btn.dataset.panel === 'audit')     loadAuditLogs();
    if (btn.dataset.panel === 'research')  loadResearchPanel();
    if (btn.dataset.panel === 'tutor')     loadTutorPanel();
    if (btn.dataset.panel === 'child')     loadChildPanel();
  });
});

// ===== Sessions =====
async function loadSessions() {
  const sessions = await api('/api/sessions');
  const list = document.getElementById('session-list');
  list.innerHTML = sessions.map(s => `
    <div class="session-item ${s.id === currentSessionId ? 'active' : ''}" data-id="${s.id}">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;opacity:0.5"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
      <span style="overflow:hidden;text-overflow:ellipsis">${s.title.slice(0, 22)}</span>
      ${s.lastDomain ? `<span class="domain-tag">${DOMAIN_LABELS[s.lastDomain]?.slice(0,2)||''}</span>` : ''}
    </div>
  `).join('');
  list.querySelectorAll('.session-item').forEach(el => {
    el.addEventListener('click', () => switchSession(el.dataset.id));
  });
}

async function createSession() {
  const session = await api('/api/sessions', { method: 'POST' });
  currentSessionId = session.id;
  document.getElementById('chat-title').textContent = session.title;
  document.getElementById('messages').innerHTML = '';
  document.getElementById('domain-badge').classList.add('hidden');
  await loadSessions();
}

function switchSession(id) {
  currentSessionId = id;
  document.getElementById('messages').innerHTML = '';
  loadSessions();
}

document.getElementById('btn-new-session').addEventListener('click', createSession);

// ===== Chat =====
const msgInput = document.getElementById('msg-input');
const btnSend  = document.getElementById('btn-send');
const messagesEl = document.getElementById('messages');

/**
 * Render markdown-lite + handle DeepSeek <think> blocks
 */
function renderContent(raw) {
  // Extract <think>...</think>
  let thinkHtml = '';
  let content = raw;
  const thinkMatch = raw.match(/^<think>([\s\S]*?)<\/think>\s*/);
  if (thinkMatch) {
    const thinkText = thinkMatch[1].trim();
    const id = 'think-' + Date.now();
    thinkHtml = `
      <div class="think-block" id="${id}">
        <div class="think-toggle" onclick="toggleThink('${id}')">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"/></svg>
          思考过程
        </div>
        <div class="think-content" style="display:none">${escapeHtml(thinkText).replace(/\n/g,'<br>')}</div>
      </div>`;
    content = raw.slice(thinkMatch[0].length);
  }

  // Markdown-lite rendering
  const rendered = content
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br>');

  return thinkHtml + rendered;
}

function escapeHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

window.toggleThink = function(id) {
  const block = document.getElementById(id);
  const content = block.querySelector('.think-content');
  const arrow = block.querySelector('svg');
  const visible = content.style.display !== 'none';
  content.style.display = visible ? 'none' : 'block';
  arrow.style.transform = visible ? '' : 'rotate(180deg)';
};

let msgIdCounter = 0;

function addMessage(role, content, meta = {}) {
  const wrap = document.createElement('div');
  wrap.className = `message ${role}`;

  if (role === 'user') {
    const inner = document.createElement('div');
    inner.textContent = content;
    wrap.appendChild(inner);
  } else {
    const msgId = `msg-${++msgIdCounter}-${Date.now()}`;

    // Avatar + content
    const body = document.createElement('div');
    body.className = 'msg-body';

    const avatar = document.createElement('div');
    avatar.className = 'msg-avatar';
    avatar.textContent = '✦';

    const msgContent = document.createElement('div');
    msgContent.className = 'msg-content';
    msgContent.innerHTML = renderContent(content);

    body.appendChild(avatar);
    body.appendChild(msgContent);
    wrap.appendChild(body);

    // Meta + feedback row
    const bottomRow = document.createElement('div');
    bottomRow.className = 'msg-bottom-row';

    const parts = [];
    if (meta.usedLLM === true)  parts.push('<span>🤖 LLM</span>');
    if (meta.usedLLM === false) parts.push('<span>⚙️ 规则引擎</span>');
    if (meta.modelName)         parts.push(`<span>🧠 ${meta.modelName}</span>`);
    if (meta.domainLabel)       parts.push(`<span>${DOMAIN_LABELS[meta.domainLabel] || meta.domainLabel}</span>`);
    if (meta.ragSourceCount > 0) parts.push(`<span>📚 ${meta.ragSourceCount} 条知识</span>`);
    if (meta.latencyMs)         parts.push(`<span>⏱ ${meta.latencyMs}ms</span>`);

    const metaEl = document.createElement('div');
    metaEl.className = 'meta';
    metaEl.innerHTML = parts.join('');

    // Feedback buttons
    const feedbackEl = document.createElement('div');
    feedbackEl.className = 'feedback-btns';
    feedbackEl.innerHTML = `
      <button class="feedback-btn" data-id="${msgId}" data-domain="${meta.domainLabel||''}" data-rating="positive" title="有帮助">👍</button>
      <button class="feedback-btn" data-id="${msgId}" data-domain="${meta.domainLabel||''}" data-rating="negative" title="没帮助">👎</button>`;

    bottomRow.appendChild(metaEl);
    bottomRow.appendChild(feedbackEl);
    wrap.appendChild(bottomRow);

    // Bind feedback
    feedbackEl.querySelectorAll('.feedback-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const { id, domain, rating } = btn.dataset;
        await api('/api/evolution/feedback', {
          method: 'POST',
          body: { messageId: id, domain: domain || 'professional_work', rating },
        });
        feedbackEl.innerHTML = rating === 'positive'
          ? '<span style="font-size:12px;color:var(--data-green)">👍 已记录</span>'
          : '<span style="font-size:12px;color:var(--text-dim)">👎 已记录</span>';
      });
    });
  }

  messagesEl.appendChild(wrap);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function showTyping() {
  const div = document.createElement('div');
  div.className = 'typing-indicator';
  div.id = 'typing';
  div.innerHTML = `
    <div class="msg-avatar">✦</div>
    <div class="typing-dots"><span></span><span></span><span></span></div>`;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
function hideTyping() { document.getElementById('typing')?.remove(); }

// ===== Multimodal state =====
let pendingChatImage = null;   // { file, dataUrl }
let pendingChatAudio = null;   // { blob, url }
let mediaRecorder = null;
let audioChunks = [];

function updateMultimodalPreview() {
  const preview = document.getElementById('multimodal-preview');
  preview.innerHTML = '';
  if (pendingChatImage) {
    const item = document.createElement('div');
    item.className = 'preview-item';
    item.innerHTML = `<img src="${pendingChatImage.dataUrl}" alt="图片预览">
      <button class="remove-preview" title="移除">✕</button>`;
    item.querySelector('.remove-preview').addEventListener('click', () => {
      pendingChatImage = null;
      updateMultimodalPreview();
    });
    preview.appendChild(item);
  }
  if (pendingChatAudio) {
    const item = document.createElement('div');
    item.className = 'preview-item';
    item.innerHTML = `<span>🎤 语音 ${(pendingChatAudio.blob.size/1024).toFixed(1)}KB</span>
      <button class="remove-preview" title="移除">✕</button>`;
    item.querySelector('.remove-preview').addEventListener('click', () => {
      pendingChatAudio = null;
      updateMultimodalPreview();
    });
    preview.appendChild(item);
  }
  preview.style.display = (pendingChatImage || pendingChatAudio) ? 'flex' : 'none';
}

// Image upload
document.getElementById('chat-img-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => resolve(ev.target.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  pendingChatImage = { file, dataUrl };
  pendingChatAudio = null;
  updateMultimodalPreview();
  e.target.value = '';
});

// Voice recording
document.getElementById('btn-voice-record').addEventListener('click', async () => {
  const btn = document.getElementById('btn-voice-record');
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    // Stop recording
    mediaRecorder.stop();
    btn.classList.remove('recording');
    btn.title = '语音输入';
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
    mediaRecorder.ondataavailable = e => { if (e.data.size > 0) audioChunks.push(e.data); };
    mediaRecorder.onstop = () => {
      const blob = new Blob(audioChunks, { type: 'audio/webm' });
      pendingChatAudio = { blob };
      pendingChatImage = null;
      stream.getTracks().forEach(t => t.stop());
      updateMultimodalPreview();
    };
    mediaRecorder.start();
    btn.classList.add('recording');
    btn.title = '点击停止录音';
  } catch (err) {
    alert('无法访问麦克风：' + err.message);
  }
});

async function sendMessage() {
  const text = msgInput.value.trim();
  const hasMedia = pendingChatImage || pendingChatAudio;
  if (!text && !hasMedia) return;
  if (!currentSessionId) return;

  // 获取选中的知识库 ID
  const kbSelect = document.getElementById('chat-kb-select');
  const selectedKbId = kbSelect ? kbSelect.value : '';

  const displayText = text || (pendingChatImage ? '[图片]' : '[语音]');
  msgInput.value = '';
  msgInput.style.height = 'auto';
  btnSend.disabled = true;

  // Show user message with preview
  if (pendingChatImage) {
    addMessageWithImage('user', text, pendingChatImage.dataUrl);
  } else if (pendingChatAudio) {
    addMessageWithAudio('user', text);
  } else {
    addMessage('user', text);
  }

  const imgSnapshot = pendingChatImage;
  const audioSnapshot = pendingChatAudio;
  pendingChatImage = null;
  pendingChatAudio = null;
  updateMultimodalPreview();

  showTyping();

  try {
    let res;
    if (imgSnapshot || audioSnapshot) {
      // Multimodal: use FormData
      const formData = new FormData();
      if (text) formData.append('text', text);
      if (selectedKbId) formData.append('knowledgeBaseId', selectedKbId);
      if (imgSnapshot) formData.append('files', imgSnapshot.file);
      if (audioSnapshot) formData.append('files', new File([audioSnapshot.blob], 'voice.webm', { type: 'audio/webm' }));
      const r = await fetch(`/api/sessions/${currentSessionId}/messages/multimodal`, {
        method: 'POST', body: formData,
      });
      res = await r.json();
      // Show transcription if audio
      if (res.transcribedText && audioSnapshot) {
        const transcriptEl = document.createElement('div');
        transcriptEl.style.cssText = 'font-size:11px;color:var(--text-dim);padding:2px 24px 4px;';
        transcriptEl.textContent = `🎤 转录：${res.transcribedText}`;
        messagesEl.appendChild(transcriptEl);
      }
    } else {
      res = await api(`/api/sessions/${currentSessionId}/messages`, {
        method: 'POST', body: { text, knowledgeBaseId: selectedKbId || undefined },
      });
    }
    hideTyping();
    if (res.error) {
      addMessage('assistant', `错误：${res.error}`);
    } else {
      addMessage('assistant', res.content, res);
      const badge = document.getElementById('domain-badge');
      if (res.domainLabel) {
        badge.textContent = DOMAIN_LABELS[res.domainLabel] || res.domainLabel;
        badge.classList.remove('hidden');
      }
    }
  } catch (err) {
    hideTyping();
    addMessage('assistant', `网络错误：${err.message}`);
  }
  btnSend.disabled = false;
  loadSessions();
}

function addMessageWithImage(role, text, dataUrl) {
  const wrap = document.createElement('div');
  wrap.className = `message ${role}`;
  const inner = document.createElement('div');
  inner.innerHTML = `<img src="${dataUrl}" class="msg-image" alt="上传图片">` +
    (text ? `<div>${escapeHtml(text)}</div>` : '');
  wrap.appendChild(inner);
  messagesEl.appendChild(wrap);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function addMessageWithAudio(role, text) {
  const wrap = document.createElement('div');
  wrap.className = `message ${role}`;
  const inner = document.createElement('div');
  inner.innerHTML = `<div class="audio-badge">🎤 语音消息</div>` +
    (text ? `<div>${escapeHtml(text)}</div>` : '');
  wrap.appendChild(inner);
  messagesEl.appendChild(wrap);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

btnSend.addEventListener('click', sendMessage);
msgInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
});
msgInput.addEventListener('input', () => {
  msgInput.style.height = 'auto';
  msgInput.style.height = Math.min(msgInput.scrollHeight, 160) + 'px';
});

// ===== Tasks =====
async function loadTasks() {
  const tasks = await api('/api/tasks');
  const list = document.getElementById('task-list');
  if (!tasks.length) {
    list.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">暂无任务，添加一个吧</div>';
    return;
  }
  list.innerHTML = tasks.map(t => {
    const [label, cls] = PRIORITY_LABELS[t.priority] || ['普通', 'tag-normal'];
    const dl = t.deadline ? new Date(t.deadline).toLocaleString('zh-CN', {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}) : '无截止';
    return `<div class="card" style="display:flex;align-items:center;gap:10px">
      <span class="tag ${cls}">${label}</span>
      <span class="value" style="flex:1">${t.title}</span>
      <span style="font-size:12px;color:var(--text-dim)">${dl}</span>
    </div>`;
  }).join('');
}

document.getElementById('btn-add-task').addEventListener('click', async () => {
  const input = document.getElementById('task-input');
  if (!input.value.trim()) return;
  await api('/api/tasks', { method: 'POST', body: { description: input.value } });
  input.value = '';
  loadTasks();
});

document.getElementById('btn-task-advice').addEventListener('click', async () => {
  const btn = document.getElementById('btn-task-advice');
  const box = document.getElementById('task-advice');
  btn.disabled = true;
  box.className = 'ai-advice-box loading';
  box.textContent = 'AI 分析中…';
  box.classList.remove('hidden');
  try {
    const res = await api('/api/tasks/advice');
    box.className = 'ai-advice-box';
    box.textContent = res.advice || '暂无建议';
  } catch (err) {
    box.className = 'ai-advice-box';
    box.textContent = `获取建议失败：${err.message}`;
  }
  btn.disabled = false;
});

// ===== Finance =====
async function loadFinanceReport() {
  const report = await api('/api/finance/report');
  const el = document.getElementById('finance-report');
  if (!report || report.error) {
    el.innerHTML = '<div style="color:var(--text-dim);font-size:13px">暂无数据</div>';
    return;
  }
  const income  = report.totalIncome  ?? 0;
  const expense = report.totalExpense ?? 0;
  const balance = income - expense;
  // categoryBreakdown is Record<string, number>
  const breakdown = report.categoryBreakdown || {};
  const topCats = Object.entries(breakdown).sort((a, b) => b[1] - a[1]).slice(0, 5);
  el.innerHTML = `
    <div class="report-grid">
      <div class="report-item">
        <div class="number" style="color:var(--data-green)">¥${income.toFixed(0)}</div>
        <div class="label">收入</div>
      </div>
      <div class="report-item">
        <div class="number" style="color:var(--data-red)">¥${expense.toFixed(0)}</div>
        <div class="label">支出</div>
      </div>
      <div class="report-item">
        <div class="number" style="color:${balance>=0?'var(--data-blue)':'var(--data-red)'}">¥${balance.toFixed(0)}</div>
        <div class="label">结余</div>
      </div>
      <div class="report-item">
        <div class="number">${report.transactionCount ?? Object.keys(breakdown).length}</div>
        <div class="label">类别数</div>
      </div>
    </div>
    ${topCats.length ? `<div style="margin-top:16px;display:flex;gap:6px;flex-wrap:wrap">
      ${topCats.map(([cat, amt]) => `<span class="tag tag-blue">${escapeHtml(cat)} ¥${Number(amt).toFixed(0)}</span>`).join('')}
    </div>` : ''}`;

  // Load anomalies
  try {
    const anomalyData = await api('/api/finance/anomalies');
    const anomalyEl = document.getElementById('finance-anomalies');
    const anomalies = anomalyData?.anomalies || [];
    if (!anomalies.length) {
      anomalyEl.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">✅ 本月未检测到异常支出</div>';
    } else {
      const SEV_COLOR = { high: 'var(--data-red)', medium: 'var(--data-orange, #f59e0b)', low: 'var(--data-blue)' };
      const SEV_LABEL = { high: '高', medium: '中', low: '低' };
      anomalyEl.innerHTML = anomalies.map(a => `
        <div class="card" style="border-left:3px solid ${SEV_COLOR[a.severity]||'var(--border)'}">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span class="tag ${a.severity==='high'?'tag-urgent':a.severity==='medium'?'tag-important':'tag-normal'}">${SEV_LABEL[a.severity]||a.severity}风险</span>
            <span style="font-size:13px;font-weight:500">${escapeHtml(a.transaction?.category||'')}</span>
          </div>
          <div style="font-size:12px;color:var(--text-secondary)">${escapeHtml(a.reason||'')}</div>
        </div>`).join('');
    }
  } catch (_) {}
}

document.getElementById('btn-add-finance').addEventListener('click', async () => {
  const type     = document.getElementById('fin-type').value;
  const amount   = document.getElementById('fin-amount').value;
  const category = document.getElementById('fin-category').value;
  if (!amount || !category) return;
  await api('/api/finance/transactions', { method: 'POST', body: { type, amount, category } });
  document.getElementById('fin-amount').value   = '';
  document.getElementById('fin-category').value = '';
  loadFinanceReport();
});

document.getElementById('btn-finance-advice').addEventListener('click', async () => {
  const btn = document.getElementById('btn-finance-advice');
  const box = document.getElementById('finance-advice');
  btn.disabled = true;
  box.className = 'ai-advice-box loading';
  box.textContent = 'AI 分析中…';
  box.classList.remove('hidden');
  try {
    const res = await api('/api/finance/advice');
    box.className = 'ai-advice-box';
    box.textContent = res.advice || '暂无建议';
  } catch (err) {
    box.className = 'ai-advice-box';
    box.textContent = `获取建议失败：${err.message}`;
  }
  btn.disabled = false;
});

// ===== Health =====
async function loadHealthReport() {
  const report = await api('/api/health/report');
  const el = document.getElementById('health-report-card');
  if (!report || report.error) {
    el.innerHTML = '<div style="color:var(--text-dim);font-size:13px">暂无健康数据</div>';
    return;
  }
  const summary = typeof report.summary === 'string' ? report.summary : JSON.stringify(report.summary || {});
  const alerts = report.alerts || [];
  const trends = report.trends || {};
  el.innerHTML = `
    <div class="card" style="padding:12px 14px">
      <div style="font-size:13.5px;color:var(--text);line-height:1.6;margin-bottom:8px">${escapeHtml(summary)}</div>
      ${Object.keys(trends).length ? `<div style="display:flex;gap:6px;flex-wrap:wrap">
        ${Object.entries(trends).map(([k,v]) => `<span class="tag tag-blue">${escapeHtml(k)}: ${escapeHtml(String(v))}</span>`).join('')}
      </div>` : ''}
      ${alerts.length ? `<div style="margin-top:8px">${alerts.map(a => `
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:4px">
          <span class="tag tag-urgent">⚠️</span>
          <span style="font-size:12px;color:var(--text-secondary)">${escapeHtml(String(a))}</span>
        </div>`).join('')}</div>` : '<div style="margin-top:6px;font-size:12px;color:var(--data-green)">✅ 健康状态良好</div>'}
    </div>`;
}

document.getElementById('btn-add-health').addEventListener('click', async () => {
  const type  = document.getElementById('health-type').value;
  const value = document.getElementById('health-value').value;
  if (!value) return;
  const numVal = type === 'blood_pressure' ? value : Number(value);
  await api('/api/health/records', { method: 'POST', body: { type, value: numVal } });
  document.getElementById('health-value').value = '';
  const typeLabels = { weight: '体重', sleep: '睡眠', blood_pressure: '血压' };
  const card = document.createElement('div');
  card.className = 'card';
  card.style.cssText = 'display:flex;align-items:center;gap:10px';
  card.innerHTML = `
    <span class="tag tag-green">${typeLabels[type]||type}</span>
    <span class="value">${value}</span>
    <span style="font-size:12px;color:var(--text-dim);margin-left:auto">${new Date().toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}</span>`;
  document.getElementById('health-records').prepend(card);
  loadHealthReport();
});

document.getElementById('btn-health-advice').addEventListener('click', async () => {
  const btn = document.getElementById('btn-health-advice');
  const box = document.getElementById('health-advice');
  btn.disabled = true;
  box.className = 'ai-advice-box loading';
  box.textContent = 'AI 分析中…';
  box.classList.remove('hidden');
  try {
    const res = await api('/api/health/advice');
    box.className = 'ai-advice-box';
    box.textContent = res.advice || '暂无建议';
  } catch (err) {
    box.className = 'ai-advice-box';
    box.textContent = `获取建议失败：${err.message}`;
  }
  btn.disabled = false;
});

// ===== Knowledge Base =====
let activeKbId = null;
let activeKbName = '';

async function loadKBList() {
  const bases = await api('/api/kb/bases');
  const list = document.getElementById('kb-list');
  if (!bases?.length) {
    list.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">暂无知识库，点击「新建知识库」创建</div>';
    syncChatKBSelect([]);
    return;
  }
  list.innerHTML = bases.map(kb => `
    <div class="card" style="display:flex;align-items:center;gap:10px;cursor:pointer${kb.id === activeKbId ? ';border-color:var(--accent);background:var(--bg-secondary)' : ''}" data-kbid="${kb.id}" data-kbname="${escapeHtml(kb.name)}">
      <span style="font-size:18px">📚</span>
      <div style="flex:1">
        <div style="font-size:13.5px;font-weight:500">${escapeHtml(kb.name)}</div>
        <div style="font-size:12px;color:var(--text-dim)">${kb.description || '无描述'} · ${kb.itemCount} 条</div>
      </div>
      ${kb.domain ? `<span class="tag tag-blue">${escapeHtml(kb.domain)}</span>` : ''}
      <button class="btn-secondary btn-delete-kb" data-kbid="${kb.id}" style="padding:3px 8px;font-size:11px;color:var(--data-red)">删除</button>
    </div>`).join('');

  list.querySelectorAll('.card[data-kbid]').forEach(el => {
    el.addEventListener('click', e => {
      if (e.target.classList.contains('btn-delete-kb')) return;
      openKB(el.dataset.kbid, el.dataset.kbname);
    });
  });
  list.querySelectorAll('.btn-delete-kb').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation();
      if (!confirm(`确认删除知识库「${btn.closest('[data-kbname]').dataset.kbname}」？`)) return;
      await api(`/api/kb/bases/${btn.dataset.kbid}`, { method: 'DELETE' });
      if (activeKbId === btn.dataset.kbid) closeKB();
      loadKBList();
    });
  });
  // 同步聊天面板的知识库选择器
  syncChatKBSelect(bases);
}

function openKB(kbId, kbName) {
  activeKbId = kbId;
  activeKbName = kbName;
  document.getElementById('kb-active-name').textContent = kbName;
  document.getElementById('kb-active-section').style.display = 'block';
  loadKBItems();
}

function closeKB() {
  activeKbId = null;
  document.getElementById('kb-active-section').style.display = 'none';
  document.getElementById('kb-results').innerHTML = '';
  document.getElementById('kb-items-list').innerHTML = '';
}

async function loadKBItems() {
  if (!activeKbId) return;
  const items = await api(`/api/kb/bases/${activeKbId}/items`);
  const list = document.getElementById('kb-items-list');
  if (!items?.length) {
    list.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">暂无条目</div>';
    return;
  }
  list.innerHTML = items.map(item => `
    <div class="card" style="display:flex;align-items:flex-start;gap:10px">
      <div style="flex:1">
        <div style="font-size:13px;font-weight:500;margin-bottom:3px">${escapeHtml(item.title)}</div>
        <div style="font-size:12px;color:var(--text-secondary)">${escapeHtml((item.content||'').slice(0,120))}${(item.content||'').length>120?'…':''}</div>
        ${item.tags?.length ? `<div style="margin-top:4px;display:flex;gap:4px;flex-wrap:wrap">${item.tags.map(t=>`<span class="tag tag-blue">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
      </div>
      <button class="btn-secondary btn-delete-item" data-itemid="${item.id}" style="padding:3px 8px;font-size:11px;color:var(--data-red);flex-shrink:0">删除</button>
    </div>`).join('');

  list.querySelectorAll('.btn-delete-item').forEach(btn => {
    btn.addEventListener('click', async () => {
      await api(`/api/kb/items/${btn.dataset.itemid}`, { method: 'DELETE' });
      loadKBItems();
      loadKBList();
    });
  });
}

document.getElementById('btn-create-kb').addEventListener('click', async () => {
  const name = prompt('知识库名称：');
  if (!name?.trim()) return;
  const description = prompt('描述（可选）：') || '';
  await api('/api/kb/bases', { method: 'POST', body: { name: name.trim(), description } });
  loadKBList();
});

document.getElementById('btn-kb-close').addEventListener('click', closeKB);

// ===== 同步聊天面板知识库选择器 =====
function syncChatKBSelect(bases) {
  const sel = document.getElementById('chat-kb-select');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '<option value="">不使用知识库</option>' +
    (bases || []).map(kb => `<option value="${kb.id}">${escapeHtml(kb.name)}（${kb.itemCount}条）</option>`).join('');
  if (prev) sel.value = prev;
  updateKBHint();
}

function updateKBHint() {
  const sel = document.getElementById('chat-kb-select');
  const hint = document.getElementById('chat-kb-hint');
  if (!sel || !hint) return;
  hint.style.display = sel.value ? 'inline' : 'none';
}

document.getElementById('chat-kb-select')?.addEventListener('change', updateKBHint);

// 初始化时加载知识库列表到聊天选择器
api('/api/kb/bases').then(bases => syncChatKBSelect(bases || [])).catch(() => {});

// ===== 文件读取 =====
let pendingUploadFiles = []; // for PDF/image/audio direct upload

const TEXT_EXTS = new Set(['txt','md','markdown','json','csv','html','xml','log','py','js','ts','java','c','cpp','go','rs','yaml','yml','toml','ini','conf']);
const IMAGE_EXTS = new Set(['png','jpg','jpeg','gif','webp','bmp']);
const AUDIO_EXTS = new Set(['mp3','wav','ogg','m4a','aac','flac']);

function getFileExt(name) {
  return (name.split('.').pop() || '').toLowerCase();
}

function classifyFile(file) {
  const ext = getFileExt(file.name);
  if (ext === 'pdf' || file.type === 'application/pdf') return 'pdf';
  if (IMAGE_EXTS.has(ext) || file.type.startsWith('image/')) return 'image';
  if (AUDIO_EXTS.has(ext) || file.type.startsWith('audio/')) return 'audio';
  return 'text';
}

document.getElementById('kb-file-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []);
  if (!files.length) return;

  const nameEl = document.getElementById('kb-file-name');
  const clearBtn = document.getElementById('btn-kb-clear');
  const contentEl = document.getElementById('kb-content');

  pendingUploadFiles = [];
  contentEl.value = '';

  const textFiles = files.filter(f => classifyFile(f) === 'text');
  const binaryFiles = files.filter(f => classifyFile(f) !== 'text');

  // Binary files (PDF/image/audio) → queue for upload
  if (binaryFiles.length) {
    pendingUploadFiles = binaryFiles;
    const summary = binaryFiles.map(f => {
      const t = classifyFile(f);
      const icon = t === 'pdf' ? '📕' : t === 'image' ? '🖼️' : '🎵';
      return `${icon} ${f.name}`;
    }).join('\n');
    contentEl.placeholder = `${summary}\n\n点击「导入」将上传至知识库`;
    contentEl.style.height = `${Math.min(80 + binaryFiles.length * 20, 200)}px`;
  }

  // Text files → read and fill textarea
  if (textFiles.length === 1 && !binaryFiles.length) {
    try {
      const text = await readFileAsText(textFiles[0]);
      contentEl.value = text;
      contentEl.placeholder = '粘贴文本，或点击「选择文件」读取本机文件内容（PDF/图片/音频将自动上传处理）…';
      contentEl.style.height = 'auto';
      contentEl.style.height = Math.min(contentEl.scrollHeight, 300) + 'px';
    } catch (err) {
      showKBToast(`❌ 读取文件失败：${err.message}`, true);
    }
  } else if (textFiles.length > 1 && !binaryFiles.length) {
    // Multiple text files → concatenate
    try {
      const parts = await Promise.all(textFiles.map(async f => {
        const text = await readFileAsText(f);
        return `=== ${f.name} ===\n${text}`;
      }));
      contentEl.value = parts.join('\n\n');
      contentEl.style.height = 'auto';
      contentEl.style.height = Math.min(contentEl.scrollHeight, 300) + 'px';
    } catch (err) {
      showKBToast(`❌ 读取文件失败：${err.message}`, true);
    }
  }

  const totalCount = files.length;
  nameEl.textContent = totalCount === 1
    ? `📄 ${files[0].name} (${(files[0].size / 1024).toFixed(1)} KB)`
    : `📁 已选择 ${totalCount} 个文件`;
  nameEl.style.color = 'var(--text-secondary)';
  clearBtn.style.display = 'inline-flex';

  e.target.value = '';
});

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => resolve(e.target.result);
    reader.onerror = () => reject(new Error('FileReader 读取失败'));
    reader.readAsText(file, 'UTF-8');
  });
}

document.getElementById('btn-kb-clear').addEventListener('click', () => {
  document.getElementById('kb-content').value = '';
  document.getElementById('kb-content').style.height = 'auto';
  document.getElementById('kb-content').placeholder = '粘贴文本，或点击「选择文件」读取本机文件内容（PDF/图片/音频将自动上传处理）…';
  document.getElementById('kb-file-name').textContent = '支持 txt / md / pdf / 图片 / 音频 / 代码文件等';
  document.getElementById('kb-file-name').style.color = 'var(--text-dim)';
  document.getElementById('btn-kb-clear').style.display = 'none';
  pendingUploadFiles = [];
});

document.getElementById('btn-kb-ingest').addEventListener('click', async () => {
  const contentEl = document.getElementById('kb-content');
  const btn = document.getElementById('btn-kb-ingest');
  const content = contentEl.value.trim();

  // If there are pending binary files (PDF/image/audio), upload them
  if (pendingUploadFiles.length) {
    if (!activeKbId) {
      showKBToast('❌ 请先选择一个知识库', true);
      return;
    }
    btn.disabled = true;
    btn.textContent = '上传中…';
    try {
      const formData = new FormData();
      pendingUploadFiles.forEach(f => formData.append('files', f));
      const res = await fetch(`/api/kb/bases/${activeKbId}/upload`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`服务器错误 ${res.status}: ${text.slice(0, 100)}`);
      }
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      const results = data.results || [];
      const pdfCount = results.filter(r => r.type === 'pdf').length;
      const imgCount = results.filter(r => r.type === 'image').length;
      const audCount = results.filter(r => r.type === 'audio').length;
      const txtCount = results.filter(r => r.type === 'text').length;
      const parts = [];
      if (pdfCount) parts.push(`${pdfCount} 个PDF`);
      if (imgCount) parts.push(`${imgCount} 张图片`);
      if (audCount) parts.push(`${audCount} 个音频`);
      if (txtCount) parts.push(`${txtCount} 个文本`);
      showKBToast(`✅ 已导入 ${parts.join('、')}`);
      pendingUploadFiles = [];
      contentEl.value = '';
      contentEl.placeholder = '粘贴文本，或点击「选择文件」读取本机文件内容（PDF/图片/音频将自动上传处理）…';
      resetFileInput();
      await loadKBItems();
      await loadKBList();
    } catch (err) {
      showKBToast(`❌ 上传失败：${err.message}`, true);
    }
    btn.disabled = false;
    btn.textContent = '导入';
    return;
  }

  if (!content) return;

  btn.disabled = true;
  btn.textContent = '导入中…';

  try {
    if (!activeKbId) {
      const res = await api('/api/kb/ingest', { method: 'POST', body: { content } });
      contentEl.value = '';
      resetFileInput();
      showKBToast(`✅ 已导入到全局知识库 (ID: ${(res.docId||'').slice(0,8)}…)`);
    } else {
      const res = await api(`/api/kb/bases/${activeKbId}/items`, { method: 'POST', body: { content } });
      if (res.error) throw new Error(res.error);
      contentEl.value = '';
      resetFileInput();
      showKBToast(`✅ 已导入，共 ${res.chunksCreated || 1} 个分块`);
      await loadKBItems();
      await loadKBList();
    }
  } catch (err) {
    showKBToast(`❌ 导入失败：${err.message}`, true);
  }

  btn.disabled = false;
  btn.textContent = '导入';
});

function resetFileInput() {
  const nameEl = document.getElementById('kb-file-name');
  const clearBtn = document.getElementById('btn-kb-clear');
  const contentEl = document.getElementById('kb-content');
  if (nameEl) { nameEl.textContent = '支持 txt / md / pdf / 图片 / 音频 / 代码文件等'; nameEl.style.color = 'var(--text-dim)'; }
  if (clearBtn) clearBtn.style.display = 'none';
  if (contentEl) contentEl.placeholder = '粘贴文本，或点击「选择文件」读取本机文件内容（PDF/图片/音频将自动上传处理）…';
  pendingUploadFiles = [];
}

function showKBToast(msg, isError = false) {
  let toast = document.getElementById('kb-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'kb-toast';
    toast.style.cssText = 'position:fixed;bottom:24px;right:24px;padding:10px 16px;border-radius:8px;font-size:13px;z-index:9999;transition:opacity 0.3s';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.background = isError ? 'var(--data-red, #ef4444)' : 'var(--accent, #10a37f)';
  toast.style.color = '#fff';
  toast.style.opacity = '1';
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { toast.style.opacity = '0'; }, 3000);
}

document.getElementById('btn-kb-search').addEventListener('click', async () => {
  const query = document.getElementById('kb-query').value.trim();
  if (!query) return;
  const btn = document.getElementById('btn-kb-search');
  btn.disabled = true;
  btn.textContent = '搜索中…';
  const results = await api('/api/kb/search', { method: 'POST', body: { query } });
  btn.disabled = false;
  btn.textContent = '搜索';
  const list = document.getElementById('kb-results');
  if (!results?.length) {
    list.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">未找到相关结果</div>';
    return;
  }
  list.innerHTML = results.map(r => `
    <div class="card">
      <div style="font-size:13.5px;line-height:1.6;color:var(--text)">${escapeHtml((r.content||r.text||'').slice(0,200))}</div>
      <div style="margin-top:8px;display:flex;gap:8px;align-items:center">
        <span class="tag tag-blue">相似度 ${(r.similarity??r.score??0).toFixed(3)}</span>
        ${r.metadata?.domain ? `<span style="font-size:11px;color:var(--text-dim)">${r.metadata.domain}</span>` : ''}
      </div>
    </div>`).join('');
});

document.getElementById('btn-kb-global-search').addEventListener('click', async () => {
  const query = document.getElementById('kb-global-query').value.trim();
  if (!query) return;
  const results = await api('/api/kb/search', { method: 'POST', body: { query } });
  const list = document.getElementById('kb-global-results');
  if (!results?.length) {
    list.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">未找到相关结果</div>';
    return;
  }
  list.innerHTML = results.map(r => `
    <div class="card">
      <div style="font-size:13.5px;line-height:1.6">${escapeHtml((r.content||'').slice(0,200))}</div>
      <div style="margin-top:6px"><span class="tag tag-blue">相似度 ${(r.similarity??0).toFixed(3)}</span></div>
    </div>`).join('');
});

// ===== System Status =====
async function loadSystemStatus() {
  const [status, models, llmCfg, modelSel, safetyStats, hybridInfo] = await Promise.all([
    api('/api/status'),
    api('/api/models'),
    api('/api/llm/config'),
    api('/api/models/selection'),
    api('/api/safety/stats'),
    api('/api/cloud/hybrid-mode'),
  ]);

  // LLM card
  const dot  = document.getElementById('llm-status-dot');
  const txt  = document.getElementById('llm-status-text');
  const detail = document.getElementById('llm-config-detail');
  if (llmCfg.llmConnected) {
    dot.className = 'llm-dot llm-dot-ok';
    txt.textContent = `已连接 · ${llmCfg.backend}`;
  } else {
    dot.className = 'llm-dot llm-dot-fail';
    txt.textContent = `未连接 · ${llmCfg.backend || '未配置'}`;
  }
  detail.innerHTML = `
    <span>🔗 ${llmCfg.baseUrl||'--'}</span>
    <span>🧠 ${llmCfg.model||'--'}</span>
    <span>🔑 ${llmCfg.hasApiKey ? 'API Key 已配置' : 'API Key 未配置'}</span>`;

  // Model selection
  const selBadge = document.getElementById('model-sel-mode-badge');
  const selInfo = document.getElementById('model-sel-info');
  const resetBtn = document.getElementById('btn-model-sel-reset');
  selBadge.textContent = modelSel.mode === 'manual' ? '手动' : '自动';
  selBadge.className = `tag ${modelSel.mode === 'manual' ? 'tag-urgent' : 'tag-blue'}`;
  selInfo.textContent = modelSel.mode === 'manual'
    ? `已选择：${modelSel.manualModelId || '--'}`
    : '由系统根据任务自动选择';
  resetBtn.style.display = modelSel.mode === 'manual' ? 'inline-flex' : 'none';

  const selList = document.getElementById('model-sel-list');
  if (models?.length) {
    selList.innerHTML = models.map(m => `
      <div style="display:flex;align-items:center;gap:8px">
        <input type="radio" name="model-sel" value="${m.id}" ${modelSel.manualModelId === m.id ? 'checked' : ''} id="msel-${m.id}">
        <label for="msel-${m.id}" style="font-size:13px;cursor:pointer;flex:1">${m.name}</label>
        <span class="tag tag-blue" style="font-size:11px">${m.quantization||'fp16'}</span>
      </div>`).join('');
    selList.querySelectorAll('input[name="model-sel"]').forEach(radio => {
      radio.addEventListener('change', async () => {
        await api('/api/models/selection', { method: 'POST', body: { modelId: radio.value } });
        loadSystemStatus();
      });
    });
  }

  // Stat grid
  const grid = document.getElementById('system-status');
  grid.innerHTML = [
    ['LLM 连接',    status.llm?.llmConnected ? '✅ 已连接' : '❌ 未连接'],
    ['LLM 后端',    status.llm?.backend || '--'],
    ['活跃模型',    status.activeBaseModel || '--'],
    ['LoRA 适配器', status.activeLoraAdapter || '--'],
    ['量化方式',    status.baseModelQuantization || '--'],
    ['推测解码',    status.speculativeDecodingEnabled ? '✅ 启用' : '❌ 未启用'],
    ['已注册模型',  String(status.registeredModelCount ?? 0)],
    ['模型选择',    status.modelSelectionMode || '--'],
  ].map(([label, value]) => `
    <div class="stat-card">
      <div class="label">${label}</div>
      <div class="value">${value}</div>
    </div>`).join('');

  // Model list
  const modelList = document.getElementById('model-list');
  if (!models?.length) {
    modelList.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">无已注册模型</div>';
  } else {
    modelList.innerHTML = models.map(m => `
      <div class="card" style="display:flex;align-items:center;gap:10px">
        <span class="tag tag-blue">${m.quantization||'fp16'}</span>
        <span class="value">${m.name}</span>
        <span style="font-size:12px;color:var(--text-dim);margin-left:auto">${m.parameterCount||'?'}B · ${m.vramRequirementMB||'?'} MB</span>
      </div>`).join('');
  }

  // Safety stats
  const safetyEl = document.getElementById('safety-stats');
  if (safetyStats) {
    safetyEl.innerHTML = `审查输入 ${safetyStats.totalInputReviews} 次 · 审查输出 ${safetyStats.totalOutputReviews} 次 · 拦截 ${safetyStats.totalBlocked} 次 · Prompt注入检测 ${safetyStats.promptInjectionAttempts} 次`;
  }

  // Load custom rules
  loadCustomRules();

  // Hybrid mode
  const hybridBtn = document.getElementById('btn-hybrid-toggle');
  const hybridCost = document.getElementById('hybrid-cost-info');
  hybridBtn.textContent = hybridInfo.enabled ? '✅ 已启用' : '已禁用';
  hybridBtn.className = `btn-secondary${hybridInfo.enabled ? ' btn-active' : ''}`;
  if (hybridInfo.costSummary) {
    hybridCost.textContent = `本月费用 $${(hybridInfo.costSummary.monthlyCostUSD||0).toFixed(4)}`;
  }
}

// LLM test
document.getElementById('btn-test-llm').addEventListener('click', async () => {
  const btn = document.getElementById('btn-test-llm');
  const resultEl = document.getElementById('llm-test-result');
  btn.disabled = true;
  btn.textContent = '测试中…';
  resultEl.className = 'llm-test-result';
  resultEl.textContent = '正在连接…';
  resultEl.classList.remove('hidden');
  try {
    const res = await api('/api/llm/test', { method: 'POST', body: {} });
    if (res.ok) {
      resultEl.className = 'llm-test-result ok';
      resultEl.textContent = `✅ ${res.message}${res.response ? '\n回复：' + res.response : ''}`;
    } else {
      resultEl.className = 'llm-test-result fail';
      resultEl.textContent = `❌ ${res.message}`;
    }
    loadSystemStatus();
  } catch (err) {
    resultEl.className = 'llm-test-result fail';
    resultEl.textContent = `❌ 网络错误：${err.message}`;
  }
  btn.disabled = false;
  btn.textContent = '测试连接';
});

// Model selection reset
document.getElementById('btn-model-sel-reset').addEventListener('click', async () => {
  await api('/api/models/selection', { method: 'POST', body: { modelId: null } });
  loadSystemStatus();
});

// Age mode
document.getElementById('btn-age-adult').addEventListener('click', async () => {
  await api('/api/safety/age-mode', { method: 'POST', body: { ageMode: 'adult' } });
  document.getElementById('btn-age-adult').classList.add('active-mode');
  document.getElementById('btn-age-child').classList.remove('active-mode');
});
document.getElementById('btn-age-child').addEventListener('click', async () => {
  await api('/api/safety/age-mode', { method: 'POST', body: { ageMode: 'child' } });
  document.getElementById('btn-age-child').classList.add('active-mode');
  document.getElementById('btn-age-adult').classList.remove('active-mode');
});

// Strictness
document.getElementById('sel-strictness').addEventListener('change', async (e) => {
  await api('/api/safety/strictness', { method: 'POST', body: { strictness: e.target.value } });
});

// Hybrid mode toggle
document.getElementById('btn-hybrid-toggle').addEventListener('click', async () => {
  const current = document.getElementById('btn-hybrid-toggle').textContent.includes('✅');
  await api('/api/cloud/hybrid-mode', { method: 'POST', body: { enabled: !current } });
  loadSystemStatus();
});

// ===== Daily Briefing =====
async function loadBriefing() {
  const loading = document.getElementById('briefing-loading');
  const content = document.getElementById('briefing-content');
  const notifList = document.getElementById('notifications-list');
  loading.style.display = 'block';
  content.innerHTML = '';
  notifList.innerHTML = '';
  try {
    const [briefing, notifs] = await Promise.all([
      api('/api/proactive/briefing'),
      api('/api/proactive/notifications'),
    ]);
    loading.style.display = 'none';

    content.innerHTML = `
      <div class="card briefing-card">
        <div class="briefing-date">${briefing.date || new Date().toLocaleDateString('zh-CN')}</div>
        <div class="briefing-summary">${escapeHtml(briefing.scheduleSummary || '').replace(/\n/g,'<br>')}</div>
        ${briefing.financialOverview ? `<div class="briefing-section"><span class="tag tag-blue">💰 财务</span> ${escapeHtml(briefing.financialOverview)}</div>` : ''}
        ${briefing.healthTips ? `<div class="briefing-section"><span class="tag tag-green">🏥 健康</span> ${escapeHtml(briefing.healthTips)}</div>` : ''}
        ${briefing.pendingTasks?.length ? `<div class="briefing-section"><span class="tag tag-urgent">⏰ 待办</span> ${briefing.pendingTasks.map(t => escapeHtml(t.title)).join('、')}</div>` : ''}
      </div>`;

    if (notifs?.length) {
      const NOTIF_ICONS = { deadline_reminder: '⏰', health_alert: '🏥', financial_warning: '💰', daily_briefing: '📋', cross_domain_insight: '🔗', learning_reminder: '📚' };
      notifList.innerHTML = notifs.map(n => `
        <div class="card" style="display:flex;gap:10px;align-items:flex-start">
          <span style="font-size:18px">${NOTIF_ICONS[n.type] || '🔔'}</span>
          <div style="flex:1">
            <div style="font-weight:500;font-size:13.5px;margin-bottom:3px">${escapeHtml(n.title)}</div>
            <div style="font-size:13px;color:var(--text-secondary)">${escapeHtml(n.content)}</div>
          </div>
          <span class="tag ${n.priority === 'high' ? 'tag-urgent' : n.priority === 'medium' ? 'tag-important' : 'tag-normal'}">${n.priority === 'high' ? '紧急' : n.priority === 'medium' ? '中' : '低'}</span>
        </div>`).join('');
    } else {
      notifList.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">暂无通知</div>';
    }
  } catch (err) {
    loading.style.display = 'none';
    content.innerHTML = `<div class="card" style="color:var(--text-dim)">加载失败：${err.message}</div>`;
  }
}

document.getElementById('btn-refresh-briefing').addEventListener('click', loadBriefing);

// ===== Cross-domain Insights =====
async function loadInsights() {
  const loading = document.getElementById('insights-loading');
  const list = document.getElementById('insights-list');
  const report = document.getElementById('monthly-report');
  loading.style.display = 'block';
  list.innerHTML = '';
  report.innerHTML = '';
  try {
    const [insights, monthlyReport] = await Promise.all([
      api('/api/analysis/correlations'),
      api('/api/analysis/report'),
    ]);
    loading.style.display = 'none';

    const CONFIDENCE_COLOR = c => c >= 0.8 ? 'var(--data-green)' : c >= 0.6 ? 'var(--data-blue)' : 'var(--text-dim)';
    list.innerHTML = (insights || []).map(ins => `
      <div class="card">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
          <span class="tag tag-blue">🔗 ${escapeHtml(ins.title)}</span>
          <span style="font-size:11px;color:${CONFIDENCE_COLOR(ins.confidence)};margin-left:auto">置信度 ${((ins.confidence||0)*100).toFixed(0)}%</span>
        </div>
        <div style="font-size:13.5px;color:var(--text);line-height:1.6;margin-bottom:6px">${escapeHtml(ins.description)}</div>
        <div style="font-size:13px;color:var(--text-secondary);padding:8px;background:var(--bg-secondary);border-radius:6px">
          💡 ${escapeHtml(ins.suggestion)}
        </div>
      </div>`).join('') || '<div class="card" style="color:var(--text-dim);font-size:13px">暂无洞察数据</div>';

    if (monthlyReport) {
      report.innerHTML = `
        <div class="card">
          <div style="font-size:13.5px;color:var(--text);line-height:1.6;margin-bottom:10px">${escapeHtml(monthlyReport.trendSummary || '')}</div>
          ${(monthlyReport.recommendations || []).map(r => `
            <div style="display:flex;gap:8px;align-items:flex-start;margin-bottom:6px">
              <span style="color:var(--accent);font-size:14px">→</span>
              <span style="font-size:13px;color:var(--text-secondary)">${escapeHtml(r)}</span>
            </div>`).join('')}
        </div>`;
    }
  } catch (err) {
    loading.style.display = 'none';
    list.innerHTML = `<div class="card" style="color:var(--text-dim)">加载失败：${err.message}</div>`;
  }
}

document.getElementById('btn-refresh-insights').addEventListener('click', loadInsights);

// ===== Evolution Tracker =====
const DOMAIN_LABELS_SHORT = {
  time_management: '时间', wealth_planning: '财务', health_planning: '健康',
  child_education: '儿教', academic_tutoring: '学业', research_assistant: '科研', professional_work: '工作',
};

async function loadEvolution() {
  const trendEl = document.getElementById('satisfaction-trend');
  const reportEl = document.getElementById('evolution-report');
  trendEl.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">加载中…</div>';
  reportEl.innerHTML = '';
  try {
    const [trend, report] = await Promise.all([
      api('/api/evolution/satisfaction'),
      api('/api/evolution/report'),
    ]);

    // Satisfaction trend
    const TREND_ICON = { improving: '📈', stable: '➡️', declining: '📉' };
    trendEl.innerHTML = `
      <div class="card">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
          <span style="font-size:20px">${TREND_ICON[trend.overallTrend] || '➡️'}</span>
          <span style="font-size:14px;font-weight:500">整体趋势：${trend.overallTrend === 'improving' ? '上升' : trend.overallTrend === 'stable' ? '稳定' : '下降'}</span>
        </div>
        ${(trend.dataPoints || []).map(dp => `
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
            <span style="font-size:12px;color:var(--text-dim);width:60px">${dp.month}</span>
            <div style="flex:1;height:6px;background:var(--border);border-radius:3px;overflow:hidden">
              <div style="width:${((dp.score||0)*100).toFixed(0)}%;height:100%;background:var(--accent);border-radius:3px"></div>
            </div>
            <span style="font-size:12px;color:var(--text-secondary);width:36px;text-align:right">${((dp.score||0)*100).toFixed(0)}%</span>
            <span style="font-size:11px;color:var(--text-dim)">${dp.feedbackCount} 条</span>
          </div>`).join('')}
      </div>`;

    // Evolution report
    if (report) {
      const scores = report.satisfactionScores || [];
      reportEl.innerHTML = `
        <div class="card">
          <div class="section-title" style="margin-bottom:10px">各领域满意度</div>
          ${scores.map(s => `
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
              <span style="font-size:12px;color:var(--text-secondary);width:36px">${DOMAIN_LABELS_SHORT[s.domain] || s.domain}</span>
              <div style="flex:1;height:6px;background:var(--border);border-radius:3px;overflow:hidden">
                <div style="width:${((s.score||0)*100).toFixed(0)}%;height:100%;background:${s.score>=0.8?'var(--data-green)':s.score>=0.5?'var(--data-blue)':'var(--data-red)'};border-radius:3px"></div>
              </div>
              <span style="font-size:12px;color:var(--text-secondary);width:36px;text-align:right">${((s.score||0)*100).toFixed(0)}%</span>
              <span style="font-size:11px;color:var(--text-dim)">${s.feedbackCount}条</span>
            </div>`).join('')}
        </div>
        ${report.highlights?.length ? `
        <div class="card" style="margin-top:8px">
          <div class="section-title" style="margin-bottom:8px">本月亮点</div>
          ${report.highlights.map(h => `<div style="font-size:13px;color:var(--text-secondary);margin-bottom:4px">✨ ${escapeHtml(h)}</div>`).join('')}
        </div>` : ''}`;
    }
  } catch (err) {
    trendEl.innerHTML = `<div class="card" style="color:var(--text-dim)">加载失败：${err.message}</div>`;
  }
}

document.getElementById('btn-refresh-evolution').addEventListener('click', loadEvolution);

// ===== Custom Safety Rules =====
async function loadCustomRules() {
  const rules = await api('/api/safety/custom-rules');
  const list = document.getElementById('custom-rules-list');
  if (!list) return;
  if (!rules?.length) {
    list.innerHTML = '<div style="color:var(--text-dim);font-size:12px">暂无自定义规则</div>';
    return;
  }
  list.innerHTML = rules.map(r => `
    <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border)">
      <span class="tag ${r.action==='block'?'tag-urgent':'tag-important'}" style="font-size:11px">${r.action==='block'?'拦截':'警告'}</span>
      <span style="font-size:12px;font-weight:500;flex:1">${escapeHtml(r.name)}</span>
      <span style="font-size:11px;color:var(--text-dim);font-family:monospace">${escapeHtml(r.pattern)}</span>
      <button class="btn-secondary btn-del-rule" data-id="${r.id}" style="padding:2px 8px;font-size:11px;color:var(--data-red)">删除</button>
    </div>`).join('');
  list.querySelectorAll('.btn-del-rule').forEach(btn => {
    btn.addEventListener('click', async () => {
      await api(`/api/safety/custom-rules/${btn.dataset.id}`, { method: 'DELETE' });
      loadCustomRules();
    });
  });
}

document.getElementById('btn-add-rule')?.addEventListener('click', async () => {
  const name = document.getElementById('rule-name').value.trim();
  const pattern = document.getElementById('rule-pattern').value.trim();
  const action = document.getElementById('rule-action').value;
  if (!name || !pattern) return;
  await api('/api/safety/custom-rules', { method: 'POST', body: { name, pattern, action } });
  document.getElementById('rule-name').value = '';
  document.getElementById('rule-pattern').value = '';
  loadCustomRules();
});

// ===== Notification Preferences =====
async function loadNotifPrefs() {
  const prefs = await api('/api/proactive/preferences');
  if (!prefs) return;
  const toggleBtn = document.getElementById('btn-notif-toggle');
  if (toggleBtn) {
    toggleBtn.textContent = prefs.enabled ? '已启用' : '已禁用';
    toggleBtn.className = `btn-secondary${prefs.enabled ? ' btn-active' : ''}`;
  }
  const qs = document.getElementById('notif-quiet-start');
  const qe = document.getElementById('notif-quiet-end');
  const bt = document.getElementById('notif-briefing-time');
  const md = document.getElementById('notif-max-daily');
  if (qs) qs.value = prefs.quietHoursStart || '22:00';
  if (qe) qe.value = prefs.quietHoursEnd || '07:00';
  if (bt) bt.value = prefs.briefingTime || '08:00';
  if (md) md.value = prefs.maxDailyNotifications || 10;
}

document.getElementById('btn-notif-toggle')?.addEventListener('click', async () => {
  const prefs = await api('/api/proactive/preferences');
  await api('/api/proactive/preferences', { method: 'POST', body: { ...prefs, enabled: !prefs.enabled } });
  loadNotifPrefs();
});

document.getElementById('btn-save-notif-prefs')?.addEventListener('click', async () => {
  const prefs = await api('/api/proactive/preferences');
  const updated = {
    ...prefs,
    quietHoursStart: document.getElementById('notif-quiet-start').value,
    quietHoursEnd: document.getElementById('notif-quiet-end').value,
    briefingTime: document.getElementById('notif-briefing-time').value,
    maxDailyNotifications: Number(document.getElementById('notif-max-daily').value),
  };
  await api('/api/proactive/preferences', { method: 'POST', body: updated });
  const saved = document.getElementById('notif-prefs-saved');
  saved.style.display = 'inline';
  setTimeout(() => { saved.style.display = 'none'; }, 2000);
});

// ===== Audit Logs =====
async function loadAuditLogs() {
  const filterType = document.getElementById('audit-filter-type')?.value || '';
  const [summary, logs] = await Promise.all([
    api('/api/audit/summary'),
    api(`/api/audit/logs${filterType ? `?eventType=${filterType}` : ''}`),
  ]);

  // Summary grid
  const summaryEl = document.getElementById('audit-summary');
  if (summaryEl && summary) {
    summaryEl.innerHTML = [
      ['总事件', summary.totalEvents ?? 0],
      ['安全拦截', summary.safetyBlocks ?? 0],
      ['敏感建议', summary.sensitiveAdvice ?? 0],
      ['注入检测', summary.promptInjections ?? 0],
    ].map(([label, value]) => `
      <div class="stat-card">
        <div class="label">${label}</div>
        <div class="value">${value}</div>
      </div>`).join('');
  }

  // Logs list
  const logsEl = document.getElementById('audit-logs-list');
  if (!logsEl) return;
  if (!logs?.length) {
    logsEl.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">暂无审计日志</div>';
    return;
  }
  const EVENT_LABELS = { safety_block: ['🛡️ 安全拦截', 'tag-urgent'], sensitive_advice: ['💡 敏感建议', 'tag-important'], prompt_injection: ['⚠️ 注入检测', 'tag-urgent'] };
  logsEl.innerHTML = logs.slice(0, 50).map(log => {
    const [label, cls] = EVENT_LABELS[log.eventType] || ['📋 事件', 'tag-normal'];
    const details = log.details || {};
    const snippet = details.sanitizedSnippet || details.responseSnippet || details.disclaimerType || '';
    return `
      <div class="card" style="padding:10px 14px">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
          <span class="tag ${cls}" style="font-size:11px">${label}</span>
          <span style="font-size:11px;color:var(--text-dim);margin-left:auto">${new Date(log.timestamp).toLocaleString('zh-CN')}</span>
        </div>
        ${snippet ? `<div style="font-size:12px;color:var(--text-secondary)">${escapeHtml(snippet.slice(0,100))}</div>` : ''}
        ${details.sessionId ? `<div style="font-size:11px;color:var(--text-dim);margin-top:2px">会话: ${details.sessionId}</div>` : ''}
      </div>`;
  }).join('');
}

document.getElementById('btn-refresh-audit')?.addEventListener('click', loadAuditLogs);
document.getElementById('audit-filter-type')?.addEventListener('change', loadAuditLogs);

document.getElementById('btn-export-audit-json')?.addEventListener('click', () => {
  window.open('/api/audit/export?format=json', '_blank');
});
document.getElementById('btn-export-audit-csv')?.addEventListener('click', () => {
  window.open('/api/audit/export?format=csv', '_blank');
});

// ===== Init =====
(async function init() {
  await createSession();
  loadSessions();
  loadNotifPrefs();
})();

// ===== 科研面板 =====

const CATEGORY_ICONS = { file: '📁', shell: '⚡', web: '🌐', research: '🔬', plot: '📊', memory: '🧠', system: '⚙️' };

async function loadResearchPanel() {
  loadPaperBananaStatus();
  loadSkillsList();
}

// ===== PaperBanana 状态 =====
async function loadPaperBananaStatus() {
  const badge = document.getElementById('pb-status-badge');
  const hint = document.getElementById('pb-install-hint');
  try {
    const s = await api('/api/research/paperbanana/status');
    if (s.installed) {
      badge.textContent = `🍌 PaperBanana ${s.version || '已安装'}`;
      badge.style.background = 'rgba(16,163,127,0.15)';
      badge.style.color = 'var(--data-green)';
      hint.style.display = 'none';
    } else {
      badge.textContent = '🍌 PaperBanana 未安装';
      badge.style.background = 'rgba(239,68,68,0.1)';
      badge.style.color = 'var(--data-red)';
      hint.style.display = 'block';
      hint.innerHTML = `
        <strong>安装 PaperBanana</strong> 以启用学术图表生成：<br>
        <code style="background:var(--bg);padding:2px 6px;border-radius:4px">pip install paperbanana</code><br>
        <span style="margin-top:4px;display:block">还需配置 API Key：
          <code>OPENAI_API_KEY=xxx</code> 或 <code>GOOGLE_API_KEY=xxx</code>（Gemini 免费）
        </span>`;
    }
    if (!s.hasOpenAIKey && !s.hasGeminiKey && s.installed) {
      badge.textContent += ' · 未配置 API Key';
    }
  } catch (e) {
    badge.textContent = '🍌 PaperBanana 状态未知';
  }
}

// ===== 论文搜索 =====
document.getElementById('btn-research-search').addEventListener('click', async () => {
  const query = document.getElementById('research-query').value.trim();
  if (!query) return;
  const source = document.getElementById('research-source').value;
  const limit = document.getElementById('research-limit').value;
  const btn = document.getElementById('btn-research-search');
  const list = document.getElementById('research-results');
  btn.disabled = true; btn.textContent = '搜索中…';
  list.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">搜索中…</div>';
  try {
    const papers = await api(`/api/research/search?q=${encodeURIComponent(query)}&source=${source}&limit=${limit}`);
    if (!papers?.length) {
      list.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">未找到相关论文</div>';
    } else {
      list.innerHTML = papers.map(p => `
        <div class="card" style="padding:12px 14px">
          <div style="font-size:13.5px;font-weight:500;margin-bottom:4px;line-height:1.4">${escapeHtml(p.title)}</div>
          <div style="font-size:12px;color:var(--text-dim);margin-bottom:6px">
            ${escapeHtml((p.authors || []).slice(0,3).join(', '))}${p.authors?.length > 3 ? ' 等' : ''}
            ${p.year ? ` · ${p.year}` : ''}
            ${p.venue ? ` · ${escapeHtml(p.venue)}` : ''}
            ${p.citationCount != null ? ` · 引用 ${p.citationCount}` : ''}
          </div>
          ${p.abstract ? `<div style="font-size:12px;color:var(--text-secondary);line-height:1.5;margin-bottom:6px">${escapeHtml(p.abstract.slice(0, 200))}${p.abstract.length > 200 ? '…' : ''}</div>` : ''}
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <span class="tag tag-blue">${p.source === 'arxiv' ? 'arXiv' : 'S2'}</span>
            ${p.url ? `<a href="${p.url}" target="_blank" style="font-size:11px;color:var(--accent)">查看原文 →</a>` : ''}
            ${p.id && p.source === 'semantic_scholar' ? `<button class="btn-secondary" onclick="fillPaperId('${p.id}')" style="padding:2px 8px;font-size:11px">分析引用</button>` : ''}
          </div>
        </div>`).join('');
      // Auto-analyze trends
      try {
        const insights = await api('/api/research/analyze', { method: 'POST', body: { papers } });
        const trendsEl = document.getElementById('research-trends');
        if (insights?.length) {
          trendsEl.innerHTML = `
            <div class="card" style="padding:12px 14px;margin-top:8px">
              <div class="section-title" style="margin-bottom:8px">趋势分析</div>
              <div style="font-size:13px;color:var(--text-secondary);line-height:1.6">${escapeHtml(insights[0].trendSummary)}</div>
              ${insights[0].relatedTopics?.length ? `<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">${insights[0].relatedTopics.map(t => `<span class="tag tag-blue">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
            </div>`;
        }
      } catch (_) {}
    }
  } catch (e) {
    list.innerHTML = `<div class="card" style="color:var(--data-red);font-size:13px">搜索失败：${escapeHtml(e.message)}</div>`;
  }
  btn.disabled = false; btn.textContent = '搜索';
});

document.getElementById('research-query').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('btn-research-search').click();
});

window.fillPaperId = function(id) {
  document.getElementById('research-paper-id').value = id;
};

document.getElementById('btn-research-citations').addEventListener('click', async () => {
  const id = document.getElementById('research-paper-id').value.trim();
  if (!id) return;
  const list = document.getElementById('research-citation-results');
  list.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">加载中…</div>';
  try {
    const papers = await api(`/api/research/paper/${encodeURIComponent(id)}/citations`);
    renderCitationList(list, papers, '引用该文的论文');
  } catch (e) {
    list.innerHTML = `<div class="card" style="color:var(--data-red);font-size:13px">加载失败：${escapeHtml(e.message)}</div>`;
  }
});

document.getElementById('btn-research-references').addEventListener('click', async () => {
  const id = document.getElementById('research-paper-id').value.trim();
  if (!id) return;
  const list = document.getElementById('research-citation-results');
  list.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">加载中…</div>';
  try {
    const papers = await api(`/api/research/paper/${encodeURIComponent(id)}/references`);
    renderCitationList(list, papers, '参考文献');
  } catch (e) {
    list.innerHTML = `<div class="card" style="color:var(--data-red);font-size:13px">加载失败：${escapeHtml(e.message)}</div>`;
  }
});

function renderCitationList(el, papers, label) {
  if (!papers?.length) {
    el.innerHTML = `<div class="card" style="color:var(--text-dim);font-size:13px">暂无${label}</div>`;
    return;
  }
  el.innerHTML = `<div style="font-size:12px;color:var(--text-dim);margin-bottom:6px">${label}（${papers.length} 篇）</div>` +
    papers.map(p => `
      <div class="card" style="padding:10px 12px">
        <div style="font-size:13px;font-weight:500">${escapeHtml(p.title || '(无标题)')}</div>
        <div style="font-size:11px;color:var(--text-dim);margin-top:2px">
          ${escapeHtml((p.authors || []).slice(0,2).join(', '))}
          ${p.year ? ` · ${p.year}` : ''}
          ${p.citationCount != null ? ` · 引用 ${p.citationCount}` : ''}
        </div>
      </div>`).join('');
}

// ===== PaperBanana 图表生成 =====
document.getElementById('btn-pb-generate').addEventListener('click', async () => {
  const methodText = document.getElementById('pb-method-text').value.trim();
  const caption = document.getElementById('pb-caption').value.trim();
  if (!methodText || !caption) { showKBToast('❌ 请填写方法描述和图表标题', true); return; }
  const btn = document.getElementById('btn-pb-generate');
  const resultEl = document.getElementById('pb-result');
  btn.disabled = true; btn.textContent = '生成中…（约1-2分钟）';
  resultEl.innerHTML = '<div class="ai-advice-box loading">PaperBanana 多智能体协作中：Retriever → Planner → Stylist → Visualizer → Critic…</div>';
  try {
    const res = await fetch('/api/research/paperbanana/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        methodText, caption,
        type: document.getElementById('pb-type').value,
        provider: document.getElementById('pb-provider').value,
        optimize: document.getElementById('pb-optimize').checked,
        autoRefine: document.getElementById('pb-auto').checked,
      }),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      resultEl.innerHTML = `<div class="card" style="color:var(--data-red);font-size:13px">
        ❌ ${escapeHtml(data.error || '生成失败')}
        ${data.installHint ? `<br><code style="font-size:11px">${escapeHtml(data.installHint)}</code>` : ''}
      </div>`;
    } else {
      resultEl.innerHTML = `
        <div class="card" style="padding:12px 14px">
          <div style="font-size:13px;color:var(--data-green);margin-bottom:8px">✅ 图表生成成功${data.pages ? `（${data.pages} 页）` : ''}</div>
          <img src="data:image/png;base64,${data.imageBase64}" style="max-width:100%;border-radius:8px;border:1px solid var(--border)" alt="Generated diagram">
          <div style="margin-top:8px;display:flex;gap:8px">
            <a href="data:image/png;base64,${data.imageBase64}" download="diagram.png" class="btn-primary" style="padding:5px 14px;font-size:12px;text-decoration:none">下载图片</a>
          </div>
        </div>`;
    }
  } catch (e) {
    resultEl.innerHTML = `<div class="card" style="color:var(--data-red);font-size:13px">❌ ${escapeHtml(e.message)}</div>`;
  }
  btn.disabled = false; btn.textContent = '生成图表';
});

document.getElementById('btn-pb-plot-code').addEventListener('click', async () => {
  const description = document.getElementById('pb-method-text').value.trim() || document.getElementById('pb-caption').value.trim();
  if (!description) { showKBToast('❌ 请先填写描述', true); return; }
  const resultEl = document.getElementById('pb-result');
  try {
    const res = await api('/api/research/paperbanana/plot-code', { method: 'POST', body: { description } });
    resultEl.innerHTML = `
      <div class="card" style="padding:12px 14px">
        <div style="font-size:12px;color:var(--text-dim);margin-bottom:6px">Python 绘图代码（可在本地执行）：</div>
        <pre style="font-size:11px;background:var(--bg-secondary);padding:10px;border-radius:6px;overflow-x:auto;white-space:pre-wrap">${escapeHtml(res.code)}</pre>
        <button onclick="navigator.clipboard.writeText(${JSON.stringify(res.code)})" class="btn-secondary" style="margin-top:6px;padding:4px 10px;font-size:11px">复制代码</button>
      </div>`;
  } catch (e) {
    resultEl.innerHTML = `<div class="card" style="color:var(--data-red);font-size:13px">❌ ${escapeHtml(e.message)}</div>`;
  }
});

// ===== AgentSkills =====
async function loadSkillsList() {
  const skills = await api('/api/skills');
  const list = document.getElementById('skills-list');
  const select = document.getElementById('skill-select');
  if (!skills?.length) {
    list.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">暂无 Skills</div>';
    return;
  }
  list.innerHTML = skills.map(s => `
    <div class="card" style="display:flex;align-items:center;gap:10px;padding:10px 12px">
      <span style="font-size:16px">${CATEGORY_ICONS[s.category] || '🔧'}</span>
      <div style="flex:1">
        <div style="font-size:13px;font-weight:500">${escapeHtml(s.name)}</div>
        <div style="font-size:11px;color:var(--text-dim)">${escapeHtml(s.description)}</div>
      </div>
      <span class="tag tag-blue" style="font-size:10px">${s.category}</span>
    </div>`).join('');
  select.innerHTML = skills.map(s => `<option value="${s.id}">${CATEGORY_ICONS[s.category] || '🔧'} ${escapeHtml(s.name)}</option>`).join('');
  // Show default args hint when skill changes
  select.addEventListener('change', () => {
    const skill = skills.find(s => s.id === select.value);
    if (!skill) return;
    const example = {};
    skill.params.forEach(p => { if (p.required) example[p.name] = p.type === 'array' ? [] : ''; });
    document.getElementById('skill-args').value = JSON.stringify(example, null, 2);
  });
  select.dispatchEvent(new Event('change'));
}

document.getElementById('btn-skill-run').addEventListener('click', async () => {
  const skillId = document.getElementById('skill-select').value;
  const argsText = document.getElementById('skill-args').value.trim();
  const resultEl = document.getElementById('skill-result');
  let args = {};
  if (argsText) {
    try { args = JSON.parse(argsText); }
    catch { resultEl.innerHTML = '<div class="card" style="color:var(--data-red);font-size:13px">❌ 参数 JSON 格式错误</div>'; return; }
  }
  const btn = document.getElementById('btn-skill-run');
  btn.disabled = true; btn.textContent = '执行中…';
  try {
    const result = await api(`/api/skills/${skillId}/execute`, { method: 'POST', body: args });
    if (result.success) {
      const output = typeof result.output === 'string' ? result.output : JSON.stringify(result.output, null, 2);
      resultEl.innerHTML = `
        <div class="card" style="padding:10px 12px">
          <div style="font-size:12px;color:var(--data-green);margin-bottom:4px">✅ 执行成功</div>
          <pre style="font-size:11px;background:var(--bg-secondary);padding:8px;border-radius:6px;overflow-x:auto;white-space:pre-wrap;max-height:300px">${escapeHtml(output)}</pre>
        </div>`;
    } else {
      resultEl.innerHTML = `<div class="card" style="color:var(--data-red);font-size:13px">❌ ${escapeHtml(result.error || '执行失败')}</div>`;
    }
  } catch (e) {
    resultEl.innerHTML = `<div class="card" style="color:var(--data-red);font-size:13px">❌ ${escapeHtml(e.message)}</div>`;
  }
  btn.disabled = false; btn.textContent = '执行';
});


// ===== 知识导师面板 =====
function loadTutorPanel() {
  // 面板加载时无需预加载数据，按需触发
}

document.getElementById('btn-tutor-solve')?.addEventListener('click', async () => {
  const subject = document.getElementById('tutor-subject').value.trim() || '通用';
  const problem = document.getElementById('tutor-problem').value.trim();
  if (!problem) return;
  const el = document.getElementById('tutor-solution');
  el.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">引导生成中…</div>';
  try {
    const res = await api('/api/tutor/solve', { method: 'POST', body: { problem, subject } });
    if (res.error) { el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(res.error)}</div>`; return; }
    const steps = res.steps || [];
    const hints = res.hints || [];
    const questions = res.guidingQuestions || [];
    el.innerHTML = `
      <div class="card" style="padding:14px 16px">
        <div style="font-size:13px;font-weight:600;color:var(--accent);margin-bottom:10px">📖 解题引导步骤</div>
        ${steps.map(s => `
          <div style="margin-bottom:10px;padding:8px 12px;background:var(--bg-secondary);border-radius:8px;border-left:3px solid var(--accent)">
            <div style="font-size:12px;font-weight:600;color:var(--accent)">步骤 ${s.stepNumber}</div>
            <div style="font-size:13px;margin:4px 0">${escapeHtml(s.description)}</div>
            <div style="font-size:12px;color:var(--text-dim)">💡 ${escapeHtml(s.hint)}</div>
            <div style="font-size:12px;color:var(--text-secondary);margin-top:4px">🤔 ${escapeHtml(s.thinkingPrompt)}</div>
          </div>`).join('')}
        ${hints.length ? `<div style="margin-top:10px"><div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:6px">提示</div>
          ${hints.map(h => `<div style="font-size:12px;color:var(--text-dim);margin-bottom:3px">▸ ${escapeHtml(h)}</div>`).join('')}</div>` : ''}
        ${questions.length ? `<div style="margin-top:10px"><div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:6px">引导问题</div>
          ${questions.map(q => `<div style="font-size:12px;color:var(--text-dim);margin-bottom:3px">❓ ${escapeHtml(q)}</div>`).join('')}</div>` : ''}
      </div>`;
  } catch (e) {
    el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(e.message)}</div>`;
  }
});

document.getElementById('btn-tutor-analyze')?.addEventListener('click', async () => {
  const subject = document.getElementById('tutor-weak-subject').value.trim();
  const raw = document.getElementById('tutor-weak-points').value.trim();
  if (!subject || !raw) return;
  const weakPoints = raw.split(',').map(s => s.trim()).filter(Boolean);
  const el = document.getElementById('tutor-weak-result');
  el.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">分析中…</div>';
  try {
    const res = await api('/api/tutor/weak-points', { method: 'POST', body: { subject, weakPoints } });
    if (res.error) { el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(res.error)}</div>`; return; }
    const analyses = Array.isArray(res) ? res : [res];
    el.innerHTML = analyses.map(a => `
      <div class="card" style="padding:12px 14px">
        <div style="font-size:13px;font-weight:600;margin-bottom:8px">📊 ${escapeHtml(a.subject)} — 薄弱点分析</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
          ${(a.priority || []).map((p, i) => `<span class="tag ${i===0?'tag-urgent':i===1?'tag-important':'tag-normal'}">${escapeHtml(p)}</span>`).join('')}
        </div>
        <div style="font-size:12px;color:var(--text-dim)">优先级排序：${(a.priority || []).join(' → ')}</div>
      </div>`).join('');
  } catch (e) {
    el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(e.message)}</div>`;
  }
});

document.getElementById('btn-tutor-plan')?.addEventListener('click', async () => {
  const name = document.getElementById('tutor-plan-name').value.trim();
  const grade = document.getElementById('tutor-plan-grade').value.trim();
  const raw = document.getElementById('tutor-plan-subjects').value.trim();
  if (!name || !raw) return;
  const subjects = raw.split(',').map(s => s.trim()).filter(Boolean);
  const el = document.getElementById('tutor-plan-result');
  el.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">生成中…</div>';
  try {
    const res = await api('/api/tutor/plan', { method: 'POST', body: { name, grade, subjects } });
    if (res.error) { el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(res.error)}</div>`; return; }
    el.innerHTML = `
      <div class="card" style="padding:14px 16px">
        <div style="font-size:13px;font-weight:600;color:var(--accent);margin-bottom:8px">📅 ${escapeHtml(res.studentName || name)} 的学习计划（${escapeHtml(res.duration || '4周')}）</div>
        <div style="margin-bottom:8px">${(res.goals || []).map(g => `<div style="font-size:12px;color:var(--text-secondary);margin-bottom:3px">✓ ${escapeHtml(g)}</div>`).join('')}</div>
        <div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:6px">每周安排</div>
        <div style="display:flex;flex-direction:column;gap:4px">
          ${(res.weeklySchedule || []).map(w => `
            <div style="display:flex;align-items:center;gap:8px;font-size:12px;padding:4px 8px;background:var(--bg-secondary);border-radius:6px">
              <span style="color:var(--accent);font-weight:600;min-width:28px">${escapeHtml(w.day)}</span>
              <span class="tag tag-blue">${escapeHtml(w.subject)}</span>
              <span style="flex:1;color:var(--text-secondary)">${escapeHtml(w.topic)}</span>
              <span style="color:var(--text-dim)">${w.duration}分钟</span>
            </div>`).join('')}
        </div>
      </div>`;
  } catch (e) {
    el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(e.message)}</div>`;
  }
});

// ===== 儿童教育面板 =====
let activeChildId = null;

function loadChildPanel() {
  loadChildList();
}

async function loadChildList() {
  const el = document.getElementById('child-list');
  try {
    const children = await api('/api/child/list');
    if (!children?.length) {
      el.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">暂无儿童档案，填写上方信息添加</div>';
      return;
    }
    el.innerHTML = children.map(c => `
      <div class="card" style="display:flex;align-items:center;gap:10px;cursor:pointer${c.id===activeChildId?';border-color:var(--accent)':''}" data-childid="${c.id}">
        <span style="font-size:20px">👶</span>
        <div style="flex:1">
          <div style="font-size:13.5px;font-weight:500">${escapeHtml(c.name)}</div>
          <div style="font-size:12px;color:var(--text-dim)">${c.age}岁 · ${escapeHtml(c.educationStage||'')} · 兴趣：${(c.interests||[]).join('、')||'未填写'}</div>
        </div>
        <button class="btn-secondary btn-delete-child" data-childid="${c.id}" style="padding:3px 8px;font-size:11px;color:var(--data-red)">删除</button>
      </div>`).join('');
    el.querySelectorAll('.card[data-childid]').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.classList.contains('btn-delete-child')) return;
        openChild(card.dataset.childid, card.querySelector('.value, div > div')?.textContent || '');
      });
    });
    el.querySelectorAll('.btn-delete-child').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        await api(`/api/child/${btn.dataset.childid}`, { method: 'DELETE' });
        if (activeChildId === btn.dataset.childid) closeChild();
        loadChildList();
      });
    });
  } catch (e) {
    el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(e.message)}</div>`;
  }
}

function openChild(childId, name) {
  activeChildId = childId;
  document.getElementById('child-active-name').textContent = name;
  document.getElementById('child-active-section').style.display = 'block';
  document.getElementById('child-result').innerHTML = '';
  loadChildList();
}

function closeChild() {
  activeChildId = null;
  document.getElementById('child-active-section').style.display = 'none';
  document.getElementById('child-result').innerHTML = '';
}

document.getElementById('btn-child-add')?.addEventListener('click', async () => {
  const name = document.getElementById('child-name').value.trim();
  const age = parseInt(document.getElementById('child-age').value);
  const interests = document.getElementById('child-interests').value.split(',').map(s=>s.trim()).filter(Boolean);
  const strengths = document.getElementById('child-strengths').value.split(',').map(s=>s.trim()).filter(Boolean);
  if (!name || isNaN(age)) return;
  const stage = age < 3 ? '婴幼儿' : age < 6 ? '学前' : age < 12 ? '小学' : age < 15 ? '初中' : '高中';
  await api('/api/child', { method: 'POST', body: { name, age, interests, strengths, educationStage: stage } });
  document.getElementById('child-name').value = '';
  document.getElementById('child-age').value = '';
  document.getElementById('child-interests').value = '';
  document.getElementById('child-strengths').value = '';
  loadChildList();
});

document.getElementById('btn-child-close')?.addEventListener('click', closeChild);

document.getElementById('btn-child-plan')?.addEventListener('click', async () => {
  if (!activeChildId) return;
  const el = document.getElementById('child-result');
  el.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">生成教育规划中…</div>';
  try {
    const plan = await api(`/api/child/${activeChildId}/plan`);
    if (plan.error) { el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(plan.error)}</div>`; return; }
    el.innerHTML = `
      <div class="card" style="padding:14px 16px">
        <div style="font-size:13px;font-weight:600;color:var(--accent);margin-bottom:10px">📋 教育规划 — ${escapeHtml(plan.stage||'')}</div>
        <div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:6px">发展目标</div>
        ${(plan.developmentGoals||[]).map(g=>`
          <div style="margin-bottom:8px;padding:8px 10px;background:var(--bg-secondary);border-radius:6px">
            <div style="font-size:12px;font-weight:600;color:var(--accent)">${escapeHtml(g.domain)}</div>
            <div style="font-size:12px;margin:3px 0">${escapeHtml(g.goal)}</div>
            <div style="font-size:11px;color:var(--text-dim)">${(g.strategies||[]).map(s=>`▸ ${s}`).join(' · ')}</div>
          </div>`).join('')}
        <div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin:10px 0 6px">正向教育建议</div>
        ${(plan.parentingTips||[]).map(t=>`<div style="font-size:12px;color:var(--text-dim);margin-bottom:3px">💚 ${escapeHtml(t)}</div>`).join('')}
        ${plan.redFlags?.length ? `<div style="margin-top:8px;padding:8px 10px;background:rgba(239,68,68,0.08);border-radius:6px;border-left:3px solid var(--data-red)">
          ${plan.redFlags.map(f=>`<div style="font-size:12px;color:var(--data-red)">⚠️ ${escapeHtml(f)}</div>`).join('')}</div>` : ''}
      </div>`;
  } catch (e) {
    el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(e.message)}</div>`;
  }
});

document.getElementById('btn-child-milestones')?.addEventListener('click', async () => {
  if (!activeChildId) return;
  const el = document.getElementById('child-result');
  el.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">加载里程碑…</div>';
  try {
    const milestones = await api(`/api/child/${activeChildId}/milestones`);
    const STATUS_COLOR = { upcoming: 'var(--text-dim)', current: 'var(--accent)', achieved: 'var(--data-green)', concern: 'var(--data-red)' };
    const STATUS_LABEL = { upcoming: '待达成', current: '进行中', achieved: '✅ 已达成', concern: '⚠️ 需关注' };
    el.innerHTML = `<div class="card" style="padding:14px 16px">
      <div style="font-size:13px;font-weight:600;color:var(--accent);margin-bottom:10px">🎯 发展里程碑</div>
      ${(milestones||[]).map(m=>`
        <div style="display:flex;align-items:flex-start;gap:10px;margin-bottom:8px;padding:8px 10px;background:var(--bg-secondary);border-radius:6px">
          <div style="flex:1">
            <div style="font-size:12px;font-weight:600">${escapeHtml(m.milestone)}</div>
            <div style="font-size:11px;color:var(--text-dim);margin-top:2px">${escapeHtml(m.description)}</div>
            ${(m.activities||[]).length ? `<div style="font-size:11px;color:var(--text-secondary);margin-top:3px">活动：${m.activities.join('、')}</div>` : ''}
          </div>
          <span style="font-size:11px;color:${STATUS_COLOR[m.status]||'var(--text-dim)'};white-space:nowrap">${STATUS_LABEL[m.status]||m.status}</span>
        </div>`).join('')}
    </div>`;
  } catch (e) {
    el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(e.message)}</div>`;
  }
});

document.getElementById('btn-child-activities')?.addEventListener('click', async () => {
  if (!activeChildId) return;
  const el = document.getElementById('child-result');
  el.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">推荐活动中…</div>';
  try {
    const activities = await api(`/api/child/${activeChildId}/activities`);
    el.innerHTML = `<div class="card" style="padding:14px 16px">
      <div style="font-size:13px;font-weight:600;color:var(--accent);margin-bottom:10px">🎨 活动推荐</div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${(activities||[]).map(a=>`
          <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:var(--bg-secondary);border-radius:6px">
            <span class="tag tag-blue" style="font-size:10px">${escapeHtml(a.category)}</span>
            <span style="font-size:13px;font-weight:500;flex:1">${escapeHtml(a.name)}</span>
            <span style="font-size:11px;color:var(--text-dim)">${escapeHtml(a.reason)}</span>
          </div>`).join('')}
      </div>
    </div>`;
  } catch (e) {
    el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(e.message)}</div>`;
  }
});

document.getElementById('btn-child-intelligence')?.addEventListener('click', async () => {
  if (!activeChildId) return;
  const el = document.getElementById('child-result');
  el.innerHTML = '<div class="card" style="color:var(--text-dim);font-size:13px">评估中…</div>';
  try {
    const profile = await api(`/api/child/${activeChildId}/intelligence`);
    if (profile.error) { el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(profile.error)}</div>`; return; }
    const INTEL_LABELS = {
      linguistic:'语言', logical_math:'逻辑数学', spatial:'空间', musical:'音乐',
      bodily_kinesthetic:'身体运动', interpersonal:'人际', intrapersonal:'自我认知', naturalist:'自然探索'
    };
    const scores = profile.scores || {};
    const dominant = profile.dominantIntelligences || [];
    el.innerHTML = `<div class="card" style="padding:14px 16px">
      <div style="font-size:13px;font-weight:600;color:var(--accent);margin-bottom:10px">🧠 多元智能评估（Gardner 8维度）</div>
      <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:12px">
        ${Object.entries(scores).map(([k,v])=>{
          const pct = Math.round(v*10);
          const isDom = dominant.includes(k);
          return `<div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:12px;min-width:60px;color:${isDom?'var(--accent)':'var(--text-secondary)'}">${INTEL_LABELS[k]||k}</span>
            <div style="flex:1;height:8px;background:var(--bg-secondary);border-radius:4px;overflow:hidden">
              <div style="width:${pct}%;height:100%;background:${isDom?'var(--accent)':'var(--border-mid, #30363d)'};border-radius:4px;transition:width 0.3s"></div>
            </div>
            <span style="font-size:11px;color:var(--text-dim);min-width:24px">${Number(v).toFixed(1)}</span>
          </div>`;
        }).join('')}
      </div>
      <div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:6px">学习风格建议</div>
      ${(profile.learningStyleSuggestions||[]).map(s=>`<div style="font-size:12px;color:var(--text-dim);margin-bottom:3px">💡 ${escapeHtml(s)}</div>`).join('')}
      ${profile.careerPathHints?.length ? `<div style="font-size:12px;font-weight:600;color:var(--text-secondary);margin:8px 0 4px">未来方向参考</div>
        ${profile.careerPathHints.map(h=>`<div style="font-size:12px;color:var(--text-dim);margin-bottom:3px">🚀 ${escapeHtml(h)}</div>`).join('')}` : ''}
    </div>`;
  } catch (e) {
    el.innerHTML = `<div class="card" style="color:var(--data-red)">${escapeHtml(e.message)}</div>`;
  }
});

document.getElementById('btn-child-advice')?.addEventListener('click', async () => {
  const question = document.getElementById('child-question').value.trim();
  if (!question) return;
  const el = document.getElementById('child-advice-result');
  el.className = 'ai-advice-box loading';
  el.textContent = 'AI 分析中…';
  el.classList.remove('hidden');
  try {
    const res = await api('/api/child/advice', { method: 'POST', body: { question } });
    el.className = 'ai-advice-box';
    el.textContent = res.advice || res.content || '暂无建议';
  } catch (e) {
    el.className = 'ai-advice-box';
    el.textContent = `获取建议失败：${e.message}`;
  }
});
