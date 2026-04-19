/* ============================================================
   CareerPulse — app.js
   Handles: navigation, chatbot UI + API calls, misc interactions
   ============================================================ */

// ── CONFIG ──────────────────────────────────────────────────
const BACKEND_URL = 'http://localhost:3001';  // Change if deploying

// ── STATE ───────────────────────────────────────────────────
let chatHistory = [];        // {role, content}[]
let isBotTyping  = false;
let sidebarOpen  = false;
let chatOpen     = false;

// ── DOM REFS ────────────────────────────────────────────────
const sidebar       = document.getElementById('sidebar');
const overlay       = document.getElementById('overlay');
const hamburger     = document.getElementById('hamburger');
const chatbotPanel  = document.getElementById('chatbotPanel');
const chatbotToggle = document.getElementById('chatbotToggle');
const chatMessages  = document.getElementById('chatMessages');
const chatInput     = document.getElementById('chatInput');
const sendBtn       = document.getElementById('sendBtn');
const chatSugg      = document.getElementById('chatSuggestions');
const pageTitle     = document.getElementById('pageTitle');
const notifBtn      = document.getElementById('notifBtn');

// ── PAGE NAVIGATION ─────────────────────────────────────────
const pageTitles = {
  home:        'Dashboard',
  explore:     'Explore Exams',
  preparation: 'Preparation Hub',
  profile:     'My Profile',
  settings:    'Settings',
};

function navigateTo(page) {
  // Hide all pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  // Show target
  const target = document.getElementById('page-' + page);
  if (target) target.classList.add('active');

  // Update sidebar nav
  document.querySelectorAll('.nav-item').forEach(n => {
    n.classList.toggle('active', n.dataset.page === page);
  });

  // Update topbar title
  pageTitle.textContent = pageTitles[page] || page;

  // Close sidebar on mobile
  if (window.innerWidth <= 768) closeSidebar();
}

// Sidebar nav click
document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', e => {
    e.preventDefault();
    navigateTo(item.dataset.page);
  });
});

// Filter buttons in explore page
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  });
});

// ── SIDEBAR TOGGLE (mobile) ──────────────────────────────────
hamburger.addEventListener('click', () => {
  sidebarOpen = !sidebarOpen;
  sidebar.classList.toggle('open', sidebarOpen);
  overlay.classList.toggle('show', sidebarOpen);
});

function closeSidebar() {
  sidebarOpen = false;
  sidebar.classList.remove('open');
  overlay.classList.remove('show');
}

// ── CHATBOT PANEL ────────────────────────────────────────────
chatbotToggle.addEventListener('click', toggleChat);

function toggleChat() {
  chatOpen = !chatOpen;
  chatbotPanel.classList.toggle('open', chatOpen);
  if (chatOpen) {
    setTimeout(() => chatInput.focus(), 320);
  }
}

function closeChat() {
  chatOpen = false;
  chatbotPanel.classList.remove('open');
}

// Close chat if clicking outside on mobile
overlay.addEventListener('click', () => {
  closeSidebar();
});

// ── CHAT: SEND MESSAGE ────────────────────────────────────────
async function sendMessage() {
  const text = chatInput.value.trim();
  if (!text || isBotTyping) return;

  // Hide suggestions after first user message
  if (chatSugg) chatSugg.style.display = 'none';

  // Add user message to UI
  appendMessage('user', text);

  // Clear input
  chatInput.value = '';
  autoResize(chatInput);

  // Add to history
  chatHistory.push({ role: 'user', content: text });

  // Show typing indicator
  const typingId = showTyping();
  isBotTyping = true;
  sendBtn.disabled = true;

  try {
    const response = await fetch(`${BACKEND_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: chatHistory }),
    });

    if (!response.ok) {
      throw new Error(`Server error: ${response.status}`);
    }

    const data = await response.json();
    const reply = data.reply || "Sorry, I couldn't get a response. Please try again.";

    // Remove typing indicator
    removeTyping(typingId);

    // Stream the reply text for effect
    await streamMessage(reply);

    // Add to history
    chatHistory.push({ role: 'assistant', content: reply });

  } catch (err) {
    removeTyping(typingId);
    const errMsg = err.message.includes('Failed to fetch')
      ? '⚠️ Cannot connect to backend. Make sure the server is running on port 3001.\n\nRun: `cd backend && node server.js`'
      : `⚠️ Error: ${err.message}`;
    appendMessage('bot', errMsg);
  } finally {
    isBotTyping = false;
    sendBtn.disabled = false;
    chatInput.focus();
  }
}

// ── CHAT: STREAM EFFECT ───────────────────────────────────────
async function streamMessage(text) {
  const msgEl = appendMessage('bot', '', true);
  const bubble = msgEl.querySelector('.msg-bubble');
  let displayed = '';

  for (let i = 0; i < text.length; i++) {
    displayed += text[i];
    bubble.innerHTML = formatMessage(displayed);
    scrollChatBottom();
    // Small delay for streaming effect (skip for long messages)
    if (text.length < 800 && i % 3 === 0) {
      await new Promise(r => setTimeout(r, 8));
    }
  }
  scrollChatBottom();
}

// ── CHAT: APPEND MESSAGE ─────────────────────────────────────
function appendMessage(role, text, returnEl = false) {
  const msgEl = document.createElement('div');
  msgEl.className = `chat-msg ${role}`;

  const avatar = document.createElement('div');
  avatar.className = `msg-avatar ${role === 'bot' ? 'bot-av' : 'user-av'}`;
  avatar.textContent = role === 'bot' ? '🤖' : 'A';

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';
  bubble.innerHTML = formatMessage(text);

  msgEl.appendChild(avatar);
  msgEl.appendChild(bubble);
  chatMessages.appendChild(msgEl);
  scrollChatBottom();

  if (returnEl) return msgEl;
}

// ── CHAT: FORMAT TEXT (markdown-lite) ─────────────────────────
function formatMessage(text) {
  if (!text) return '';
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`(.*?)`/g, '<code style="background:#1e2d45;padding:1px 5px;border-radius:4px;font-size:0.8em">$1</code>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br>')
    .replace(/^/, '<p>').replace(/$/, '</p>')
    .replace(/<p><\/p>/g, '');
}

// ── CHAT: TYPING INDICATOR ────────────────────────────────────
let typingCounter = 0;
function showTyping() {
  const id = 'typing-' + (++typingCounter);
  const el = document.createElement('div');
  el.className = 'chat-msg bot';
  el.id = id;
  el.innerHTML = `
    <div class="msg-avatar bot-av">🤖</div>
    <div class="typing-indicator">
      <div class="typing-dots">
        <span></span><span></span><span></span>
      </div>
    </div>`;
  chatMessages.appendChild(el);
  scrollChatBottom();
  return id;
}

function removeTyping(id) {
  const el = document.getElementById(id);
  if (el) el.remove();
}

// ── CHAT: SCROLL TO BOTTOM ────────────────────────────────────
function scrollChatBottom() {
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// ── CHAT: KEYBOARD HANDLER ────────────────────────────────────
function handleChatKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

// ── CHAT: SUGGESTION CHIPS ────────────────────────────────────
function sendSuggestion(el) {
  const text = el.textContent.replace(/^[^\s]+\s/, ''); // strip emoji
  chatInput.value = text;
  sendMessage();
}

// ── CHAT: CLEAR ───────────────────────────────────────────────
function clearChat() {
  chatHistory = [];
  chatMessages.innerHTML = '';
  appendMessage('bot', 'Chat cleared! How can I help you with your exam prep? 🎯');
  if (chatSugg) chatSugg.style.display = 'flex';
}

// ── TEXTAREA: AUTO RESIZE ─────────────────────────────────────
function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 100) + 'px';
}

// ── NOTIFICATIONS BUTTON ──────────────────────────────────────
notifBtn.addEventListener('click', () => {
  navigateTo('home');
  // Scroll to notifications card
  setTimeout(() => {
    const nc = document.querySelector('.notif-card');
    if (nc) nc.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 100);
});

// ── PROGRESS BAR ANIMATION ON LOAD ───────────────────────────
function animateProgressBars() {
  document.querySelectorAll('.prog-fill').forEach(fill => {
    const w = fill.style.width;
    fill.style.width = '0%';
    setTimeout(() => { fill.style.width = w; }, 200);
  });
}

// ── INIT ──────────────────────────────────────────────────────
window.addEventListener('load', () => {
  // Animate progress bars on first load
  setTimeout(animateProgressBars, 300);

  // Check if backend is reachable; show status
  checkBackendStatus();
});

async function checkBackendStatus() {
  try {
    const res = await fetch(`${BACKEND_URL}/health`, { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      console.log('%c✅ Backend connected', 'color: #22c55e; font-weight: bold;');
    }
  } catch {
    console.warn('%c⚠️ Backend not reachable. Chat will show connection error.', 'color: #f97316;');
  }
}

// ── MAKE navigateTo GLOBALLY ACCESSIBLE ──────────────────────
window.navigateTo  = navigateTo;
window.closeChat   = closeChat;
window.clearChat   = clearChat;
window.handleChatKey = handleChatKey;
window.autoResize  = autoResize;
window.sendMessage = sendMessage;
window.sendSuggestion = sendSuggestion;