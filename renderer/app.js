const params = new URLSearchParams(window.location.search);
const noteId = params.get('id');

let noteState = null;
let nextTaskPriority = false;

// Doodle Canvas State
let isDrawing = false;
let currentInk = '#3a3028';
let currentBrushSize = 3;
let isEraser = false;

const wrapperEl = document.getElementById('sheet-wrapper');
const paperEl = document.getElementById('paper');
const fastenerEl = document.getElementById('fastener');
const titleInput = document.getElementById('note-title');
const taskListEl = document.getElementById('task-list');
const newTaskInput = document.getElementById('new-task-input');
const progressBadge = document.getElementById('progress-badge');
const freeTextEl = document.getElementById('free-text');
const gratitudeEl = document.getElementById('gratitude-input');
const stickerLayerEl = document.getElementById('sticker-layer');
const polaroidLayerEl = document.getElementById('polaroid-layer');
const doodlePadEl = document.getElementById('doodle-pad');
const doodleCanvas = document.getElementById('doodle-canvas');
const doodleCtx = doodleCanvas ? doodleCanvas.getContext('2d') : null;

const ALIGN_CYCLE = ['left', 'center', 'right'];
const POLAROID_TILTS = [-3.5, 2.8, -2.0, 3.4, -2.7, 1.9];

async function init() {
  noteState = await window.doodleAPI.getNote(noteId);

  if (!Array.isArray(noteState.polaroids)) {
    const legacy = Array.isArray(noteState.polaroidImages)
      ? noteState.polaroidImages
      : noteState.polaroidImage
        ? [noteState.polaroidImage]
        : [];

    noteState.polaroids = legacy.map((src, idx) => ({
      id: Date.now() + idx,
      src,
      x: 24 + idx * 105,
      y: 280,
      rotate: POLAROID_TILTS[idx % POLAROID_TILTS.length]
    }));
    saveState();
  }

  const startupEnabled = await window.doodleAPI.getStartupStatus();
  document.getElementById('chk-startup').checked = startupEnabled;

  bindEvents();
  setupDoodleCanvas();
  renderAll();
}

function saveState() {
  window.doodleAPI.updateNote(noteState);
}

function setupDoodleCanvas() {
  if (!doodleCanvas || !doodleCtx) return;

  const resizeCanvas = () => {
    const rect = doodleCanvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const saved = noteState?.tabs?.doodleDataUrl;
    doodleCanvas.width = rect.width;
    doodleCanvas.height = rect.height;
    if (saved) {
      const img = new Image();
      img.onload = () => doodleCtx.drawImage(img, 0, 0);
      img.src = saved;
    }
  };

  window.addEventListener('resize', resizeCanvas);

  const getCoords = e => {
    const rect = doodleCanvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  };

  doodleCanvas.addEventListener('mousedown', e => {
    e.stopPropagation();
    isDrawing = true;
    const { x, y } = getCoords(e);
    doodleCtx.beginPath();
    doodleCtx.moveTo(x, y);
  });

  doodleCanvas.addEventListener('mousemove', e => {
    if (!isDrawing) return;
    const { x, y } = getCoords(e);
    doodleCtx.lineCap = 'round';
    doodleCtx.lineJoin = 'round';
    doodleCtx.lineWidth = isEraser ? currentBrushSize * 3 : currentBrushSize;
    if (isEraser) {
      doodleCtx.globalCompositeOperation = 'destination-out';
    } else {
      doodleCtx.globalCompositeOperation = 'source-over';
      doodleCtx.strokeStyle = currentInk;
    }
    doodleCtx.lineTo(x, y);
    doodleCtx.stroke();
  });

  const stopDrawing = () => {
    if (!isDrawing) return;
    isDrawing = false;
    doodleCtx.globalCompositeOperation = 'source-over';
    if (noteState && noteState.tabs) {
      noteState.tabs.doodleDataUrl = doodleCanvas.toDataURL('image/png');
      saveState();
    }
  };

  doodleCanvas.addEventListener('mouseup', stopDrawing);
  doodleCanvas.addEventListener('mouseleave', stopDrawing);

  // Ink color swatches
  document.querySelectorAll('#ink-swatches button').forEach(btn => {
    btn.addEventListener('click', () => {
      isEraser = false;
      document.getElementById('btn-doodle-eraser').classList.remove('active');
      currentInk = btn.dataset.ink;
      document.querySelectorAll('#ink-swatches button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  document.getElementById('doodle-size').addEventListener('input', e => {
    currentBrushSize = Number(e.target.value);
  });

  document.getElementById('btn-doodle-eraser').addEventListener('click', e => {
    isEraser = !isEraser;
    e.currentTarget.classList.toggle('active', isEraser);
  });

  document.getElementById('btn-doodle-clear').addEventListener('click', () => {
    doodleCtx.clearRect(0, 0, doodleCanvas.width, doodleCanvas.height);
    if (noteState && noteState.tabs) {
      noteState.tabs.doodleDataUrl = '';
      saveState();
    }
  });
}

function loadSavedDoodle() {
  if (!doodleCanvas || !doodleCtx) return;
  requestAnimationFrame(() => {
    const rect = doodleCanvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      doodleCanvas.width = rect.width;
      doodleCanvas.height = rect.height;
    }
    doodleCtx.clearRect(0, 0, doodleCanvas.width, doodleCanvas.height);
    const dataUrl = noteState?.tabs?.doodleDataUrl;
    if (dataUrl) {
      const img = new Image();
      img.onload = () => doodleCtx.drawImage(img, 0, 0);
      img.src = dataUrl;
    }
  });
}

function renderAll() {
  const tpl = noteState.template || 'journal';
  wrapperEl.className = `sheet-wrapper template-${tpl}`;

  // Paper & Fastener
  paperEl.style.backgroundColor = noteState.color;
  paperEl.style.opacity = noteState.opacity;
  paperEl.className = `paper texture-${noteState.texture}`;
  fastenerEl.className = `fastener tape-${noteState.tape}`;

  // Typography
  paperEl.style.fontFamily = noteState.fontFamily;
  paperEl.style.fontSize = `${noteState.fontSize}px`;
  paperEl.style.color = noteState.fontColor;
  paperEl.style.textAlign = noteState.textAlign;
  paperEl.style.fontWeight = noteState.isBold ? '700' : '400';
  paperEl.style.fontStyle = noteState.isItalic ? 'italic' : 'normal';

  // Template-specific visibility
  const checklistSec = document.getElementById('checklist-section');
  const moodSec = document.getElementById('mood-section');
  const scrapbookRow = document.getElementById('scrapbook-row');
  const bottomTabs = document.getElementById('bottom-tabs');

  if (tpl === 'journal') {
    checklistSec.classList.remove('hidden');
    moodSec.classList.remove('hidden');
    scrapbookRow.classList.remove('hidden');
    freeTextEl.classList.add('hidden');
    doodlePadEl.classList.add('hidden');
    bottomTabs.classList.add('hidden');
    progressBadge.classList.remove('hidden');
  } else if (tpl === 'tabbed') {
    moodSec.classList.add('hidden');
    scrapbookRow.classList.add('hidden');
    bottomTabs.classList.remove('hidden');

    const activeTab = noteState.activeTab || 'tasks';
    document.querySelectorAll('#bottom-tabs button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === activeTab);
    });

    if (activeTab === 'tasks') {
      checklistSec.classList.remove('hidden');
      progressBadge.classList.remove('hidden');
      freeTextEl.classList.add('hidden');
      doodlePadEl.classList.add('hidden');
    } else if (activeTab === 'ideas') {
      checklistSec.classList.add('hidden');
      progressBadge.classList.add('hidden');
      doodlePadEl.classList.add('hidden');
      freeTextEl.classList.remove('hidden');
      freeTextEl.value = noteState.tabs.ideas || '';
    } else if (activeTab === 'doodles') {
      checklistSec.classList.add('hidden');
      progressBadge.classList.add('hidden');
      freeTextEl.classList.add('hidden');
      doodlePadEl.classList.remove('hidden');
      loadSavedDoodle();
    }
  } else if (tpl === 'kraft') {
    checklistSec.classList.add('hidden');
    moodSec.classList.add('hidden');
    scrapbookRow.classList.add('hidden');
    bottomTabs.classList.add('hidden');
    progressBadge.classList.add('hidden');
    doodlePadEl.classList.add('hidden');
    freeTextEl.classList.remove('hidden');
    freeTextEl.value = noteState.freeText || '';
  }

  // Mood
  document.querySelectorAll('#mood-pills button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.mood === noteState.mood);
  });

  // Sync Controls & Desktop/Floating Mode Badge
  document.getElementById('select-texture').value = noteState.texture;
  document.getElementById('select-tape').value = noteState.tape;
  document.getElementById('select-font').value = noteState.fontFamily;
  document.getElementById('input-font-color').value = noteState.fontColor;
  document.getElementById('input-size').value = noteState.fontSize;
  document.getElementById('input-opacity').value = noteState.opacity;

  const pinBtn = document.getElementById('btn-pin');
  pinBtn.textContent = noteState.alwaysOnTop ? '📍 Float' : '🖥️ Desktop';
  pinBtn.classList.toggle('floating', Boolean(noteState.alwaysOnTop));
  document.getElementById('chk-float-all').checked = Boolean(noteState.alwaysOnTop);

  titleInput.value = noteState.title || '';
  gratitudeEl.value = noteState.gratitude || '';

  renderTasks();
  renderPolaroids();
  renderStickers();
}

function renderPolaroids() {
  if (!polaroidLayerEl) return;
  polaroidLayerEl.innerHTML = '';

  (noteState.polaroids || []).forEach(item => {
    const card = document.createElement('div');
    card.className = 'polaroid-card';
    card.style.left = `${item.x}px`;
    card.style.top = `${item.y}px`;
    card.style.transform = `rotate(${item.rotate || 0}deg)`;
    card.title = 'Drag anywhere to move • Double-click to swap photo';

    const tape = document.createElement('div');
    tape.className = 'polaroid-tape';

    const img = document.createElement('img');
    img.src = item.src;
    img.alt = 'Memory';

    const removeBtn = document.createElement('button');
    removeBtn.className = 'polaroid-remove';
    removeBtn.textContent = '×';
    removeBtn.title = 'Remove photo';
    removeBtn.addEventListener('click', e => {
      e.stopPropagation();
      noteState.polaroids = noteState.polaroids.filter(p => p.id !== item.id);
      saveState();
      renderPolaroids();
    });

    card.addEventListener('mousedown', e => {
      if (e.target === removeBtn) return;
      e.stopPropagation();
      const startX = e.clientX - item.x;
      const startY = e.clientY - item.y;

      const onMove = moveEvt => {
        item.x = moveEvt.clientX - startX;
        item.y = moveEvt.clientY - startY;
        card.style.left = `${item.x}px`;
        card.style.top = `${item.y}px`;
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        saveState();
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    card.addEventListener('dblclick', async e => {
      e.stopPropagation();
      const picked = await window.doodleAPI.pickPolaroidImages(false);
      if (picked && picked.length > 0) {
        item.src = picked[0];
        saveState();
        renderPolaroids();
      }
    });

    card.appendChild(tape);
    card.appendChild(img);
    card.appendChild(removeBtn);
    polaroidLayerEl.appendChild(card);
  });
}

async function addNewPolaroidPhotos() {
  const picked = await window.doodleAPI.pickPolaroidImages(true);
  if (picked && picked.length > 0) {
    noteState.polaroids = noteState.polaroids || [];
    picked.forEach((src, i) => {
      const count = noteState.polaroids.length;
      noteState.polaroids.push({
        id: Date.now() + i,
        src,
        x: 35 + ((count * 32) % 180),
        y: 120 + ((count * 28) % 180),
        rotate: POLAROID_TILTS[count % POLAROID_TILTS.length]
      });
    });
    saveState();
    renderPolaroids();
  }
}

function getActiveTaskArray() {
  if (noteState.template === 'tabbed') {
    return noteState.tabs.tasks;
  }
  return noteState.tasks || [];
}

function renderTasks() {
  const tasks = getActiveTaskArray();
  taskListEl.innerHTML = '';

  const sorted = [...tasks].sort((a, b) => Number(a.completed) - Number(b.completed));

  sorted.forEach(task => {
    const li = document.createElement('li');
    li.className = `task-item ${task.completed ? 'completed' : ''}`;

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = task.completed;
    cb.addEventListener('change', () => {
      task.completed = cb.checked;
      saveState();
      renderTasks();
    });

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'task-text';
    input.value = task.text;
    input.addEventListener('input', () => {
      task.text = input.value;
      saveState();
    });

    li.appendChild(cb);
    if (task.priority) {
      const badge = document.createElement('span');
      badge.className = 'priority-dot';
      badge.textContent = '!';
      li.appendChild(badge);
    }
    li.appendChild(input);

    const delBtn = document.createElement('button');
    delBtn.className = 'del-task';
    delBtn.textContent = '×';
    delBtn.addEventListener('click', () => {
      if (noteState.template === 'tabbed') {
        noteState.tabs.tasks = noteState.tabs.tasks.filter(t => t.id !== task.id);
      } else {
        noteState.tasks = noteState.tasks.filter(t => t.id !== task.id);
      }
      saveState();
      renderTasks();
    });

    li.appendChild(delBtn);
    taskListEl.appendChild(li);
  });

  const done = tasks.filter(t => t.completed).length;
  progressBadge.textContent = `${done}/${tasks.length}`;
}

function renderStickers() {
  stickerLayerEl.innerHTML = '';
  (noteState.stickers || []).forEach(st => {
    const el = document.createElement('div');
    el.className = 'placed-sticker';
    el.textContent = st.emoji;
    el.style.left = `${st.x}px`;
    el.style.top = `${st.y}px`;
    el.style.transform = `rotate(${st.rotate || 0}deg)`;
    el.title = 'Drag to move • Double-click to peel off';

    el.addEventListener('mousedown', e => {
      e.stopPropagation();
      const startX = e.clientX - st.x;
      const startY = e.clientY - st.y;

      const onMove = moveEvent => {
        st.x = moveEvent.clientX - startX;
        st.y = moveEvent.clientY - startY;
        el.style.left = `${st.x}px`;
        el.style.top = `${st.y}px`;
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        saveState();
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    el.addEventListener('dblclick', () => {
      noteState.stickers = noteState.stickers.filter(s => s.id !== st.id);
      saveState();
      renderStickers();
    });

    stickerLayerEl.appendChild(el);
  });
}

function bindEvents() {
  // Smooth Window Dragging
  const dragTargets = [document.getElementById('drag-grip'), document.getElementById('drag-bar')];
  dragTargets.forEach(target => {
    if (!target) return;
    target.addEventListener('mousedown', e => {
      if (e.target.tagName === 'BUTTON') return;
      let lastX = e.screenX;
      let lastY = e.screenY;

      const onMouseMove = moveEvt => {
        const deltaX = moveEvt.screenX - lastX;
        const deltaY = moveEvt.screenY - lastY;
        lastX = moveEvt.screenX;
        lastY = moveEvt.screenY;
        window.doodleAPI.moveWindow(noteId, deltaX, deltaY);
      };

      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });
  });

  // 3-Way Window Resizing: Bottom Edge, Right Edge, and Bottom-Right Corner
  function attachResizer(element, lockX, lockY) {
    if (!element) return;
    element.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.screenX;
      const startY = e.screenY;
      const startWidth = window.outerWidth;
      const startHeight = window.outerHeight;

      const onMouseMove = moveEvt => {
        const newWidth = lockX ? startWidth : startWidth + (moveEvt.screenX - startX);
        const newHeight = lockY ? startHeight : startHeight + (moveEvt.screenY - startY);
        window.doodleAPI.resizeWindow(noteId, newWidth, newHeight);
      };

      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    });
  }

  attachResizer(document.getElementById('resize-bottom'), true, false);
  attachResizer(document.getElementById('resize-right'), false, true);
  attachResizer(document.getElementById('resize-grip'), false, false);

  // Add Polaroid Photo buttons
  document.getElementById('btn-add-photo').addEventListener('click', addNewPolaroidPhotos);
  document.getElementById('btn-add-photo-top').addEventListener('click', addNewPolaroidPhotos);

  // Spawn templates
  document.getElementById('btn-new-journal').addEventListener('click', () => {
    window.doodleAPI.createNewNote('journal');
  });
  document.getElementById('btn-new-tabbed').addEventListener('click', () => {
    window.doodleAPI.createNewNote('tabbed');
  });
  document.getElementById('btn-new-kraft').addEventListener('click', () => {
    window.doodleAPI.createNewNote('kraft');
  });

  document.getElementById('btn-delete').addEventListener('click', () => {
    window.doodleAPI.deleteNote(noteId);
  });

  // Desktop-Only vs Float Over Apps
  document.getElementById('btn-pin').addEventListener('click', () => {
    noteState.alwaysOnTop = !noteState.alwaysOnTop;
    window.doodleAPI.togglePin(noteId, noteState.alwaysOnTop);
    saveState();
    renderAll();
  });

  document.getElementById('chk-float-all').addEventListener('change', e => {
    const floatAll = e.target.checked;
    noteState.alwaysOnTop = floatAll;
    window.doodleAPI.togglePinAll(floatAll);
    renderAll();
  });

  // Drawers
  document.getElementById('btn-ephemera').addEventListener('click', () => {
    document.getElementById('ephemera-tray').classList.toggle('hidden');
    document.getElementById('customizer').classList.add('hidden');
  });

  document.getElementById('btn-customize').addEventListener('click', () => {
    document.getElementById('customizer').classList.toggle('hidden');
    document.getElementById('ephemera-tray').classList.add('hidden');
  });

  // Stamp Stickers
  document.querySelectorAll('.stamp-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      noteState.stickers = noteState.stickers || [];
      noteState.stickers.push({
        id: Date.now(),
        emoji: btn.dataset.stamp,
        x: 60 + Math.floor(Math.random() * 140),
        y: 80 + Math.floor(Math.random() * 160),
        rotate: Math.floor(Math.random() * 24) - 12
      });
      saveState();
      renderStickers();
    });
  });

  document.getElementById('btn-clear-stamps').addEventListener('click', () => {
    noteState.stickers = [];
    saveState();
    renderStickers();
  });

  // Mood selector
  document.querySelectorAll('#mood-pills button').forEach(btn => {
    btn.addEventListener('click', () => {
      noteState.mood = btn.dataset.mood;
      saveState();
      renderAll();
    });
  });

  // Index Tabs
  document.querySelectorAll('#bottom-tabs button').forEach(btn => {
    btn.addEventListener('click', () => {
      noteState.activeTab = btn.dataset.tab;
      saveState();
      renderAll();
    });
  });

  // Customizer controls
  document.querySelectorAll('#color-swatches button').forEach(btn => {
    btn.addEventListener('click', () => {
      noteState.color = btn.dataset.color;
      saveState();
      renderAll();
    });
  });

  document.getElementById('select-texture').addEventListener('change', e => {
    noteState.texture = e.target.value;
    saveState();
    renderAll();
  });

  document.getElementById('select-tape').addEventListener('change', e => {
    noteState.tape = e.target.value;
    saveState();
    renderAll();
  });

  document.getElementById('select-font').addEventListener('change', e => {
    noteState.fontFamily = e.target.value;
    saveState();
    renderAll();
  });

  document.getElementById('input-font-color').addEventListener('input', e => {
    noteState.fontColor = e.target.value;
    saveState();
    renderAll();
  });

  document.getElementById('input-size').addEventListener('input', e => {
    noteState.fontSize = Number(e.target.value);
    saveState();
    renderAll();
  });

  document.getElementById('input-opacity').addEventListener('input', e => {
    noteState.opacity = Number(e.target.value);
    saveState();
    renderAll();
  });

  document.getElementById('btn-bold').addEventListener('click', () => {
    noteState.isBold = !noteState.isBold;
    saveState();
    renderAll();
  });

  document.getElementById('btn-italic').addEventListener('click', () => {
    noteState.isItalic = !noteState.isItalic;
    saveState();
    renderAll();
  });

  document.getElementById('btn-align').addEventListener('click', () => {
    const nextIdx = (ALIGN_CYCLE.indexOf(noteState.textAlign) + 1) % ALIGN_CYCLE.length;
    noteState.textAlign = ALIGN_CYCLE[nextIdx];
    saveState();
    renderAll();
  });

  document.getElementById('chk-startup').addEventListener('change', e => {
    window.doodleAPI.toggleStartup(e.target.checked);
  });

  // Text inputs
  titleInput.addEventListener('input', () => {
    noteState.title = titleInput.value;
    saveState();
  });

  gratitudeEl.addEventListener('input', () => {
    noteState.gratitude = gratitudeEl.value;
    saveState();
  });

  freeTextEl.addEventListener('input', () => {
    if (noteState.template === 'tabbed') {
      noteState.tabs[noteState.activeTab] = freeTextEl.value;
    } else {
      noteState.freeText = freeTextEl.value;
    }
    saveState();
  });

  // Tasks
  const priorityBtn = document.getElementById('btn-priority-toggle');
  priorityBtn.addEventListener('click', () => {
    nextTaskPriority = !nextTaskPriority;
    priorityBtn.classList.toggle('active', nextTaskPriority);
  });

  newTaskInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && newTaskInput.value.trim()) {
      const targetArray = getActiveTaskArray();
      targetArray.push({
        id: Date.now(),
        text: newTaskInput.value.trim(),
        completed: false,
        priority: nextTaskPriority
      });
      newTaskInput.value = '';
      nextTaskPriority = false;
      priorityBtn.classList.remove('active');
      saveState();
      renderTasks();
    }
  });
}

init();