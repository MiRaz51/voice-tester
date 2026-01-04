'use strict';

const $ = (id) => document.getElementById(id);
const logEl = () => $('log');
const log = (...args) => { const s = args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' '); logEl().textContent += s + '\n'; };

let voices = [];
let filteredVoices = [];
let currentVoiceIndex = -1;
let currentWordIndex = 0;
let words = [];
let abortSequence = false;
let ttsPrimed = false;
let isCycling = false; // evita ejecuciones paralelas
let voicesLoadAttempts = 0;
let isAndroid = /android/i.test(navigator.userAgent);
let userInteracted = false;
let vocabulary = null; // cargado desde vocabulary.json

async function ensureVocabulary(){
  if (vocabulary) return vocabulary;
  
  const candidates = ['vocabulary.json', './vocabulary.json', '/vocabulary.json'];
  
  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (res.ok) {
        vocabulary = await res.json();
        log(`Vocabulario cargado: ${Object.keys(vocabulary).length} idiomas`);
        return vocabulary;
      }
    } catch(e) {
      // Intentar siguiente URL
    }
  }
  
  log('ERROR: No se pudo cargar vocabulary.json');
  return null;
}

function ariaAnnounce(msg){
  try {
    const ar = document.getElementById('ariaLive');
    if (ar) { ar.textContent = msg; }
  } catch(_) {}
}

// Etiquetas localizadas para el selector de perfiles
const PROFILE_LABELS = {
  es: {
    completa: 'Completa', basico: 'Básico', acentos: 'Acentos/Diacríticos', grafemas: 'Grafemas especiales', consonantes: 'Consonantes/Clusters', diptongos: 'Diptongos/Hiatos', homografia: 'Homografía/Acentuación', numeros: 'Números/Fechas/Moneda', abreviaturas: 'Abreviaturas/Siglas', prosodia: 'Prosodia/Puntuación', regionalismos: 'Regionalismos/Préstamos', trabalenguas: 'Trabalenguas', toponimos: 'Topónimos'
  },
  en: {
    completa: 'Complete', basico: 'Basic', acentos: 'Accents/Diacritics', grafemas: 'Special graphemes', consonantes: 'Consonants/Clusters', diptongos: 'Diphthongs/Hiatus', homografia: 'Homographs/Accentuation', numeros: 'Numbers/Dates/Currency', abreviaturas: 'Abbreviations/Acronyms', prosodia: 'Prosody/Punctuation', regionalismos: 'Regionalisms/Loanwords', trabalenguas: 'Tongue twisters', toponimos: 'Toponyms'
  },
  pt: {
    completa: 'Completa', basico: 'Básico', acentos: 'Acentos/Diacríticos', grafemas: 'Grafemas especiais', consonantes: 'Consoantes/Agrupamentos', diptongos: 'Ditongos/Hiatos', homografia: 'Homografia/Acentuação', numeros: 'Números/Datas/Moeda', abreviaturas: 'Abreviações/Siglas', prosodia: 'Prosódia/Pontuação', regionalismos: 'Regionalismos/Empréstimos', trabalenguas: 'Trava-línguas', toponimos: 'Topônimos'
  },
  fr: {
    completa: 'Complet', basico: 'Basique', acentos: 'Accents/Diacritiques', grafemas: 'Graphèmes spéciaux', consonantes: 'Consonnes/Groupes', diptongos: 'Diphtongues/Hiatus', homografia: 'Homographes/Accentuation', numeros: 'Nombres/Dates/Monnaie', abreviaturas: 'Abréviations/Sigles', prosodia: 'Prosodie/Ponctuation', regionalismos: 'Régionalismes/Emprunts', trabalenguas: 'Virelangues', toponimos: 'Toponymes'
  },
  de: {
    completa: 'Komplett', basico: 'Basis', acentos: 'Akzente/Diakritika', grafemas: 'Sondergrapheme', consonantes: 'Konsonanten/Cluster', diptongos: 'Diphthonge/Hiatus', homografia: 'Homographen/Akzent', numeros: 'Zahlen/Datum/Währung', abreviaturas: 'Abkürzungen/Akronyme', prosodia: 'Prosodie/Zeichensetzung', regionalismos: 'Regionalismen/Entlehnungen', trabalenguas: 'Zungenbrecher', toponimos: 'Toponyme'
  },
  it: {
    completa: 'Completa', basico: 'Base', acentos: 'Accenti/Diacritici', grafemas: 'Grafemi speciali', consonantes: 'Consonanti/Cluster', diptongos: 'Dittonghi/Iato', homografia: 'Omografi/Accentazione', numeros: 'Numeri/Date/Valuta', abreviaturas: 'Abbreviazioni/Sigle', prosodia: 'Prosodia/Punteggiatura', regionalismos: 'Regionalismi/Prestiti', trabalenguas: 'Scioglilingua', toponimos: 'Toponimi'
  },
  ja: {
    completa: '総合', basico: '基本', acentos: 'アクセント/ダイアクリティカル', grafemas: '特殊グラフェム', consonantes: '子音/クラスター', diptongos: '二重母音/ハイアトゥス', homografia: '同形異義/アクセント', numeros: '数字/日付/通貨', abreviaturas: '略語/頭字語', prosodia: '韻律/句読点', regionalismos: '地域語/借用語', trabalenguas: '早口言葉', toponimos: '地名'
  },
  ko: {
    completa: '전체', basico: '기본', acentos: '억양/발음기호', grafemas: '특수 그래핌', consonantes: '자음/클러스터', diptongos: '이중모음/휴지', homografia: '동형이의어/강세', numeros: '숫자/날짜/통화', abreviaturas: '약어/두문자어', prosodia: '운율/문장부호', regionalismos: '지역어/차용어', trabalenguas: '빨리 말하기', toponimos: '지명'
  },
  zh: {
    completa: '完整', basico: '基础', acentos: '重音/变音符', grafemas: '特殊字形', consonantes: '辅音/连缀', diptongos: '双元音/断音', homografia: '同形异义/重音', numeros: '数字/日期/货币', abreviaturas: '缩写/首字母词', prosodia: '韵律/标点', regionalismos: '方言/借词', trabalenguas: '绕口令', toponimos: '地名'
  }
};

function setProfileLabels(lang){
  const sel = document.getElementById('profileSelect');
  if (!sel) return;
  const labels = PROFILE_LABELS[lang] || PROFILE_LABELS.es;
  [...sel.options].forEach(opt => {
    const key = opt.value;
    if (labels[key]) opt.textContent = labels[key];
  });
}

// Devuelve palabras según idioma y perfil. Para español usa perfiles completos existentes;
// para otros idiomas usa una lista genérica por idioma.
function getProfileWordsByLang(lang, key){
  const k = key || 'completa';
  const l = lang || 'es';
  
  if (!vocabulary) return [];
  
  try {
    // 1) Buscar el perfil específico
    if (vocabulary[l] && vocabulary[l][k]) {
      return Array.isArray(vocabulary[l][k]) ? vocabulary[l][k] : [];
    }
    
    // 2) Si piden 'completa' y no existe, construir desde grupos
    if (vocabulary[l] && k === 'completa') {
      const groups = Object.keys(vocabulary[l]).filter(g => g !== 'completa');
      let out = [];
      for (const g of groups) {
        const arr = Array.isArray(vocabulary[l][g]) ? vocabulary[l][g] : [];
        out = out.concat(arr);
      }
      if (out.length) return out;
    }
    
    // 3) Fallback a 'basico' del idioma
    if (vocabulary[l] && vocabulary[l]['basico']) {
      return Array.isArray(vocabulary[l]['basico']) ? vocabulary[l]['basico'] : [];
    }
  } catch(e) {
    log(`Error cargando ${l}/${k}: ${e.message}`);
  }
  
  return [];
}


function setCyclingUI(active){
  isCycling = !!active;
  const get = (id) => document.getElementById(id);
  const cycleVoicesBtn = get('cycleVoices');
  const cycleVoicesRightBtn = get('cycleVoicesRight');
  const cycleWordsBtn = get('cycleWords');
  // const playBtn = get('play'); // Botón removido
  const prevBtn = get('prevWord');
  const nextBtn = get('nextWord');
  const loadDefaultBtn = get('loadDefaultWords');
  const clearWordsBtn = get('clearWords');
  const profileSel = get('profileSelect');
  // Detener debe permanecer habilitado
  if (cycleVoicesBtn) cycleVoicesBtn.disabled = active || !((words.length>0) && (filteredVoices.length>0));
  if (cycleVoicesRightBtn) cycleVoicesRightBtn.disabled = active || !((words.length>0) && (filteredVoices.length>0));
  if (cycleWordsBtn) cycleWordsBtn.disabled = active || !((words.length>0) && (currentVoiceIndex>=0) && filteredVoices[currentVoiceIndex]);
  // if (playBtn) playBtn.disabled = active || !(words.length>0);
  if (prevBtn) prevBtn.disabled = active || (words.length<=1);
  if (nextBtn) nextBtn.disabled = active || (words.length<=1);
  if (loadDefaultBtn) loadDefaultBtn.disabled = active;
  if (clearWordsBtn) clearWordsBtn.disabled = active;
  if (profileSel) profileSel.disabled = active;
  // Recalcular estados por si cambian palabras/voces durante el ciclo
  // Deshabilitar/rehabilitar todos los botones de la lista de voces para reflejar color de bloqueo
  try { document.querySelectorAll('.voice-item button').forEach(b => b.disabled = active); } catch(_) {}
  updateControlsEnabled();
}

function listVoices() {
  voices = speechSynthesis.getVoices() || [];
  log(`Intento ${voicesLoadAttempts + 1}: ${voices.length} voces detectadas`);
  if (isAndroid) {
    log('Dispositivo Android detectado');
    if (voices.length === 0 && !userInteracted) {
      log('⚠ Android requiere interacción del usuario. Toca cualquier botón.');
    }
    if (voices.length === 0 && userInteracted) {
      const ua = navigator.userAgent;
      if (/Chrome/i.test(ua) && !/Edg|SamsungBrowser/i.test(ua)) {
        log('❌ Chrome para Android NO soporta Web Speech API (speechSynthesis)');
        log('💡 Cambia a Samsung Internet o Microsoft Edge');
      } else if (/Firefox/i.test(ua)) {
        log('❌ Firefox para Android NO soporta Web Speech API');
        log('💡 Cambia a Samsung Internet o Microsoft Edge');
      }
    }
  }
  
  // Mostrar ejemplos de voces para debug
  if (voices.length > 0 && voices.length <= 5) {
    voices.forEach(v => log(`  - ${v.name} (${v.lang})`));
  } else if (voices.length > 5) {
    log(`  Ejemplos: ${voices.slice(0, 3).map(v => `${v.name} (${v.lang})`).join(', ')}...`);
  }
  
  refreshVoiceList();
}

function refreshVoiceList() {
  const selected = $('langFilter')?.value || 'all';
  // Filtro por idioma (prefijo). Para 'es' mantenemos heurística extendida por nombres.
  filteredVoices = voices.filter(v => {
    if (selected === 'all') return true;
    const lang = (v.lang || '').toLowerCase();
    const name = (v.name || '').toLowerCase();
    if (selected === 'es') {
      return /^es([-_].*)?$/i.test(lang) ||
             /^spa/i.test(lang) ||
             /español|spanish|spain|mexico|méxico|argentina|colombia|chile|peru|perú|uruguay|paraguay|bolivia/i.test(name);
    }
    // General: prefijo de idioma (en, pt, fr, de, it, ja, ko, zh, etc.)
    const rx = new RegExp(`^${selected}([-_].*)?$`, 'i');
    return rx.test(lang);
  });
  const list = $('voiceList');
  list.innerHTML = '';
  
  // Debug: mostrar todas las voces detectadas
  if (voices.length > 0) {
    log(`Total voces: ${voices.length}, Filtradas (${selected}): ${filteredVoices.length}`);
  }
  
  // Mostrar mensaje si no hay voces
  if (voices.length === 0) {
    const msg = document.createElement('div');
    msg.style.padding = '20px';
    msg.style.textAlign = 'center';
    msg.style.color = 'var(--muted)';
    msg.innerHTML = isAndroid 
      ? '<strong>⚠ No se detectaron voces</strong><br><br>' +
        '<strong style="color: #dc2626;">Chrome/Firefox en Android NO soportan Web Speech API</strong><br><br>' +
        '✅ <strong>Soluciones:</strong><br>' +
        '• Usa <strong>Samsung Internet Browser</strong><br>' +
        '• Usa <strong>Microsoft Edge</strong> para Android<br>' +
        '• Instala <strong>Google Text-to-Speech</strong> desde Play Store<br><br>' +
        '<small>Presiona "Recargar voces" después de cambiar de navegador</small>'
      : '<strong>⚠ No se detectaron voces</strong><br><br>Presiona "Recargar voces" o verifica que tu navegador soporte Web Speech API.';
    list.appendChild(msg);
    return;
  }
  
  if (filteredVoices.length === 0 && voices.length > 0) {
    const msg = document.createElement('div');
    msg.style.padding = '20px';
    msg.style.textAlign = 'center';
    msg.style.color = 'var(--muted)';
    const selected = $('langFilter')?.value || 'all';
    const label = selected === 'all' ? 'ningún idioma seleccionado' : `idioma "${selected}"`;
    msg.innerHTML = `<strong>No hay voces para ${label}</strong><br><br>Cambia el idioma en el selector para ver otras voces disponibles.`;
    list.appendChild(msg);
    return;
  }
  
  filteredVoices.forEach((v, i) => {
    const item = document.createElement('div');
    item.className = 'voice-item';
    item.setAttribute('role', 'option');
    const info = document.createElement('div');
    info.className = 'voice-info';
    info.textContent = `${v.name} — ${v.lang}`;
    const btn = document.createElement('button');
    btn.textContent = 'Reproducir';
    btn.setAttribute('aria-label', `Reproducir con ${v.name}`);
    // Reflejar estado de ejecución para evitar paralelos
    btn.disabled = isCycling;
    
    // Click handler for the entire voice item (selection)
    item.addEventListener('click', (e) => {
      // Don't trigger if clicking the button
      if (e.target === btn) return;
      selectVoice(i);
    });
    
    // Click handler for the play button
    btn.addEventListener('click', async (e) => {
      e.stopPropagation(); // Prevent triggering item click
      scrollToWordsPanel(); // Scroll al panel de palabras
      if (isCycling) return; // bloquear durante recorrido
      selectVoice(i);
      const text = words[currentWordIndex] || '';
      if (!text) return;
      // Busy state for this specific button
      const oldText = btn.textContent;
      btn.textContent = 'Ejecutando…';
      btn.classList.add('btn-busy');
      btn.disabled = true;
      setCyclingUI(true); // bloquear el resto de controles durante la reproducción individual
      try {
        await speakAsync(text, v);
      } finally {
        setCyclingUI(false);
        btn.classList.remove('btn-busy');
        btn.textContent = oldText;
        // Rehabilitar solo si no estamos en ciclo
        btn.disabled = isCycling;
      }
    });
    // Keyboard accessibility
    item.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        selectVoice(i);
      } else if (e.code === 'Space') {
        e.preventDefault();
        selectVoice(i);
        const text = words[currentWordIndex] || '';
        if (text) {
          try { await speakAsync(text, v); } catch(_) {}
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (i + 1 < filteredVoices.length) { selectVoice(i + 1); }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (i - 1 >= 0) { selectVoice(i - 1); }
      }
    });
    
    item.appendChild(info);
    item.appendChild(btn);
    list.appendChild(item);
  });
  if (filteredVoices.length > 0 && currentVoiceIndex < 0) {
    currentVoiceIndex = 0;
    updateCurrentVoiceLabel();
  }
  if (filteredVoices.length === 0) {
    currentVoiceIndex = -1; $('currentVoice').textContent = '—';
  }
  updateVoiceSelection();
  log(`Voces encontradas: ${filteredVoices.length}`);
  updateControlsEnabled();
  // Sincronizar estado de botones de la lista con el ciclo actual
  try { document.querySelectorAll('.voice-item button').forEach(b => b.disabled = isCycling); } catch(_) {}
}

//

function selectVoice(index) {
  currentVoiceIndex = index;
  updateCurrentVoiceLabel();
  updateVoiceSelection();
  updateControlsEnabled();
}

function updateCurrentVoiceLabel() {
  if (currentVoiceIndex >= 0 && filteredVoices[currentVoiceIndex]) {
    const v = filteredVoices[currentVoiceIndex];
    $('currentVoice').textContent = `${v.name} — ${v.lang}`;
    ariaAnnounce(`Voz seleccionada ${v.name} ${v.lang}`);
  } else {
    $('currentVoice').textContent = '—';
  }
}

function updateVoiceSelection() {
  const items = document.querySelectorAll('.voice-item');
  items.forEach((item, i) => {
    if (i === currentVoiceIndex) {
      item.classList.add('selected');
      item.setAttribute('aria-selected', 'true');
      item.setAttribute('tabindex', '0');
      // No auto-focus on load to avoid jumping to middle of the page.
      // Only focus after explicit user interaction.
      try { if (userInteracted) { item.focus({ preventScroll: true }); } } catch(_) {}
    } else {
      item.classList.remove('selected');
      item.setAttribute('aria-selected', 'false');
      item.setAttribute('tabindex', '-1');
    }
  });
}

async function loadDefaultWords() {
  await ensureVocabulary();
  const list = getProfileWordsByLang('es', 'completa');
  $('wordsInput').value = list.join('\n');
  parseWords();
  currentWordIndex = 0;
  updateCurrentWordLabel();
  updateControlsEnabled();
}

// Devuelve un perfil de palabras por clave
function getProfileWords(key){
  // 1) Preferir datos desde vocabulary.json (idioma es)
  try {
    if (vocabulary && vocabulary.es) {
      const v = vocabulary.es;
      if (key === 'completa') {
        if (Array.isArray(v.completa)) return v.completa;
        const groups = ['acentos','grafemas','consonantes','diptongos','homografia','numeros','abreviaturas','prosodia','regionalismos','trabalenguas','toponimos'];
        let out = [];
        for (const g of groups) { if (Array.isArray(v[g])) out = out.concat(v[g]); }
        if (out.length) return out;
      } else if (Array.isArray(v[key])) {
        return v[key];
      } else if (key === 'basico' && Array.isArray(v.basico)) {
        return v.basico;
      }
    }
  } catch(_) {}
  // 2) Sin fallback interno: devolver lista vacía
  return [];
}

function parseWords() {
  words = $('wordsInput').value
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean);
  if (currentWordIndex >= words.length) currentWordIndex = Math.max(0, words.length - 1);
  log(`Palabras cargadas: ${words.length}`);
  updateControlsEnabled();
}

function updateCurrentWordLabel() {
  $('currentWord').textContent = words[currentWordIndex] || '—';
  highlightCurrentWordInTextarea();
  const w = words[currentWordIndex];
  if (w) ariaAnnounce(`Palabra actual ${w}`);
}

async function speak(text, voice) {
  try { speechSynthesis.cancel(); } catch(_) {}
  await waitForVoices();
  await primeTTS(voice);
  try { speechSynthesis.resume(); } catch(_) {}
  const msg = new SpeechSynthesisUtterance(text);
  const rate = parseFloat($('rate').value) || 0.9;
  const pitch = parseFloat($('pitch').value) || 1.0;
  const volume = parseFloat($('volume').value) || 1.0;
  const autoLang = $('autoLang')?.checked;
  msg.rate = rate; msg.pitch = pitch; msg.volume = volume;
  if (voice) { msg.voice = voice; msg.lang = autoLang ? (voice.lang || 'es-ES') : 'es-ES'; }
  else { msg.lang = 'es-ES'; }
  msg.onstart = ()=>log(`▶ ${text}`);
  msg.onend = ()=>log('⏹ Fin');
  msg.onerror = (e)=>log('Error:', e.message || e);
  const queue = $('queue')?.checked;
  if (!queue) try { speechSynthesis.cancel(); } catch(_) {}
  try { speechSynthesis.speak(msg); } catch(e) { log('speak error', e); }
}

function speakAsync(text, voice) {
  return new Promise(async (resolve) => {
    try { speechSynthesis.cancel(); } catch(_) {}
    await waitForVoices();
    await primeTTS(voice);
    try { speechSynthesis.resume(); } catch(_) {}
    const msg = new SpeechSynthesisUtterance(text);
    const rate = parseFloat($('rate').value) || 0.9;
    const pitch = parseFloat($('pitch').value) || 1.0;
    const volume = parseFloat($('volume').value) || 1.0;
    const autoLang = $('autoLang')?.checked;
    msg.rate = rate; msg.pitch = pitch; msg.volume = volume;
    if (voice) { msg.voice = voice; msg.lang = autoLang ? (voice.lang || 'es-ES') : 'es-ES'; }
    else { msg.lang = 'es-ES'; }
    msg.onend = () => resolve('end');
    msg.onerror = () => resolve('error');
    const queue = $('queue')?.checked;
    if (!queue) try { speechSynthesis.cancel(); } catch(_) {}
    try { speechSynthesis.speak(msg); } catch(_) { resolve('error'); }
  });
}

// Realiza un "prime" del motor TTS con un enunciado silencioso, solo una vez
function primeTTS(voice) {
  if (ttsPrimed) return Promise.resolve();
  return new Promise((resolve) => {
    try {
      const u = new SpeechSynthesisUtterance(' '); // espacio en blanco
      u.volume = 0.0; // completamente mudo para evitar oír una "a"
      u.rate = 1.0; u.pitch = 1.0;
      const autoLang = $('autoLang')?.checked;
      if (voice) { u.voice = voice; u.lang = autoLang ? (voice.lang || 'es-ES') : 'es-ES'; }
      else { u.lang = 'es-ES'; }
      u.onend = () => { ttsPrimed = true; resolve(); };
      u.onerror = () => { /* no establecer primed en error para evitar falsos positivos */ resolve(); };
      // Reanudar por si el motor está en pausa
      try { speechSynthesis.resume(); } catch(_) {}
      speechSynthesis.speak(u);
    } catch(_) {
      // No establecer primed en caso de excepción
      resolve();
    }
  });
}

// Espera a que el listado de voces esté disponible (especialmente en Chrome y Android)
function waitForVoices(timeoutMs = 3000) {
  return new Promise((resolve) => {
    const ready = () => {
      const list = speechSynthesis.getVoices() || [];
      if (list.length > 0) { 
        voices = list;
        resolve(); 
        return true; 
      }
      return false;
    };
    if (ready()) return;
    let done = false;
    const handler = () => { 
      if (!done && ready()) { 
        done = true; 
        cleanup();
        // Actualizar lista después de cargar voces
        if (voices.length > 0) {
          setTimeout(() => refreshVoiceList(), 100);
        }
      } 
    };
    const cleanup = () => {
      try { speechSynthesis.removeEventListener('voiceschanged', handler); } catch(_) {}
      clearTimeout(timer);
    };
    try { speechSynthesis.addEventListener('voiceschanged', handler); } catch(_) {}
    const timer = setTimeout(() => { 
      if (!done) { 
        done = true; 
        cleanup(); 
        // Último intento de obtener voces
        const finalList = speechSynthesis.getVoices() || [];
        if (finalList.length > 0) {
          voices = finalList;
          setTimeout(() => refreshVoiceList(), 100);
        }
        resolve(); 
      } 
    }, timeoutMs);
  });
}


function highlightCurrentWordInTextarea() {
  const ta = $('wordsInput');
  if (!ta) return;
  const lines = ta.value.split(/\r?\n/);
  const idx = Math.max(0, Math.min(currentWordIndex, lines.length - 1));
  let start = 0;
  for (let i = 0; i < idx; i++) {
    start += lines[i].length + 1; // +1 por salto de línea
  }
  const end = start + (lines[idx]?.length || 0);
  try {
    // Evitar enfocar en carga inicial para no hacer scroll automático.
    if (userInteracted) ta.focus();
    ta.setSelectionRange(start, end);
  } catch(_) {}

  // Centrar visualmente la línea seleccionada en el viewport del textarea
  try {
    const cs = getComputedStyle(ta);
    // calcular altura de línea en px: font-size * line-height (si es número), o parsear si viene en px
    const fs = parseFloat(cs.fontSize) || 16;
    let lh = cs.lineHeight;
    let linePx = 24; // fallback
    if (lh.endsWith('px')) {
      linePx = parseFloat(lh) || (fs * 1.5);
    } else {
      const mult = parseFloat(lh);
      linePx = (isNaN(mult) ? (fs * 1.5) : fs * mult);
    }
    const targetTop = idx * linePx;
    const centerOffset = (ta.clientHeight - linePx) / 2;
    const newScrollTop = Math.max(0, targetTop - centerOffset);
    ta.scrollTop = newScrollTop;
  } catch(_) {}
}

// UI Handlers - Event listeners movidos después del DOMContentLoaded

// Función para scroll a los controles de palabras (botones Cargar/Limpiar quedan arriba)
function scrollToWordsPanel() {
  const currentWordStatus = document.getElementById('currentWordStatus');
  if (currentWordStatus) {
    currentWordStatus.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

// ============================================================================
// EVENT LISTENERS - Todos movidos después del DOMContentLoaded (línea ~750)
// ============================================================================
// Los siguientes event listeners están definidos después del DOMContentLoaded
// para asegurar que los elementos del DOM existan antes de agregar listeners:
// - refreshVoices, exportVoices, langFilter
// - rate, pitch, volume sliders
// - wordsInput (input y click)
// - stop, prevWord, nextWord
// - cycleVoices, cycleVoicesRight, cycleWords
// - loadDefaultWords, clearWords
// - profileSelect
// ============================================================================

// Código de event listeners comentado - Ver implementación después del DOMContentLoaded

// Habilitar/Deshabilitar controles según estado
function updateControlsEnabled(){
  try {
    const hasWords = words.length > 0;
    const hasVoices = filteredVoices.length > 0;
    const hasSelection = currentVoiceIndex >= 0 && !!filteredVoices[currentVoiceIndex];
    const get = (id) => document.getElementById(id);

    // const playBtn = get('play'); // Botón removido
    const cycleVoicesBtn = get('cycleVoices');
    const cycleVoicesRightBtn = get('cycleVoicesRight');
    const cycleWordsBtn = get('cycleWords');
    const prevBtn = get('prevWord');
    const nextBtn = get('nextWord');
    const loadDefaultBtn = get('loadDefaultWords');
    const clearWordsBtn = get('clearWords');
    const profileSel = get('profileSelect');
    // if (playBtn) playBtn.disabled = isCycling || !hasWords;
    if (cycleVoicesBtn) cycleVoicesBtn.disabled = isCycling || !(hasWords && hasVoices);
    if (cycleVoicesRightBtn) cycleVoicesRightBtn.disabled = isCycling || !(hasWords && hasVoices);
    if (cycleWordsBtn) cycleWordsBtn.disabled = isCycling || !(hasWords && hasSelection);
    if (prevBtn) prevBtn.disabled = isCycling || words.length <= 1;
    if (nextBtn) nextBtn.disabled = isCycling || words.length <= 1;
    if (loadDefaultBtn) loadDefaultBtn.disabled = isCycling;
    if (clearWordsBtn) clearWordsBtn.disabled = isCycling;
    if (profileSel) profileSel.disabled = isCycling;
  } catch(_) {}
}

// Inicializar
async function loadInitialWords(){
  const sel = document.getElementById('profileSelect');
  if (sel) sel.value = 'completa';
  
  const initLang = (document.getElementById('langFilter')?.value) || 'es';
  setProfileLabels(initLang);
  
  await ensureVocabulary();
  
  let initList = getProfileWordsByLang(initLang, 'completa');
  if (!initList.length) {
    initList = getProfileWordsByLang('es', 'completa');
  }
  
  $('wordsInput').value = initList.join('\n');
  parseWords();
  currentWordIndex = 0;
  updateCurrentWordLabel();
  updateControlsEnabled();
  
  try { localStorage.setItem('vt_profile', 'completa'); } catch(_) {}
}

window.addEventListener('DOMContentLoaded', async () => {
  log('Iniciando Voice Tester...');
  log('Navegador: ' + navigator.userAgent.substring(0, 80) + '...');
  log('Plataforma: ' + (isAndroid ? 'Android' : navigator.platform));
  
  // Detectar navegador específico en Android
  if (isAndroid) {
    const ua = navigator.userAgent;
    let browser = 'Desconocido';
    if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet ✅';
    else if (/Edg/i.test(ua)) browser = 'Microsoft Edge ✅';
    else if (/Chrome/i.test(ua)) browser = 'Chrome ❌ (no soporta TTS)';
    else if (/Firefox/i.test(ua)) browser = 'Firefox ❌ (no soporta TTS)';
    log('Navegador detectado: ' + browser);
  }
  
  if (speechSynthesis.onvoiceschanged !== undefined) {
    speechSynthesis.onvoiceschanged = () => { 
      log('Evento voiceschanged disparado');
      listVoices(); 
    };
  }
  
  // Cargar palabras iniciales
  await loadInitialWords();

  // Luego esperar por voces y listarlas
  await waitForVoices(2000);
  listVoices();
  
  // En Android, si no hay voces, mostrar instrucciones
  if (isAndroid && voices.length === 0) {
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    log('📱 ANDROID: NO SE DETECTARON VOCES');
    log('');
    log('⚠️ LIMITACIÓN IMPORTANTE:');
    log('Chrome/Firefox en Android NO soportan Web Speech API');
    log('para síntesis de voz (speechSynthesis).');
    log('');
    log('🔧 SOLUCIONES:');
    log('1. Usa Samsung Internet Browser (tiene soporte TTS)');
    log('2. Usa Microsoft Edge para Android');
    log('3. Instala "Google Text-to-Speech" desde Play Store');
    log('');
    log('📋 PASOS SI USAS SAMSUNG INTERNET:');
    log('• Abre esta página en Samsung Internet');
    log('• Presiona "Recargar voces"');
    log('• Las voces del sistema aparecerán');
    log('');
    log('⚙️ CONFIGURAR TTS EN ANDROID:');
    log('Ajustes > Idioma > Salida de texto a voz');
    log('Selecciona "Motor de Google" y descarga voces');
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  }
  
  // ============================================================================
  // EVENT LISTENERS - Todos dentro del DOMContentLoaded
  // ============================================================================
  
  // Botón Recargar voces
  $('refreshVoices').addEventListener('click', async () => {
    userInteracted = true;
    voicesLoadAttempts++;
    log('Recargando voces...');
    
    if (isAndroid) {
      try {
        const u = new SpeechSynthesisUtterance(' ');
        u.volume = 0;
        speechSynthesis.speak(u);
        await new Promise(r => setTimeout(r, 100));
      } catch(e) {
        log('Error al inicializar TTS:', e.message);
      }
    }
    
    await waitForVoices(3000);
    listVoices();
    
    if (isAndroid && voices.length === 0 && voicesLoadAttempts < 2) {
      log('Reintentando en 1 segundo...');
      await new Promise(r => setTimeout(r, 1000));
      await waitForVoices(2000);
      listVoices();
    } else if (isAndroid && voices.length === 0 && voicesLoadAttempts >= 2) {
      log('');
      log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      log('❌ NO SE PUDIERON CARGAR VOCES');
      log('');
      const ua = navigator.userAgent;
      if (/Chrome/i.test(ua) && !/Edg|SamsungBrowser/i.test(ua)) {
        log('Tu navegador: Chrome para Android');
        log('Estado: NO COMPATIBLE con Web Speech API');
      } else if (/Firefox/i.test(ua)) {
        log('Tu navegador: Firefox para Android');
        log('Estado: NO COMPATIBLE con Web Speech API');
      } else {
        log('Verifica que tengas instalado:');
        log('• Google Text-to-Speech (Play Store)');
      }
      log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    }
  });
  
  // Botón Exportar lista
  $('exportVoices').addEventListener('click', () => {
    const selected = ($('langFilter')?.value) || 'all';
    const all = speechSynthesis.getVoices();
    log('═══════════════════════════════════════');
    log('TODAS LAS VOCES DISPONIBLES:');
    all.forEach((v, idx) => {
      log(`${idx + 1}. ${v.name} | lang: "${v.lang}" | default: ${v.default}`);
    });
    log('═══════════════════════════════════════');
    
    const list = all.filter(v => {
      if (selected === 'all') return true;
      const lang = (v.lang || '').toLowerCase();
      if (selected === 'es') return /^es([-_].*)?$/i.test(lang) || /^spa/i.test(lang);
      const rx = new RegExp(`^${selected}([-_].*)?$`, 'i');
      return rx.test(lang);
    });
    const lines = list.map(v => `${v.name} — ${v.lang}${v.default ? ' [default]' : ''}`);
    const content = lines.join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'voices.txt'; a.click(); URL.revokeObjectURL(url);
  });
  
  // Filtro de idioma
  $('langFilter').addEventListener('change', async () => {
    refreshVoiceList();
    const lang = $('langFilter')?.value || 'es';
    setProfileLabels(lang);
    await ensureVocabulary();
    
    const key = (document.getElementById('profileSelect')?.value) || 'completa';
    let list = getProfileWordsByLang(lang, key);
    if (!list.length) list = getProfileWordsByLang(lang, 'completa');
    if (!list.length) list = getProfileWordsByLang('es', 'completa');
    
    $('wordsInput').value = list.join('\n');
    parseWords();
    currentWordIndex = 0;
    updateCurrentWordLabel();
  });
  
  // Sliders de control
  $('rate').addEventListener('input', (e) => $('rateVal').textContent = e.target.value);
  $('pitch').addEventListener('input', (e) => $('pitchVal').textContent = e.target.value);
  $('volume').addEventListener('input', (e) => $('volumeVal').textContent = e.target.value);
  
  // Textarea de palabras
  $('wordsInput').addEventListener('input', parseWords);
  $('wordsInput').addEventListener('click', (e) => {
    const ta = e.target;
    const pos = ta.selectionStart || 0;
    const before = ta.value.slice(0, pos);
    const line = before.split(/\r?\n/).length - 1;
    currentWordIndex = Math.max(0, Math.min(line, words.length - 1));
    updateCurrentWordLabel();
  });
  
  // Botones de navegación
  $('stop').addEventListener('click', () => { 
    scrollToWordsPanel();
    abortSequence = true; 
    try { speechSynthesis.cancel(); } catch(_) {} 
  });
  
  $('prevWord').addEventListener('click', () => { 
    scrollToWordsPanel();
    currentWordIndex = Math.max(0, currentWordIndex - 1); 
    updateCurrentWordLabel(); 
  });
  
  $('nextWord').addEventListener('click', () => { 
    scrollToWordsPanel();
    currentWordIndex = Math.min(words.length - 1, currentWordIndex + 1); 
    updateCurrentWordLabel(); 
  });
  
  // Botón Recorrer todas las voces (izquierda)
  const cycleVoicesBtnLeft = $('cycleVoices');
  if (cycleVoicesBtnLeft) {
    cycleVoicesBtnLeft.addEventListener('click', async () => {
      scrollToWordsPanel();
      const text = words[currentWordIndex] || '';
      if (!text || isCycling) return;
      abortSequence = false;
      const oldText = cycleVoicesBtnLeft.textContent;
      cycleVoicesBtnLeft.textContent = 'Ejecutando…';
      cycleVoicesBtnLeft.classList.add('btn-busy');
      setCyclingUI(true);
      try {
        for (let i = 0; i < filteredVoices.length; i++) {
          if (abortSequence) break;
          selectVoice(i);
          await speakAsync(text, filteredVoices[i]);
          if (abortSequence) break;
          await new Promise(r => setTimeout(r, 1000));
        }
      } finally {
        setCyclingUI(false);
        cycleVoicesBtnLeft.classList.remove('btn-busy');
        cycleVoicesBtnLeft.textContent = oldText;
      }
    });
  }
  
  // Botón Recorrer todas las voces (derecha)
  const cycleVoicesRightBtn = $('cycleVoicesRight');
  if (cycleVoicesRightBtn) {
    cycleVoicesRightBtn.addEventListener('click', async () => {
      scrollToWordsPanel();
      const text = words[currentWordIndex] || '';
      if (!text || isCycling) return;
      abortSequence = false;
      const oldText = cycleVoicesRightBtn.textContent;
      cycleVoicesRightBtn.textContent = 'Ejecutando…';
      cycleVoicesRightBtn.classList.add('btn-busy');
      setCyclingUI(true);
      try {
        for (let i = 0; i < filteredVoices.length; i++) {
          if (abortSequence) break;
          selectVoice(i);
          await speakAsync(text, filteredVoices[i]);
          if (abortSequence) break;
          await new Promise(r => setTimeout(r, 1000));
        }
      } finally {
        setCyclingUI(false);
        cycleVoicesRightBtn.classList.remove('btn-busy');
        cycleVoicesRightBtn.textContent = oldText;
      }
    });
  }
  
  // Botón Recorrer todas las palabras
  $('cycleWords').addEventListener('click', async () => {
    scrollToWordsPanel();
    const v = (currentVoiceIndex >= 0) ? filteredVoices[currentVoiceIndex] : null;
    if (!v || isCycling) return;
    abortSequence = false;
    const btn = document.getElementById('cycleWords');
    const oldText = btn ? btn.textContent : '';
    if (btn) { btn.textContent = 'Ejecutando…'; btn.classList.add('btn-busy'); }
    setCyclingUI(true);
    try {
      for (let i = 0; i < words.length; i++) {
        if (abortSequence) break;
        currentWordIndex = i;
        updateCurrentWordLabel();
        await speakAsync(words[i], v);
        if (abortSequence) break;
        await new Promise(r => setTimeout(r, 1000));
      }
    } finally {
      setCyclingUI(false);
      if (btn) { btn.classList.remove('btn-busy'); btn.textContent = oldText; }
    }
  });
  
  // Selector de perfil
  const profileSelect = document.getElementById('profileSelect');
  if (profileSelect) {
    profileSelect.addEventListener('change', async ()=>{
      if (isCycling) return;
      
      const key = profileSelect.value || 'completa';
      const lang = (document.getElementById('langFilter')?.value) || 'es';
      await ensureVocabulary();
      
      let list = getProfileWordsByLang(lang, key);
      if (!list.length) list = getProfileWordsByLang(lang, 'completa');
      if (!list.length) list = getProfileWordsByLang('es', 'completa');
      
      $('wordsInput').value = list.join('\n');
      parseWords();
      currentWordIndex = 0;
      updateCurrentWordLabel();
      
      try { localStorage.setItem('vt_profile', key); } catch(_) {}
    });
    
    // Botón Cargar lista por defecto
    const loadBtn = document.getElementById('loadDefaultWords');
    if (loadBtn) {
      loadBtn.removeEventListener('click', loadDefaultWords);
      loadBtn.addEventListener('click', async ()=>{
        scrollToWordsPanel();
        if (isCycling) return;
        
        const key = profileSelect.value || 'completa';
        const lang = (document.getElementById('langFilter')?.value) || 'es';
        await ensureVocabulary();
        
        let list = getProfileWordsByLang(lang, key);
        if (!list.length) list = getProfileWordsByLang(lang, 'completa');
        if (!list.length) list = getProfileWordsByLang('es', 'completa');
        
        $('wordsInput').value = list.join('\n');
        parseWords();
        currentWordIndex = 0;
        updateCurrentWordLabel();
        
        try { localStorage.setItem('vt_profile', key); } catch(_) {}
      });
    }
    
    // Botón Limpiar lista
    const clearBtn = document.getElementById('clearWords');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        scrollToWordsPanel();
        $('wordsInput').value = '';
        parseWords();
        updateCurrentWordLabel();
      });
    }
  }
  
  // Palabras ya cargadas arriba
  // Asegurar que al abrir no se desplace al centro por algún foco previo
  try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch(_) { try { window.scrollTo(0,0); } catch(_) {} }
});
