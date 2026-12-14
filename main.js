const { app, BrowserWindow, ipcMain, dialog, screen, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');

const DATA_FILE = path.join(app.getPath('userData'), 'journal-notes.json');
const windows = new Map();
let tray = null;

function loadNotes() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    }
  } catch (err) {
    console.error('Failed to load journal notes:', err);
  }
  return [];
}

function saveNotes(notes) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(notes, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to save journal notes:', err);
  }
}

function createTemplateNote(template = 'journal', index = 0) {
  const display = screen.getPrimaryDisplay().workAreaSize;
  const cascade = (index % 5) * 32;

  const base = {
    id: `sheet-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    template,
    alwaysOnTop: false,
    opacity: 0.99,
    fontFamily: "'Caveat', cursive",
    fontSize: 21,
    fontColor: '#3a3028',
    textAlign: 'left',
    isBold: false,
    isItalic: false,
    stickers: []
  };

  if (template === 'tabbed') {
    return {
      ...base,
      x: Math.max(40, Math.min(display.width - 340, 560 + cascade)),
      y: 60 + cascade,
      width: 320,
      height: 390,
      color: '#e3ece4',
      texture: 'grid',
      tape: 'plaid',
      title: '',
      activeTab: 'tasks',
      tabs: {
        tasks: [],
        ideas: '',
        doodles: ''
      }
    };
  }

  if (template === 'kraft') {
    return {
      ...base,
      x: Math.max(40, Math.min(display.width - 290, 580 + cascade)),
      y: Math.min(display.height - 220, 470 + cascade),
      width: 265,
      height: 195,
      color: '#d8be9e',
      texture: 'kraft',
      tape: 'pin',
      title: '',
      freeText: ''
    };
  }

  return {
    ...base,
    x: 80 + cascade,
    y: 60 + cascade,
    width: 440,
    height: 540,
    color: '#f9ece4',
    texture: 'lined',
    tape: 'holo',
    title: '',
    mood: 'sparkle',
    gratitude: '',
    polaroids: [],
    freeText: '',
    tasks: []
  };
}

function createNoteWindow(noteData) {
  const win = new BrowserWindow({
    width: noteData.width || 440,
    height: noteData.height || 540,
    x: noteData.x,
    y: noteData.y,
    minWidth: 220,
    minHeight: 170,
    frame: false,
    transparent: true,
    alwaysOnTop: Boolean(noteData.alwaysOnTop),
    resizable: true,
    hasShadow: false,
    skipTaskbar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile(path.join(__dirname, 'renderer', 'index.html'), {
    query: { id: noteData.id }
  });

  windows.set(noteData.id, win);

  const syncBounds = () => {
    if (win.isDestroyed()) return;
    const bounds = win.getBounds();
    const notes = loadNotes();
    const idx = notes.findIndex(n => n.id === noteData.id);
    if (idx !== -1) {
      notes[idx] = { ...notes[idx], ...bounds };
      saveNotes(notes);
    }
  };

  win.on('moved', syncBounds);
  win.on('resized', syncBounds);
  win.on('closed', () => windows.delete(noteData.id));
}

function spawnNewNote(template = 'journal') {
  const notes = loadNotes();
  const sameTypeCount = notes.filter(n => n.template === template).length;
  const newNote = createTemplateNote(template, sameTypeCount);
  notes.push(newNote);
  saveNotes(notes);
  createNoteWindow(newNote);
}

function showAllNotes() {
  if (windows.size === 0) {
    let notes = loadNotes();
    if (notes.length === 0) {
      notes = [createTemplateNote('journal', 0)];
      saveNotes(notes);
    }
    notes.forEach(note => createNoteWindow(note));
    return;
  }
  windows.forEach(win => {
    if (!win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
    }
  });
}

function createSystemTray() {
  // Built-in 16x16 pastel stationery icon so no external .ico file is needed
  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    <rect x="4" y="5" width="24" height="24" rx="5" fill="#f9ece4" stroke="#8c6d58" stroke-width="2.5"/>
    <rect x="11" y="2" width="10" height="5" rx="1.5" fill="#d98a9c"/>
    <line x1="9" y1="14" x2="23" y2="14" stroke="#8c6d58" stroke-width="2" stroke-linecap="round"/>
    <line x1="9" y1="20" x2="19" y2="20" stroke="#8c6d58" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
  const trayIcon = nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString('base64')}`
  );

  tray = new Tray(trayIcon);
  tray.setToolTip('DoodleNotes — Desktop Stationery');

  const rebuildMenu = () => {
    const startupEnabled = app.getLoginItemSettings().openAtLogin;
    const contextMenu = Menu.buildFromTemplate([
      { label: 'Show All Notes', click: () => showAllNotes() },
      { type: 'separator' },
      { label: 'New Journal Sheet 📄', click: () => spawnNewNote('journal') },
      { label: 'New Tabbed Pad 🗂️', click: () => spawnNewNote('tabbed') },
      { label: 'New Kraft Scrap 📌', click: () => spawnNewNote('kraft') },
      { type: 'separator' },
      {
        label: 'Launch on Windows Startup',
        type: 'checkbox',
        checked: startupEnabled,
        click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked })
      },
      { type: 'separator' },
      { label: 'Quit DoodleNotes', click: () => app.quit() }
    ]);
    tray.setContextMenu(contextMenu);
  };

  rebuildMenu();
  tray.on('click', () => showAllNotes());
  tray.on('right-click', () => rebuildMenu());
}

// Prevent duplicate app instances
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => showAllNotes());

  app.whenReady().then(() => {
    createSystemTray();

    let notes = loadNotes();
    if (notes.length === 0) {
      notes = [
        createTemplateNote('journal', 0),
        createTemplateNote('tabbed', 0),
        createTemplateNote('kraft', 0)
      ];
      saveNotes(notes);
    }
    notes.forEach(note => createNoteWindow(note));
  });
}

// Keep app alive in the System Tray even if all sheets are torn off
app.on('window-all-closed', () => {
  // Tray stays active so you can spawn a fresh sheet anytime
});

// IPC Endpoints
ipcMain.handle('get-note', (_, id) => {
  const notes = loadNotes();
  return notes.find(n => n.id === id) || createTemplateNote('journal');
});

ipcMain.on('update-note', (_, updatedNote) => {
  const notes = loadNotes();
  const idx = notes.findIndex(n => n.id === updatedNote.id);
  if (idx !== -1) {
    notes[idx] = { ...notes[idx], ...updatedNote };
  } else {
    notes.push(updatedNote);
  }
  saveNotes(notes);
});

ipcMain.on('create-new-note', (_, template) => {
  spawnNewNote(template || 'journal');
});

ipcMain.on('delete-note', (_, id) => {
  let notes = loadNotes();
  notes = notes.filter(n => n.id !== id);
  saveNotes(notes);
  const win = windows.get(id);
  if (win && !win.isDestroyed()) win.close();
});

ipcMain.on('toggle-pin', (_, { id, alwaysOnTop }) => {
  const win = windows.get(id);
  if (win && !win.isDestroyed()) {
    win.setAlwaysOnTop(alwaysOnTop, alwaysOnTop ? 'floating' : 'normal');
    if (!alwaysOnTop) {
      win.blur();
    }
  }
});

ipcMain.on('toggle-pin-all', (_, alwaysOnTop) => {
  const notes = loadNotes();
  notes.forEach(n => {
    n.alwaysOnTop = alwaysOnTop;
    const win = windows.get(n.id);
    if (win && !win.isDestroyed()) {
      win.setAlwaysOnTop(alwaysOnTop, alwaysOnTop ? 'floating' : 'normal');
    }
  });
  saveNotes(notes);
});

ipcMain.on('move-window', (_, { id, deltaX, deltaY }) => {
  const win = windows.get(id);
  if (win && !win.isDestroyed()) {
    const bounds = win.getBounds();
    win.setBounds({
      x: bounds.x + deltaX,
      y: bounds.y + deltaY,
      width: bounds.width,
      height: bounds.height
    });
  }
});

ipcMain.on('resize-window', (_, { id, width, height }) => {
  const win = windows.get(id);
  if (win && !win.isDestroyed()) {
    const bounds = win.getBounds();
    win.setBounds({
      x: bounds.x,
      y: bounds.y,
      width: Math.max(220, Math.round(width)),
      height: Math.max(170, Math.round(height))
    });
  }
});

ipcMain.handle('pick-polaroid-images', async (_, allowMultiple = true) => {
  const properties = allowMultiple ? ['openFile', 'multiSelections'] : ['openFile'];
  const result = await dialog.showOpenDialog({
    title: 'Choose Polaroid Memory Photos',
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    properties
  });
  if (result.canceled || result.filePaths.length === 0) return [];
  return result.filePaths.map(filePath => {
    const ext = path.extname(filePath).slice(1) || 'png';
    const base64 = fs.readFileSync(filePath).toString('base64');
    return `data:image/${ext};base64,${base64}`;
  });
});

ipcMain.handle('get-startup-status', () => app.getLoginItemSettings().openAtLogin);

ipcMain.on('toggle-startup', (_, openAtLogin) => {
  app.setLoginItemSettings({ openAtLogin });
});