const DEFAULT_SETTINGS = {
  enabled: true,
  boldChars: 3,
  depthLevels: 6,
  darkColor: '#1a1a1a',
  lightColor: '#666666',
  charsPerTick: 20,
  tickDelayMs: 100,
  letterSpacing: '0px'
};

const SKIP_TAGS = new Set([
  'script',
  'style',
  'textarea',
  'input',
  'code',
  'pre',
  'noscript',
  'svg',
  'head',
  'title',
  'link',
  'meta',
  'iframe',
  'button',
  'select',
  'option',
  'canvas'
]);

const RESOURCE_LIMITS = {
  maxTextNodes: 2500,
  maxWords: 16000,
  maxTickMs: 3000,
  charsPerTick: 20,
  tickDelayMs: 100
};

let currentSettings = { ...DEFAULT_SETTINGS };
let applyRunId = 0;
let lastRenderSignature = '';
let temporarilyDisabled = false;

function getRenderSignature() {
  return [
    currentSettings.boldChars,
    currentSettings.depthLevels
  ].join('|');
}

function ensureStyleElement() {
  let style = document.getElementById('bionic-reading-style');
  if (!style) {
    style = document.createElement('style');
    style.id = 'bionic-reading-style';
    style.textContent = `
      html:not(.bionic-reading-disabled) .bionic-reading-word {
        display: inline;
        letter-spacing: var(--bionic-reading-letter-spacing, 0px);
      }
      html:not(.bionic-reading-disabled) .bionic-reading-strong {
        color: var(--bionic-reading-dark, #1a1a1a);
        font-weight: 800;
      }
      html:not(.bionic-reading-disabled) .bionic-reading-level-0 { color: var(--bionic-reading-level-color-0); font-weight: var(--bionic-reading-level-weight-0); }
      html:not(.bionic-reading-disabled) .bionic-reading-level-1 { color: var(--bionic-reading-level-color-1); font-weight: var(--bionic-reading-level-weight-1); }
      html:not(.bionic-reading-disabled) .bionic-reading-level-2 { color: var(--bionic-reading-level-color-2); font-weight: var(--bionic-reading-level-weight-2); }
      html:not(.bionic-reading-disabled) .bionic-reading-level-3 { color: var(--bionic-reading-level-color-3); font-weight: var(--bionic-reading-level-weight-3); }
      html:not(.bionic-reading-disabled) .bionic-reading-level-4 { color: var(--bionic-reading-level-color-4); font-weight: var(--bionic-reading-level-weight-4); }
      html:not(.bionic-reading-disabled) .bionic-reading-level-5 { color: var(--bionic-reading-level-color-5); font-weight: var(--bionic-reading-level-weight-5); }
      html:not(.bionic-reading-disabled) .bionic-reading-level-6 { color: var(--bionic-reading-level-color-6); font-weight: var(--bionic-reading-level-weight-6); }
      html:not(.bionic-reading-disabled) .bionic-reading-level-7 { color: var(--bionic-reading-level-color-7); font-weight: var(--bionic-reading-level-weight-7); }
      #bionic-reading-warning {
        position: fixed;
        top: 18px;
        right: 18px;
        z-index: 2147483647;
        max-width: min(360px, calc(100vw - 36px));
        box-sizing: border-box;
        padding: 14px 16px;
        border: 1px solid rgba(145, 64, 14, 0.22);
        border-radius: 8px;
        background: #fff7ed;
        color: #7c2d12;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
        font: 14px/1.55 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      #bionic-reading-warning strong {
        display: block;
        margin-bottom: 4px;
        color: #9a3412;
        font-weight: 700;
      }
    `;
    document.documentElement.appendChild(style);
  }
}

function hexToRgb(hex) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? {
        r: parseInt(result[1], 16),
        g: parseInt(result[2], 16),
        b: parseInt(result[3], 16)
      }
    : { r: 26, g: 26, b: 26 };
}

function rgbToCss(rgb) {
  return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
}

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function mixColor(lightHex, darkHex, t) {
  const light = hexToRgb(lightHex);
  const dark = hexToRgb(darkHex);
  return rgbToCss({
    r: lerp(light.r, dark.r, t),
    g: lerp(light.g, dark.g, t),
    b: lerp(light.b, dark.b, t)
  });
}

function updateCssVariables() {
  ensureStyleElement();
  const root = document.documentElement;
  root.classList.remove('bionic-reading-disabled');
  root.style.setProperty('--bionic-reading-dark', currentSettings.darkColor);
  root.style.setProperty('--bionic-reading-letter-spacing', currentSettings.letterSpacing || '0px');

  const depthLevels = Math.min(Math.max(Number(currentSettings.depthLevels) || DEFAULT_SETTINGS.depthLevels, 2), 8);
  for (let i = 0; i < 8; i++) {
    const t = depthLevels <= 1 ? 1 : Math.min(i, depthLevels - 1) / (depthLevels - 1);
    const colorT = 0.82 - t * 0.72;
    const weight = Math.round(680 - t * 300);
    root.style.setProperty(`--bionic-reading-level-color-${i}`, mixColor(
      currentSettings.lightColor,
      currentSettings.darkColor,
      colorT
    ));
    root.style.setProperty(`--bionic-reading-level-weight-${i}`, weight.toString());
  }
}

function unwrapStyledWords() {
  if (!document.body) return;
  document.documentElement.classList.remove('bionic-reading-disabled');
  const styledWords = Array.from(document.querySelectorAll('.bionic-reading-word'));
  for (const span of styledWords) {
    span.replaceWith(document.createTextNode(span.textContent || ''));
  }

  document.getElementById('bionic-reading-style')?.remove();
  lastRenderSignature = '';
}

function stopWithoutUnwrapping() {
  document.documentElement.classList.add('bionic-reading-disabled');
  lastRenderSignature = '';
}

function showTemporaryDisableWarning(reason) {
  if (!document.body) return;

  ensureStyleElement();

  const oldWarning = document.getElementById('bionic-reading-warning');
  if (oldWarning) oldWarning.remove();

  const warning = document.createElement('div');
  warning.id = 'bionic-reading-warning';
  warning.setAttribute('role', 'alert');

  const title = document.createElement('strong');
  title.textContent = '仿生阅读出现问题，已暂时关闭';

  const body = document.createElement('div');
  body.textContent = '这个页面处理时间超过 3 秒。为避免继续卡顿，插件已在本次页面加载中关闭；刷新或重新打开页面后会再次启用。';

  const detail = document.createElement('div');
  detail.textContent = `原因：${reason}`;
  detail.style.marginTop = '6px';
  detail.style.fontSize = '12px';
  detail.style.opacity = '0.78';

  warning.appendChild(title);
  warning.appendChild(body);
  warning.appendChild(detail);
  document.body.appendChild(warning);
}

showTemporaryDisableWarning = function showTemporaryDisableWarning(reason) {
  if (!document.body) return;

  ensureStyleElement();

  const oldWarning = document.getElementById('bionic-reading-warning');
  if (oldWarning) oldWarning.remove();

  const warning = document.createElement('div');
  warning.id = 'bionic-reading-warning';
  warning.setAttribute('role', 'alert');

  const title = document.createElement('strong');
  title.textContent = '\u4eff\u751f\u9605\u8bfb\u51fa\u73b0\u95ee\u9898\uff0c\u5df2\u6682\u65f6\u5173\u95ed';

  const body = document.createElement('div');
  body.textContent = '\u8fd9\u4e2a\u9875\u9762\u5904\u7406\u65f6\u95f4\u8d85\u8fc7 3 \u79d2\u3002\u4e3a\u907f\u514d\u7ee7\u7eed\u5361\u987f\uff0c\u63d2\u4ef6\u5df2\u5728\u672c\u6b21\u9875\u9762\u52a0\u8f7d\u4e2d\u5173\u95ed\uff1b\u5237\u65b0\u6216\u91cd\u65b0\u6253\u5f00\u9875\u9762\u540e\u4f1a\u518d\u6b21\u542f\u7528\u3002';

  const detail = document.createElement('div');
  detail.textContent = `\u539f\u56e0\uff1a${reason}`;
  detail.style.marginTop = '6px';
  detail.style.fontSize = '12px';
  detail.style.opacity = '0.78';

  warning.appendChild(title);
  warning.appendChild(body);
  warning.appendChild(detail);
  document.body.appendChild(warning);
};

function removeStyles() {
  applyRunId++;
  unwrapStyledWords();
  document.getElementById('bionic-reading-warning')?.remove();
}

function temporarilyDisableForPage(reason) {
  applyRunId++;
  temporarilyDisabled = true;
  stopWithoutUnwrapping();
  showTemporaryDisableWarning(reason);
  console.warn(`[Bionic Reading] Temporarily disabled until page reload: ${reason}`);
}

function shouldSkipElement(element) {
  if (element.id === 'bionic-reading-warning') return true;
  const tag = element.tagName.toLowerCase();
  if (SKIP_TAGS.has(tag)) return true;
  if (element.closest('.bionic-reading-word')) return true;
  if (element.closest('[contenteditable="true"]')) return true;
  if (element.isContentEditable) return true;

  return false;
}

function shouldSkipTextNode(node) {
  if (!node.textContent || !node.textContent.trim()) return true;

  const parent = node.parentElement;
  if (!parent) return true;

  return shouldSkipElement(parent);
}

function countWords(text) {
  const matches = text.match(/\S+/g);
  return matches ? matches.length : 0;
}

function createStreamingCursor(root) {
  let current = root;
  let pendingCandidate = null;

  function getNextCandidate(node) {
    if (node.firstChild && !(node.nodeType === Node.ELEMENT_NODE && shouldSkipElement(node))) {
      return node.firstChild;
    }

    let cursor = node;
    while (cursor && cursor !== root) {
      if (cursor.nextSibling) return cursor.nextSibling;
      cursor = cursor.parentNode;
    }

    return null;
  }

  return {
    nextTextNode() {
      current = pendingCandidate || getNextCandidate(current);
      pendingCandidate = null;

      while (current) {
        if (current.nodeType === Node.TEXT_NODE && !shouldSkipTextNode(current)) {
          return current;
        }

        current = getNextCandidate(current);
      }

      return null;
    },

    advancePast(node) {
      pendingCandidate = getNextCandidate(node);
      current = node;
    },

    continueWith(node) {
      pendingCandidate = node;
      current = node;
    }
  };
}

function appendPart(fragment, className, text) {
  if (!text) return;
  const span = document.createElement('span');
  span.className = className;
  span.textContent = text;
  fragment.appendChild(span);
}

function createWordSpan(word) {
  if (word.length > 80 || !/[A-Za-z0-9\u00C0-\uFFFF]/.test(word)) {
    return document.createTextNode(word);
  }

  const wordSpan = document.createElement('span');
  wordSpan.className = 'bionic-reading-word';

  const strongLen = Math.min(Math.max(Number(currentSettings.boldChars) || DEFAULT_SETTINGS.boldChars, 1), word.length);
  const remainingLen = word.length - strongLen;
  const depthLevels = Math.min(Math.max(Number(currentSettings.depthLevels) || DEFAULT_SETTINGS.depthLevels, 2), 8);

  appendPart(wordSpan, 'bionic-reading-strong', word.slice(0, strongLen));

  if (remainingLen > 0) {
    const levelCount = Math.min(depthLevels, remainingLen);
    for (let level = 0; level < levelCount; level++) {
      const start = strongLen + Math.floor((remainingLen * level) / levelCount);
      const end = strongLen + Math.floor((remainingLen * (level + 1)) / levelCount);
      appendPart(wordSpan, `bionic-reading-level-${level}`, word.slice(start, end));
    }
  }

  return wordSpan;
}

function createFragmentForText(text) {
  const fragment = document.createDocumentFragment();
  const parts = text.split(/(\s+)/);

  for (const part of parts) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      fragment.appendChild(document.createTextNode(part));
    } else {
      fragment.appendChild(createWordSpan(part));
    }
  }

  return fragment;
}

function getChunkLength(text, maxChars) {
  if (text.length <= maxChars) return text.length;

  const candidate = text.slice(0, maxChars);
  const lastWhitespace = candidate.search(/\s+\S*$/);
  if (lastWhitespace > 0) return lastWhitespace;

  return maxChars;
}

function applyBionicReading() {
  if (!document.body) return;

  const runId = ++applyRunId;
  if (!currentSettings.enabled || temporarilyDisabled) return;

  const signature = getRenderSignature();
  const hasExistingRender = document.querySelector('.bionic-reading-word');

  updateCssVariables();

  if (hasExistingRender && signature === lastRenderSignature) {
    return;
  }

  if (hasExistingRender) {
    unwrapStyledWords();
    updateCssVariables();
  }

  const cursor = createStreamingCursor(document.body);
  let processedNodes = 0;
  let processedWords = 0;
  lastRenderSignature = signature;

  function finishStreaming() {
  }

  function scheduleNextBatch() {
    const delaySetting = Number(currentSettings.tickDelayMs);
    const delay = Number.isFinite(delaySetting) && delaySetting >= 0 ? delaySetting : RESOURCE_LIMITS.tickDelayMs;
    setTimeout(applyBatch, delay);
  }

  function applyBatch() {
    if (runId !== applyRunId) return;

    const tickStartedAt = performance.now();
    let charsThisTick = 0;

    const charsSetting = Number(currentSettings.charsPerTick);
    const charsPerTick = Number.isFinite(charsSetting) && charsSetting > 0 ? charsSetting : RESOURCE_LIMITS.charsPerTick;

    while (charsThisTick < charsPerTick) {
      const textNode = cursor.nextTextNode();

      if (!textNode) {
        finishStreaming();
        return;
      }

      if (performance.now() - tickStartedAt > RESOURCE_LIMITS.maxTickMs) {
        temporarilyDisableForPage(`one streaming tick took over ${RESOURCE_LIMITS.maxTickMs}ms`);
        return;
      }

      if (textNode.isConnected && !shouldSkipTextNode(textNode)) {
        const text = textNode.textContent || '';
        const remainingBudget = charsPerTick - charsThisTick;
        const chunkLength = getChunkLength(text, remainingBudget);
        const chunkText = text.slice(0, chunkLength);

        processedNodes++;
        processedWords += countWords(chunkText);

        if (processedNodes > RESOURCE_LIMITS.maxTextNodes) {
          temporarilyDisableForPage(`too many text nodes (${processedNodes})`);
          return;
        }

        if (processedWords > RESOURCE_LIMITS.maxWords) {
          temporarilyDisableForPage(`too many words (${processedWords})`);
          return;
        }

        if (chunkLength < text.length) {
          const remainderNode = textNode.splitText(chunkLength);
          cursor.continueWith(remainderNode);
        } else {
          cursor.advancePast(textNode);
        }

        textNode.replaceWith(createFragmentForText(chunkText));
        charsThisTick += chunkLength;

        if (performance.now() - tickStartedAt > RESOURCE_LIMITS.maxTickMs) {
          temporarilyDisableForPage(`one streaming tick took over ${RESOURCE_LIMITS.maxTickMs}ms`);
          return;
        }
      } else {
        charsThisTick++;
      }
    }

    scheduleNextBatch();
  }
  scheduleNextBatch();
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const previousSignature = getRenderSignature();
  currentSettings = {
    ...currentSettings,
    ...message
  };

  if (currentSettings.enabled) {
    const nextSignature = getRenderSignature();
    const hasExistingRender = document.querySelector('.bionic-reading-word');

    if (hasExistingRender && previousSignature === nextSignature) {
      updateCssVariables();
    } else {
      applyBionicReading();
    }
  } else {
    removeStyles();
  }

  sendResponse({ success: true });
});

chrome.storage.sync.get([
  'enabled',
  'boldChars',
  'depthLevels',
  'darkColor',
  'lightColor',
  'charsPerTick',
  'tickDelayMs',
  'letterSpacing'
], (result) => {
  currentSettings = {
    ...DEFAULT_SETTINGS,
    enabled: result.enabled !== false,
    boldChars: result.boldChars || DEFAULT_SETTINGS.boldChars,
    depthLevels: result.depthLevels || DEFAULT_SETTINGS.depthLevels,
    darkColor: result.darkColor || DEFAULT_SETTINGS.darkColor,
    lightColor: result.lightColor || DEFAULT_SETTINGS.lightColor,
    charsPerTick: result.charsPerTick || DEFAULT_SETTINGS.charsPerTick,
    tickDelayMs: result.tickDelayMs ?? DEFAULT_SETTINGS.tickDelayMs,
    letterSpacing: result.letterSpacing || DEFAULT_SETTINGS.letterSpacing
  };

  if (!currentSettings.enabled) return;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyBionicReading, { once: true });
  } else {
    applyBionicReading();
  }
});
