if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

const KopurSound = (() => {
  let ctx = null;
  let enabled = localStorage.getItem('kopur_sound') !== 'off';

  function getCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function playPlop() {
    if (!enabled) return;
    const audio = getCtx();
    if (!audio) return;

    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const filter = audio.createBiquadFilter();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(215, now);
    osc.frequency.exponentialRampToValueAtTime(435, now + 0.065);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audio.destination);

    osc.start(now);
    osc.stop(now + 0.095);
  }

  function toggle() {
    enabled = !enabled;
    localStorage.setItem('kopur_sound', enabled ? 'on' : 'off');
    updateUI();
    if (enabled) playPlop();
  }

  function updateUI() {
    const icon = document.getElementById('sound-icon');
    const label = document.getElementById('sound-label');
    const wsBtn = document.getElementById('ws-sound-btn');
    if (icon) icon.textContent = enabled ? '🔊' : '🔇';
    if (label) label.textContent = enabled ? 'Sound On' : 'Muted';
    if (wsBtn) wsBtn.textContent = enabled ? '🔊' : '🔇';
  }

  return { playPlop, toggle, updateUI, getCtx };
})();

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-sound="true"], .btn, .ws-tab, .chip')) {
    KopurSound.playPlop();
  }
});

async function runLiquidSplash(canvasId, wordmarkId, onComplete, compact = false) {
  const canvas = document.getElementById(canvasId);
  const wordmark = document.getElementById(wordmarkId);
  if (!canvas || !wordmark) return;

  await document.fonts.ready;

  const ctx = canvas.getContext('2d');
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(300, Math.floor(rect.width || window.innerWidth));
  const h = Math.max(300, Math.floor(rect.height || window.innerHeight));
  canvas.width = w;
  canvas.height = h;

  wordmark.style.opacity = '0';

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');

  const computedFont = getComputedStyle(wordmark).fontSize;
  const fontSize = parseFloat(computedFont) || (compact ? 34 : 58);

  octx.fillStyle = '#FFFFFF';
  octx.font = `italic 800 ${fontSize}px 'Jost', Futura, sans-serif`;
  octx.textAlign = 'center';
  octx.textBaseline = 'middle';

  const letters = 'Kopur'.split('');
  const spacing = fontSize * 0.24;
  const widths = letters.map((ch) => octx.measureText(ch).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + spacing * (letters.length - 1);
  let cursorX = w / 2 - totalW / 2;

  letters.forEach((ch, idx) => {
    octx.fillText(ch, cursorX + widths[idx] / 2, h / 2);
    cursorX += widths[idx] + spacing;
  });

  const imgData = octx.getImageData(0, 0, w, h).data;
  const step = compact ? 3 : 4;
  const particles = [];

  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const alpha = imgData[(y * w + x) * 4 + 3];
      if (alpha > 140) {
        particles.push({
          x: Math.random() * w,
          y: h * (0.2 + Math.random() * 0.6) + (Math.random() - 0.5) * 200,
          tx: x,
          ty: y,
          r: (compact ? 1.4 : 2.1) + Math.random() * 1.4,
          phase: Math.random() * Math.PI * 2,
          color: Math.random() > 0.45 ? '#9B4DFF' : '#8B3DFF'
        });
      }
    }
  }

  const startTime = performance.now();
  const gatherDur = 1750;
  const fadeDur = 900;
  let rafId = null;
  let cancelled = false;

  function drawFrame(now) {
    if (cancelled) return;
    const elapsed = now - startTime;

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    const liquidAlpha = elapsed < gatherDur ? 1 : Math.max(0, 1 - (elapsed - gatherDur) / fadeDur);
    if (liquidAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = liquidAlpha * 0.55;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const baseY = h * (0.35 + i * 0.15);
        for (let x = 0; x <= w; x += 24) {
          const waveY = baseY + Math.sin(x * 0.008 + elapsed * 0.003 + i * 1.7) * (compact ? 26 : 54);
          if (x === 0) ctx.moveTo(x, waveY);
          else ctx.lineTo(x, waveY);
        }
        ctx.strokeStyle = i === 1 ? '#9B4DFF' : '#8B3DFF';
        ctx.lineWidth = compact ? 18 : 36;
        ctx.lineCap = 'round';
        ctx.filter = `blur(${compact ? 12 : 24}px)`;
        ctx.stroke();
      }
      ctx.restore();
    }

    const gatherProgress = Math.min(1, elapsed / gatherDur);
    const ease = 1 - Math.pow(1 - gatherProgress, 3);
    const particleAlpha = elapsed < gatherDur ? 0.95 : Math.max(0, 1 - (elapsed - gatherDur) / (fadeDur * 0.8));

    if (particleAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = particleAlpha;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const swirl = (1 - ease) * Math.sin(elapsed * 0.005 + p.phase) * (compact ? 18 : 38);
        p.x += (p.tx - p.x) * (0.045 + ease * 0.12);
        p.y += (p.ty + swirl - p.y) * (0.045 + ease * 0.12);

        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (elapsed > gatherDur - 250) {
      wordmark.style.opacity = '1';
    }

    if (elapsed < gatherDur + fadeDur + 550) {
      rafId = requestAnimationFrame(drawFrame);
    } else {
      if (onComplete) onComplete();
    }
  }

  rafId = requestAnimationFrame(drawFrame);
  return () => {
    cancelled = true;
    if (rafId) cancelAnimationFrame(rafId);
  };
}

function playFullscreenSplash(callback) {
  const overlay = document.getElementById('splash-overlay');
  overlay.classList.remove('hidden', 'fade-out');

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    overlay.classList.add('fade-out');
    setTimeout(() => {
      overlay.classList.add('hidden');
      if (callback) callback();
    }, 600);
  };

  const stopAnim = runLiquidSplash('splash-canvas', 'splash-wordmark', finish, false);

  document.getElementById('skip-splash-btn').onclick = () => {
    if (typeof stopAnim === 'function') stopAnim();
    finish();
  };
}

let deferredInstallPrompt = null;
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
});

function openInstallModal() {
  const modal = document.getElementById('install-modal');
  const nativeBox = document.getElementById('install-native-box');
  const iosGuide = document.getElementById('ios-install-guide');
  const fallbackNote = document.getElementById('install-fallback-note');

  nativeBox.classList.add('hidden');
  iosGuide.classList.add('hidden');
  fallbackNote.classList.add('hidden');

  if (deferredInstallPrompt) nativeBox.classList.remove('hidden');
  else if (isIOS) iosGuide.classList.remove('hidden');
  else fallbackNote.classList.remove('hidden');

  modal.classList.remove('hidden');
}

document.getElementById('install-native-btn').addEventListener('click', async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  document.getElementById('install-modal').classList.add('hidden');
});

let currentUser = JSON.parse(localStorage.getItem('kopur_user') || 'null');
let authMode = 'signup';

function updateAuthUI() {
  const authBtn = document.getElementById('open-auth-btn');
  const badge = document.getElementById('user-badge');
  const badgeName = document.getElementById('user-badge-name');
  const wsPill = document.getElementById('ws-account-pill');

  if (currentUser) {
    authBtn.classList.add('hidden');
    badge.classList.remove('hidden');
    badgeName.textContent = `@${currentUser.username}`;
    wsPill.textContent = `@${currentUser.username}`;
  } else {
    authBtn.classList.remove('hidden');
    badge.classList.add('hidden');
    wsPill.textContent = '@guest';
  }
}

function openAuthModal() {
  document.getElementById('auth-modal').classList.remove('hidden');
}

document.getElementById('auth-tab-signup').addEventListener('click', () => {
  authMode = 'signup';
  document.getElementById('auth-tab-signup').classList.add('active');
  document.getElementById('auth-tab-login').classList.remove('active');
  document.getElementById('auth-username-group').classList.remove('hidden');
  document.getElementById('auth-username').required = true;
  document.getElementById('auth-modal-title').textContent = 'Create your free Kopur account';
  document.getElementById('auth-submit-btn').textContent = 'Create Free Account & Enter';
});

document.getElementById('auth-tab-login').addEventListener('click', () => {
  authMode = 'login';
  document.getElementById('auth-tab-login').classList.add('active');
  document.getElementById('auth-tab-signup').classList.remove('active');
  document.getElementById('auth-username-group').classList.add('hidden');
  document.getElementById('auth-username').required = false;
  document.getElementById('auth-modal-title').textContent = 'Welcome back to Kopur';
  document.getElementById('auth-submit-btn').textContent = 'Log In & Enter';
});

document.getElementById('auth-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const email = document.getElementById('auth-email').value.trim();
  const usernameInput = document.getElementById('auth-username').value.trim();
  const username = authMode === 'signup' ? (usernameInput || email.split('@')[0]) : email.split('@')[0];

  currentUser = { username, email, createdAt: Date.now() };
  localStorage.setItem('kopur_user', JSON.stringify(currentUser));
  updateAuthUI();
  document.getElementById('auth-modal').classList.add('hidden');
  openWorkspace('visual');
});

document.getElementById('ws-logout-btn').addEventListener('click', () => {
  currentUser = null;
  localStorage.removeItem('kopur_user');
  updateAuthUI();
  closeWorkspace();
});

function openWorkspace(tab = 'visual') {
  if (!currentUser) { openAuthModal(); return; }
  document.getElementById('app-workspace').classList.remove('hidden');
  switchWorkspaceTab(tab);
}

function closeWorkspace() {
  stopBeat();
  stopCamera();
  document.getElementById('app-workspace').classList.add('hidden');
}

function switchWorkspaceTab(tab) {
  document.querySelectorAll('.ws-tab').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
  document.querySelectorAll('.ws-panel').forEach((panel) => panel.classList.toggle('hidden', panel.id !== `panel-${tab}`));
  if (tab === 'online') updateOnlineGate();
}

document.querySelectorAll('.ws-tab').forEach((btn) => {
  btn.addEventListener('click', () => switchWorkspaceTab(btn.dataset.tab));
});

function askExplicitPermission(title, desc, onAllow) {
  const modal = document.getElementById('permission-modal');
  document.getElementById('perm-title').textContent = title;
  document.getElementById('perm-desc').textContent = desc;
  modal.classList.remove('hidden');

  document.getElementById('perm-allow-btn').onclick = () => { modal.classList.add('hidden'); onAllow(); };
  document.getElementById('perm-deny-btn').onclick = () => { modal.classList.add('hidden'); };
}

const editorCanvas = document.getElementById('editor-canvas');
const editorCtx = editorCanvas.getContext('2d');
let loadedImage = null;

function renderEditorCanvas() {
  if (!loadedImage) return;
  const b = document.getElementById('ctrl-bright').value;
  const c = document.getElementById('ctrl-contrast').value;
  const g = document.getElementById('ctrl-gray').value;
  const tint = document.getElementById('ctrl-tint').value / 100;

  editorCanvas.width = loadedImage.width;
  editorCanvas.height = loadedImage.height;

  editorCtx.filter = `brightness(${b}%) contrast(${c}%) grayscale(${g}%)`;
  editorCtx.drawImage(loadedImage, 0, 0);
  editorCtx.filter = 'none';

  if (tint > 0) {
    editorCtx.fillStyle = `rgba(139, 61, 255, ${tint})`;
    editorCtx.fillRect(0, 0, editorCanvas.width, editorCanvas.height);
  }
}

function loadImageToEditor(src) {
  const img = new Image();
  img.onload = () => {
    loadedImage = img;
    document.getElementById('editor-placeholder').classList.add('hidden');
    renderEditorCanvas();
  };
  img.src = src;
}

['ctrl-bright', 'ctrl-contrast', 'ctrl-tint', 'ctrl-gray'].forEach((id) => {
  document.getElementById(id).addEventListener('input', renderEditorCanvas);
});

document.getElementById('ctrl-reset').addEventListener('click', () => {
  document.getElementById('ctrl-bright').value = 100;
  document.getElementById('ctrl-contrast').value = 100;
  document.getElementById('ctrl-tint').value = 0;
  document.getElementById('ctrl-gray').value = 0;
  renderEditorCanvas();
});

document.getElementById('ctrl-download').addEventListener('click', () => {
  if (!loadedImage) return;
  const link = document.createElement('a');
  link.download = `kopur-edit-${Date.now()}.png`;
  link.href = editorCanvas.toDataURL('image/png');
  link.click();
});

document.getElementById('perm-gallery-btn').addEventListener('click', () => {
  askExplicitPermission(
    'Allow Photo Gallery Access?',
    'Kopur only accesses the specific image you choose. Your gallery stays completely private.',
    () => document.getElementById('hidden-file-input').click()
  );
});

document.getElementById('hidden-file-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => loadImageToEditor(ev.target.result);
  reader.readAsDataURL(file);
});

let activeStream = null;
function stopCamera() {
  if (activeStream) {
    activeStream.getTracks().forEach((t) => t.stop());
    activeStream = null;
  }
  document.getElementById('camera-box').classList.add('hidden');
}

document.getElementById('perm-camera-btn').addEventListener('click', () => {
  askExplicitPermission(
    'Allow Camera Access?',
    'Kopur requests temporary camera access strictly to capture the photo you want to analyze or edit.',
    async () => {
      try {
        activeStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const video = document.getElementById('camera-stream');
        video.srcObject = activeStream;
        document.getElementById('camera-box').classList.remove('hidden');
      } catch {
        alert('Camera permission denied or unavailable on this device.');
      }
    }
  );
});

document.getElementById('capture-photo-btn').addEventListener('click', () => {
  const video = document.getElementById('camera-stream');
  const snap = document.createElement('canvas');
  snap.width = video.videoWidth || 640;
  snap.height = video.videoHeight || 480;
  snap.getContext('2d').drawImage(video, 0, 0);
  loadImageToEditor(snap.toDataURL('image/png'));
  stopCamera();
});

document.getElementById('close-camera-btn').addEventListener('click', stopCamera);

document.getElementById('visual-run-btn').addEventListener('click', () => {
  const prompt = document.getElementById('visual-prompt').value.trim();
  const out = document.getElementById('visual-ai-output');
  if (!prompt && !loadedImage) {
    out.innerHTML = '<span class="badge-purple">KOPUR VISION</span><p>Type a command or upload an image first.</p>';
    return;
  }
  out.innerHTML = `<span class="badge-purple">KOPUR VISION · READY FOR BACKEND</span>
    <p><strong>Command received:</strong> "${prompt || 'Analyze uploaded image'}"<br>
    <em>Phase 1 UI active — connect your Python server (FLUX.2 / Gemma 4) to render live AI pixels here.</em></p>`;
});

document.getElementById('video-run-btn').addEventListener('click', () => {
  const p = document.getElementById('video-prompt').value.trim();
  const ratio = document.getElementById('video-ratio').value;
  document.getElementById('video-output').innerHTML = p
    ? `<span class="badge-purple">VIDEO QUEUED (${ratio})</span><p style="margin-top:0.65rem">Prompt: "${p}" — Ready to hook into your Python video generation worker.</p>`
    : '<p class="muted">Enter a video prompt first.</p>';
});

document.getElementById('web-run-btn').addEventListener('click', () => {
  const q = document.getElementById('web-prompt').value.trim();
  document.getElementById('web-output').innerHTML = q
    ? `<span class="badge-purple">WEB SCANNER · QUERY READY</span><p>Query: "${q}" — Ready to pull live results when connected to your Python web-scraping API.</p>`
    : '<span class="badge-purple">WEB SCANNER</span><p>Type a search query first.</p>';
});

const selectedInst = new Set(['808', 'drums', 'piano']);
document.querySelectorAll('#instrument-chips .chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const inst = chip.dataset.inst;
    if (selectedInst.has(inst)) { selectedInst.delete(inst); chip.classList.remove('active'); }
    else { selectedInst.add(inst); chip.classList.add('active'); }
  });
});

let beatTimer = null, beatAnalyser = null, beatDest = null, beatRaf = null, beatStep = 0;

function drawBeatVisualizer() {
  const canvas = document.getElementById('beat-canvas');
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  if (beatAnalyser) {
    const data = new Uint8Array(beatAnalyser.frequencyBinCount);
    beatAnalyser.getByteFrequencyData(data);
    const bars = 44, bw = (w - 80) / bars;
    for (let i = 0; i < bars; i++) {
      const val = data[i * 2] || 6;
      const bh = Math.max(6, (val / 255) * (h - 55));
      ctx.fillStyle = i % 2 === 0 ? '#8B3DFF' : '#9B4DFF';
      ctx.fillRect(40 + i * bw, h / 2 - bh / 2, bw - 5, bh);
    }
  }
  ctx.fillStyle = '#A0A0A0';
  ctx.font = "italic 700 14px 'Jost', sans-serif";
  ctx.fillText('K O P U R   P R O D U C E R', 22, 28);
  if (beatTimer) beatRaf = requestAnimationFrame(drawBeatVisualizer);
}

function triggerBeatStep(audio, dest, step) {
  const t = audio.currentTime;
  const connectOut = (node) => { node.connect(beatAnalyser); if (dest) node.connect(dest); };

  if (selectedInst.has('808') && (step % 4 === 0 || step === 10)) {
    const osc = audio.createOscillator(), g = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc.connect(g); connectOut(g); osc.start(t); osc.stop(t + 0.38);
  }

  if (selectedInst.has('drums') && (step % 8 === 4 || step % 2 === 0)) {
    const buf = audio.createBuffer(1, audio.sampleRate * 0.08, audio.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = audio.createBufferSource(); noise.buffer = buf;
    const filter = audio.createBiquadFilter(), g = audio.createGain();
    if (step % 8 === 4) {
      filter.type = 'bandpass'; filter.frequency.value = 1800;
      g.gain.setValueAtTime(0.28, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    } else {
      filter.type = 'highpass'; filter.frequency.value = 7000;
      g.gain.setValueAtTime(0.09, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    }
    noise.connect(filter); filter.connect(g); connectOut(g); noise.start(t);
  }

  const scale = [220, 261.63, 293.66, 329.63, 392, 440];
  if ((selectedInst.has('piano') || selectedInst.has('synth') || selectedInst.has('guitar')) && step % 2 === 0) {
    const freq = scale[(step / 2) % scale.length];
    const osc = audio.createOscillator(), g = audio.createGain(), lp = audio.createBiquadFilter();
    osc.type = selectedInst.has('synth') ? 'sawtooth' : selectedInst.has('guitar') ? 'triangle' : 'sine';
    lp.type = 'lowpass'; lp.frequency.value = selectedInst.has('synth') ? 1400 : 2200;
    g.gain.setValueAtTime(0.14, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.frequency.setValueAtTime(freq, t);
    osc.connect(lp); lp.connect(g); connectOut(g); osc.start(t); osc.stop(t + 0.3);
  }
}

function startBeat() {
  stopBeat();
  const audio = KopurSound.getCtx();
  if (!audio) return;
  beatAnalyser = audio.createAnalyser();
  beatAnalyser.fftSize = 128;
  beatAnalyser.connect(audio.destination);
  beatDest = audio.createMediaStreamDestination();

  const bpm = Math.min(170, Math.max(70, Number(document.getElementById('beat-bpm').value) || 124));
  beatStep = 0;
  beatTimer = setInterval(() => { triggerBeatStep(audio, beatDest, beatStep % 16); beatStep++; }, (60 / bpm / 4) * 1000);
  drawBeatVisualizer();
  document.getElementById('beat-status').textContent = `Playing at ${bpm} BPM...`;
}

function stopBeat() {
  if (beatTimer) clearInterval(beatTimer);
  if (beatRaf) cancelAnimationFrame(beatRaf);
  beatTimer = null;
  document.getElementById('beat-status').textContent = 'Stopped.';
}

document.getElementById('beat-play-btn').addEventListener('click', startBeat);
document.getElementById('beat-stop-btn').addEventListener('click', stopBeat);
document.getElementById('beat-export-btn').addEventListener('click', () => {
  startBeat();
  const canvasStream = document.getElementById('beat-canvas').captureStream(30);
  const combined = new MediaStream([...canvasStream.getVideoTracks(), ...beatDest.stream.getAudioTracks()]);
  const supportsMp4 = MediaRecorder.isTypeSupported('video/mp4');
  const mime = supportsMp4 ? 'video/mp4' : 'video/webm';
  const ext = supportsMp4 ? 'mp4' : 'webm';
  const chunks = [];
  const recorder = new MediaRecorder(combined, { mimeType: mime });
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
  recorder.onstop = () => {
    stopBeat();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(chunks, { type: mime }));
    a.download = `kopur-beat-${Date.now()}.${ext}`;
    a.click();
    document.getElementById('beat-status').textContent = `Exported ${ext.toUpperCase()} beat!`;
  };
  recorder.start();
  document.getElementById('beat-status').textContent = `Recording 8-second ${ext.toUpperCase()} beat...`;
  setTimeout(() => { if (recorder.state === 'recording') recorder.stop(); }, 8000);
});

let previewOnline = false;
const gcInvites = [
  { id: 'creators', name: 'Global Creators Lounge', members: '142 online', accepted: false },
  { id: 'producers', name: 'Beat Makers & Producers', members: '68 online', accepted: false },
  { id: 'visuals', name: 'Visual Prompt Lab', members: '94 online', accepted: false }
];
let activeGcId = null;
const gcChatStore = {
  creators: [{ sender: 'Kopur AI', text: 'Welcome to Global Creators Lounge. Drop a prompt or idea anytime.', ai: true }],
  producers: [{ sender: 'Kopur AI', text: 'Share your BPM and beat ideas with producers worldwide.', ai: true }],
  visuals: [{ sender: 'Kopur AI', text: 'Visual Prompt Lab online. Ask me to refine or inspect any visual concept.', ai: true }]
};

function updateOnlineGate() {
  const gate = document.getElementById('online-app-gate');
  const hub = document.getElementById('online-hub');
  if (isStandalone || previewOnline) {
    gate.classList.add('hidden');
    hub.classList.remove('hidden');
    renderInvites();
  } else {
    gate.classList.remove('hidden');
    hub.classList.add('hidden');
  }
}

function renderInvites() {
  const list = document.getElementById('invites-list');
  list.innerHTML = '';
  gcInvites.forEach((inv) => {
    const card = document.createElement('div');
    card.className = 'invite-card';
    card.innerHTML = `
      <h5>${inv.name}</h5>
      <span class="muted small">${inv.members} · Opt-In Required</span>
      <div class="invite-actions">
        ${inv.accepted
          ? `<button class="btn btn-primary btn-xs open-gc-btn" data-id="${inv.id}" type="button" data-sound="true">Open Chat</button>`
          : `<button class="btn btn-primary btn-xs accept-gc-btn" data-id="${inv.id}" type="button" data-sound="true">Accept Invite</button>
             <button class="btn btn-outline btn-xs decline-gc-btn" data-id="${inv.id}" type="button" data-sound="true">Decline</button>`}
      </div>`;
    list.appendChild(card);
  });

  list.querySelectorAll('.accept-gc-btn, .open-gc-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inv = gcInvites.find((g) => g.id === btn.dataset.id);
      inv.accepted = true;
      activeGcId = inv.id;
      renderInvites();
      renderActiveGc();
    });
  });

  list.querySelectorAll('.decline-gc-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => e.target.closest('.invite-card').remove());
  });
}

function renderActiveGc() {
  if (!activeGcId) return;
  const inv = gcInvites.find((g) => g.id === activeGcId);
  document.getElementById('active-gc-name').textContent = inv.name;
  document.getElementById('gc-input').disabled = false;
  document.getElementById('gc-send-btn').disabled = false;

  const box = document.getElementById('gc-messages');
  box.innerHTML = '';
  gcChatStore[activeGcId].forEach((m) => {
    const div = document.createElement('div');
    div.className = `gc-msg ${m.ai ? 'ai' : ''}`;
    div.innerHTML = `<strong>${m.sender}:</strong> ${m.text}`;
    box.appendChild(div);
  });
  box.scrollTop = box.scrollHeight;
}

document.getElementById('gc-send-btn').addEventListener('click', () => {
  const input = document.getElementById('gc-input');
  const txt = input.value.trim();
  if (!txt || !activeGcId) return;
  gcChatStore[activeGcId].push({ sender: `@${currentUser?.username || 'you'}`, text: txt, ai: false });
  if (txt.toLowerCase().includes('@kopur')) {
    gcChatStore[activeGcId].push({ sender: 'Kopur AI', text: `On it — "${txt.replace(/@kopur/i, '').trim()}". Live multi-user socket sync connects in Phase 2.`, ai: true });
  }
  input.value = '';
  renderActiveGc();
});

document.getElementById('online-install-btn').addEventListener('click', openInstallModal);
document.getElementById('online-preview-btn').addEventListener('click', () => { previewOnline = true; updateOnlineGate(); });

const legalCopy = {
  privacy: {
    title: 'Kopur AI — Privacy Policy',
    body: `<p><strong>1. Account Isolation:</strong> Every Kopur account is strictly isolated. Other users cannot view your private prompts, uploaded photos, generated videos, or beats.</p>
      <p><strong>2. Explicit Device Permissions:</strong> Camera and Photo Gallery permissions are never triggered automatically and are requested only upon your explicit action.</p>
      <p><strong>3. Opt-In ONLINE Mode:</strong> You will never be added to shared group chats without explicitly accepting an invite.</p>`
  },
  terms: {
    title: 'Kopur AI — Terms of Service',
    body: `<p><strong>1. Creative Freedom &amp; Safety:</strong> Kopur empowers global creators with minimal friction while strictly prohibiting illegal material, non-consensual sexual deepfakes, harassment, malware, and harmful content.</p>
      <p><strong>2. Content Ownership:</strong> You retain rights to your original prompts, edited photos, and exported beats within applicable laws.</p>
      <p><strong>3. Service Availability:</strong> Kopur.ai is provided free of charge on an as-available basis.</p>`
  }
};

document.querySelectorAll('.legal-trigger').forEach((btn) => {
  btn.addEventListener('click', () => {
    const data = legalCopy[btn.dataset.legal];
    document.getElementById('legal-title').textContent = data.title;
    document.getElementById('legal-body').innerHTML = data.body;
    document.getElementById('legal-modal').classList.remove('hidden');
  });
});

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => document.getElementById(btn.dataset.close).classList.add('hidden'));
});

document.getElementById('sound-toggle-btn').addEventListener('click', KopurSound.toggle);
document.getElementById('ws-sound-btn').addEventListener('click', KopurSound.toggle);
document.getElementById('open-auth-btn').addEventListener('click', openAuthModal);
document.getElementById('mobile-auth-btn').addEventListener('click', openAuthModal);
document.getElementById('launch-workspace-nav').addEventListener('click', () => openWorkspace('visual'));
document.getElementById('hero-start-btn').addEventListener('click', () => openWorkspace('visual'));
document.getElementById('hero-download-btn').addEventListener('click', openInstallModal);
document.getElementById('section-download-btn').addEventListener('click', openInstallModal);
document.getElementById('footer-download-btn').addEventListener('click', openInstallModal);
document.getElementById('exit-workspace-btn').addEventListener('click', closeWorkspace);
document.getElementById('fullscreen-splash-btn').addEventListener('click', () => playFullscreenSplash());
document.getElementById('replay-preview-btn').addEventListener('click', () => runLiquidSplash('preview-splash-canvas', 'preview-wordmark', null, true));
document.querySelectorAll('.open-mode-btn').forEach((btn) => btn.addEventListener('click', () => openWorkspace(btn.dataset.mode)));
document.getElementById('mobile-menu-btn').addEventListener('click', () => document.getElementById('mobile-nav').classList.toggle('hidden'));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden')); });

KopurSound.updateUI();
updateAuthUI();

let previewPlayed = false;
const appSection = document.getElementById('app-download');
if ('IntersectionObserver' in window && appSection) {
  const obs = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting && !previewPlayed) {
      previewPlayed = true;
      runLiquidSplash('preview-splash-canvas', 'preview-wordmark', null, true);
    }
  }, { threshold: 0.35 });
  obs.observe(appSection);
}

if (isStandalone) {
  playFullscreenSplash(() => {
    if (currentUser) openWorkspace('visual');
    else openAuthModal();
  });
}