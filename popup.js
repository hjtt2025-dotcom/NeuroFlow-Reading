// 预设配色方案
const colorPresets = [
  { name: '经典蓝', darkColor: '#1a3a6e', lightColor: '#5a8ac4', dots: ['#1a3a6e','#3a6a9e','#5a8ac4'] },
  { name: '沉稳灰', darkColor: '#1a1a1a', lightColor: '#707070', dots: ['#1a1a1a','#4a4a4a','#707070'] },
  { name: '深邃黑', darkColor: '#000000', lightColor: '#444444', dots: ['#000000','#222222','#444444'] },
  { name: '森林绿', darkColor: '#1a4a2e', lightColor: '#5a9a6e', dots: ['#1a4a2e','#3a7a4e','#5a9a6e'] },
  { name: '酒红', darkColor: '#5a1a1a', lightColor: '#9a5a5a', dots: ['#5a1a1a','#7a3a3a','#9a5a5a'] },
  { name: '靛蓝', darkColor: '#2a2a6a', lightColor: '#6a6aaa', dots: ['#2a2a6a','#4a4a8a','#6a6aaa'] },
  { name: '墨绿', darkColor: '#2a3a2a', lightColor: '#7a8a6a', dots: ['#2a3a2a','#5a6a4a','#7a8a6a'] },
  { name: '咖啡', darkColor: '#3a2a1a', lightColor: '#8a7a5a', dots: ['#3a2a1a','#6a5a3a','#8a7a5a'] },
  { name: '紫罗兰', darkColor: '#4a2a6a', lightColor: '#9a7aaa', dots: ['#4a2a6a','#7a5a8a','#9a7aaa'] }
];

// 预设渐变节奏
const depthPresets = [
  { name: '轻柔', boldChars: 2, depthLevels: 8, desc: '轻微引导' },
  { name: '适中', boldChars: 3, depthLevels: 6, desc: '平衡效果' },
  { name: '强烈', boldChars: 4, depthLevels: 3, desc: '对比明显' },
  { name: '细腻', boldChars: 2, depthLevels: 7, desc: '过渡平滑' },
  { name: '重点', boldChars: 5, depthLevels: 2, desc: '重点突出' },
  { name: '柔和', boldChars: 2, depthLevels: 5, desc: '渐变柔和' }
];

const speedPresets = [
  { name: '慢速', charsPerTick: 12, tickDelayMs: 140 },
  { name: '标准', charsPerTick: 20, tickDelayMs: 100 },
  { name: '快速', charsPerTick: 36, tickDelayMs: 80 },
  { name: '极速', charsPerTick: 60, tickDelayMs: 60 }
];

const spacingPresets = [
  { name: '紧凑', letterSpacing: '-0.2px' },
  { name: '正常', letterSpacing: '0px' },
  { name: '舒展', letterSpacing: '0.4px' },
  { name: '宽松', letterSpacing: '0.8px' }
];

let currentColorIdx = 0;
let currentDepthIdx = 1;
let currentSpeedIdx = 1;
let currentSpacingIdx = 1;
let customSpeed = { charsPerTick: 90, tickDelayMs: 40 };
let customLetterSpacing = '1.4px';

document.addEventListener('DOMContentLoaded', () => {
  const enableToggle = document.getElementById('enableToggle');
  const colorPresetsEl = document.getElementById('colorPresets');
  const depthPresetsEl = document.getElementById('depthPresets');
  const speedPresetsEl = document.getElementById('speedPresets');
  const spacingPresetsEl = document.getElementById('spacingPresets');
  const speedCustomBtn = document.getElementById('speedCustomBtn');
  const speedCustomPanel = document.getElementById('speedCustomPanel');
  const customCharsPerTick = document.getElementById('customCharsPerTick');
  const customTickDelayMs = document.getElementById('customTickDelayMs');
  const spacingCustomBtn = document.getElementById('spacingCustomBtn');
  const spacingCustomPanel = document.getElementById('spacingCustomPanel');
  const customLetterSpacingInput = document.getElementById('customLetterSpacing');
  const preview = document.getElementById('preview');
  const resetBtn = document.getElementById('resetBtn');

  chrome.storage.sync.get([
    'enabled',
    'colorPresetIdx',
    'depthPresetIdx',
    'speedPresetIdx',
    'spacingPresetIdx',
    'customCharsPerTick',
    'customTickDelayMs',
    'customLetterSpacing'
  ], (result) => {
    enableToggle.checked = result.enabled !== false;
    currentColorIdx = result.colorPresetIdx ?? 0;
    currentDepthIdx = result.depthPresetIdx ?? 1;
    currentSpeedIdx = result.speedPresetIdx ?? 1;
    currentSpacingIdx = result.spacingPresetIdx ?? 1;
    customSpeed = {
      charsPerTick: clampNumber(result.customCharsPerTick, 1, 1000, 90),
      tickDelayMs: clampNumber(result.customTickDelayMs, 0, 1000, 40)
    };
    customLetterSpacing = normalizeSpacing(result.customLetterSpacing, '1.4px');
    updateCustomControls();
    renderColorPresets();
    renderDepthPresets();
    renderSpeedPresets();
    renderSpacingPresets();
    updatePreview();
  });

  function applyToPage() {
    const colorPreset = colorPresets[currentColorIdx];
    const depthPreset = depthPresets[currentDepthIdx];
    const speedSetting = getSpeedSetting();
    const letterSpacing = getLetterSpacing();
    const settings = {
      enabled: enableToggle.checked,
      colorPresetIdx: currentColorIdx,
      depthPresetIdx: currentDepthIdx,
      speedPresetIdx: currentSpeedIdx,
      spacingPresetIdx: currentSpacingIdx,
      customCharsPerTick: customSpeed.charsPerTick,
      customTickDelayMs: customSpeed.tickDelayMs,
      customLetterSpacing,
      boldChars: depthPreset.boldChars,
      depthLevels: depthPreset.depthLevels,
      darkColor: colorPreset.darkColor,
      lightColor: colorPreset.lightColor,
      charsPerTick: speedSetting.charsPerTick,
      tickDelayMs: speedSetting.tickDelayMs,
      letterSpacing
    };
    chrome.storage.sync.set(settings, () => {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (!tabs[0]) return;
        chrome.tabs.sendMessage(tabs[0].id, settings, () => {
          // Some browser pages do not allow content scripts. Ignore that expected error.
          chrome.runtime.lastError;
        });
      });
    });
  }

  function clampNumber(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(Math.max(number, min), max);
  }

  function normalizeSpacing(value, fallback) {
    const number = parseFloat(value);
    if (!Number.isFinite(number)) return fallback;
    return `${clampNumber(number, -5, 20, parseFloat(fallback))}px`;
  }

  function getSpeedSetting() {
    if (currentSpeedIdx === -1) return customSpeed;
    return speedPresets[currentSpeedIdx] || speedPresets[1];
  }

  function getLetterSpacing() {
    if (currentSpacingIdx === -1) return customLetterSpacing;
    return (spacingPresets[currentSpacingIdx] || spacingPresets[1]).letterSpacing;
  }

  function updateCustomControls() {
    customCharsPerTick.value = customSpeed.charsPerTick;
    customTickDelayMs.value = customSpeed.tickDelayMs;
    customLetterSpacingInput.value = parseFloat(customLetterSpacing);

    speedCustomBtn.classList.toggle('active', currentSpeedIdx === -1);
    speedCustomPanel.classList.toggle('open', currentSpeedIdx === -1);
    spacingCustomBtn.classList.toggle('active', currentSpacingIdx === -1);
    spacingCustomPanel.classList.toggle('open', currentSpacingIdx === -1);
  }

  function renderColorPresets() {
    colorPresetsEl.innerHTML = '';
    colorPresets.forEach((preset, idx) => {
      const btn = document.createElement('div');
      btn.className = 'preset-btn' + (idx === currentColorIdx ? ' active' : '');
      btn.innerHTML = `
        <div class="preset-preview">${preset.dots.map(c => `<div class="preset-dot" style="background:${c}"></div>`).join('')}</div>
        <div class="preset-name">${preset.name}</div>
      `;
      btn.addEventListener('click', () => {
        currentColorIdx = idx;
        renderColorPresets();
        updatePreview();
        applyToPage();
      });
      colorPresetsEl.appendChild(btn);
    });
  }

  function renderDepthPresets() {
    depthPresetsEl.innerHTML = '';
    depthPresets.forEach((preset, idx) => {
      const btn = document.createElement('div');
      btn.className = 'preset-btn' + (idx === currentDepthIdx ? ' active' : '');
      btn.innerHTML = `<div class="preset-name">${preset.name}</div><div class="preset-desc">${preset.desc}</div>`;
      btn.addEventListener('click', () => {
        currentDepthIdx = idx;
        renderDepthPresets();
        updatePreview();
        applyToPage();
      });
      depthPresetsEl.appendChild(btn);
    });
  }

  function renderSpeedPresets() {
    speedPresetsEl.innerHTML = '';
    speedPresets.forEach((preset, idx) => {
      const btn = document.createElement('div');
      btn.className = 'preset-btn' + (idx === currentSpeedIdx ? ' active' : '');
      btn.innerHTML = `<div class="preset-name">${preset.name}</div>`;
      btn.addEventListener('click', () => {
        currentSpeedIdx = idx;
        renderSpeedPresets();
        updateCustomControls();
        applyToPage();
      });
      speedPresetsEl.appendChild(btn);
    });
  }

  function renderSpacingPresets() {
    spacingPresetsEl.innerHTML = '';
    spacingPresets.forEach((preset, idx) => {
      const btn = document.createElement('div');
      btn.className = 'preset-btn' + (idx === currentSpacingIdx ? ' active' : '');
      btn.innerHTML = `<div class="preset-name">${preset.name}</div>`;
      btn.addEventListener('click', () => {
        currentSpacingIdx = idx;
        renderSpacingPresets();
        updateCustomControls();
        updatePreview();
        applyToPage();
      });
      spacingPresetsEl.appendChild(btn);
    });
  }

  enableToggle.addEventListener('change', applyToPage);

  speedCustomBtn.addEventListener('click', () => {
    currentSpeedIdx = -1;
    renderSpeedPresets();
    updateCustomControls();
    applyToPage();
  });

  customCharsPerTick.addEventListener('input', () => {
    customSpeed.charsPerTick = clampNumber(customCharsPerTick.value, 1, 1000, customSpeed.charsPerTick);
    currentSpeedIdx = -1;
    renderSpeedPresets();
    updateCustomControls();
    applyToPage();
  });

  customTickDelayMs.addEventListener('input', () => {
    customSpeed.tickDelayMs = clampNumber(customTickDelayMs.value, 0, 1000, customSpeed.tickDelayMs);
    currentSpeedIdx = -1;
    renderSpeedPresets();
    updateCustomControls();
    applyToPage();
  });

  spacingCustomBtn.addEventListener('click', () => {
    currentSpacingIdx = -1;
    renderSpacingPresets();
    updateCustomControls();
    updatePreview();
    applyToPage();
  });

  customLetterSpacingInput.addEventListener('input', () => {
    customLetterSpacing = normalizeSpacing(customLetterSpacingInput.value, customLetterSpacing);
    currentSpacingIdx = -1;
    renderSpacingPresets();
    updateCustomControls();
    updatePreview();
    applyToPage();
  });

  function getColorAndWeight(charIndex, wordLength, boldChars, depthLevels) {
    const n = depthLevels;
    if (charIndex < boldChars) {
      const t = charIndex / Math.max(boldChars - 1, 1);
      return { colorT: 1.0 - t * 0.2, weight: 800 - Math.round(t * 100) };
    } else {
      const remainingIndex = charIndex - boldChars;
      const remainingLen = wordLength - boldChars;
      if (remainingLen <= 0) return { colorT: 1.0, weight: 800 };
      const segment = remainingLen / n;
      const level = Math.min(Math.floor(remainingIndex / segment), n - 1);
      const colorT = 0.8 - (level / (n - 1)) * 0.8;
      const weight = Math.round(600 - (level / (n - 1)) * 200);
      return { colorT, weight };
    }
  }

  function interpolateColor(c1, c2, t) {
    const hex = (h) => [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)];
    const [r1,g1,b1] = hex(c1), [r2,g2,b2] = hex(c2);
    const r = Math.round(r1+(r2-r1)*t), g = Math.round(g1+(g2-g1)*t), b = Math.round(b1+(b2-b1)*t);
    return `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${b.toString(16).padStart(2,'0')}`;
  }

  function updatePreview() {
    const { boldChars, depthLevels } = depthPresets[currentDepthIdx];
    const dc = colorPresets[currentColorIdx].darkColor;
    const lc = colorPresets[currentColorIdx].lightColor;
    preview.style.letterSpacing = getLetterSpacing();
    const words = preview.textContent.trim().split(/\s+/);
    const frag = document.createDocumentFragment();
    words.forEach(word => {
      const ws = document.createElement('span');
      ws.style.whiteSpace = 'nowrap';
      for (let j = 0; j < word.length; j++) {
        const { colorT, weight } = getColorAndWeight(j, word.length, boldChars, depthLevels);
        const cs = document.createElement('span');
        cs.textContent = word[j];
        cs.style.color = interpolateColor(lc, dc, colorT);
        cs.style.fontWeight = weight.toString();
        ws.appendChild(cs);
      }
      frag.appendChild(ws);
      frag.appendChild(document.createTextNode(' '));
    });
    preview.innerHTML = '';
    preview.appendChild(frag);
  }

  resetBtn.addEventListener('click', () => {
    enableToggle.checked = true;
    currentColorIdx = 0;
    currentDepthIdx = 1;
    currentSpeedIdx = 1;
    currentSpacingIdx = 1;
    customSpeed = { charsPerTick: 90, tickDelayMs: 40 };
    customLetterSpacing = '1.4px';
    renderColorPresets();
    renderDepthPresets();
    renderSpeedPresets();
    renderSpacingPresets();
    updateCustomControls();
    updatePreview();
    applyToPage();
  });
});
