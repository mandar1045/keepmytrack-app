const { app, BrowserWindow, shell, ipcMain, Tray, Menu, Notification } = require('electron');
const path = require('path');
const http = require('http');
const fs = require('fs');

const isDev = process.argv.includes('--dev') || Boolean(process.env.EXPO_DEV_URL);
let mainWindow = null;
let tray = null;
let server = null;
const PORT = 38472; // Internal port for serving static build on Linux

app.setName('keepmytrack');
if (process.platform === 'linux') {
  app.setDesktopName('keepmytrack.desktop');
}

// Request single instance lock
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  console.log('Another instance of KeepMyTrack is already running. Focus signaled.');
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      const appUrl = isDev
        ? (process.env.EXPO_DEV_URL || 'http://localhost:8081')
        : `http://127.0.0.1:${PORT}`;
      mainWindow.webContents.session.clearCache().then(() => {
        mainWindow.loadURL(appUrl);
      }).catch(() => {
        mainWindow.loadURL(appUrl);
      });
    }
  });

  app.whenReady().then(async () => {
    const { session } = require('electron');

    // Allow cross-origin API integration requests inside Electron Desktop app
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      if (
        details.url.includes('api.notion.com') ||
        details.url.includes('leetcode.com') ||
        details.url.includes('api.github.com')
      ) {
        const responseHeaders = { ...details.responseHeaders };
        responseHeaders['access-control-allow-origin'] = ['*'];
        responseHeaders['access-control-allow-headers'] = ['*'];
        responseHeaders['access-control-allow-methods'] = ['GET, POST, PATCH, PUT, DELETE, OPTIONS'];
        callback({ responseHeaders });
        return;
      }
      callback({ responseHeaders: details.responseHeaders });
    });

    if (!isDev) {
      await startStaticServer();
    }
    createMainWindow();
    createSystemTray();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });
}

function startStaticServer() {
  return new Promise((resolve) => {
    const distPath = path.join(__dirname, '../dist');
    const rootPath = path.join(__dirname, '..');

    server = http.createServer((req, res) => {
      const rawUrl = req.url.split('?')[0];
      let filePath = path.join(distPath, rawUrl === '/' ? 'index.html' : rawUrl);

      const ext = path.extname(filePath).toLowerCase();
      const isAsset = Boolean(ext && ext !== '.html');

      let fileExists = fs.existsSync(filePath) && !fs.statSync(filePath).isDirectory();

      // Resolve assets from node_modules or root assets if not found in distPath
      if (!fileExists && isAsset) {
        if (rawUrl.startsWith('/assets/node_modules/')) {
          const relPath = rawUrl.replace('/assets/', '');
          const nodeModulesPath = path.join(rootPath, relPath);
          if (fs.existsSync(nodeModulesPath) && !fs.statSync(nodeModulesPath).isDirectory()) {
            filePath = nodeModulesPath;
            fileExists = true;
          } else {
            const unhashedPath = nodeModulesPath.replace(/\.[a-f0-9]{32}\./i, '.');
            if (fs.existsSync(unhashedPath) && !fs.statSync(unhashedPath).isDirectory()) {
              filePath = unhashedPath;
              fileExists = true;
            }
          }
        } else if (rawUrl.startsWith('/assets/')) {
          const rootAssetPath = path.join(rootPath, rawUrl);
          if (fs.existsSync(rootAssetPath) && !fs.statSync(rootAssetPath).isDirectory()) {
            filePath = rootAssetPath;
            fileExists = true;
          }
        }
      }

      // Fallback to index.html ONLY for navigation routes (HTML requests)
      if (!fileExists) {
        if (isAsset) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('404 Not Found');
          return;
        }
        filePath = path.join(distPath, 'index.html');
      }

      const mimeTypes = {
        '.html': 'text/html',
        '.js': 'text/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon',
        '.woff': 'font/woff',
        '.woff2': 'font/woff2',
        '.ttf': 'font/ttf',
      };

      const contentType = mimeTypes[ext] || 'application/octet-stream';

      fs.readFile(filePath, (error, content) => {
        if (error) {
          if (error.code === 'ENOENT' && !isAsset) {
            fs.readFile(path.join(distPath, 'index.html'), (err, fallback) => {
              res.writeHead(200, { 'Content-Type': 'text/html' });
              res.end(fallback, 'utf-8');
            });
          } else {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('404 Not Found');
          }
        } else {
          res.writeHead(200, {
            'Content-Type': contentType,
            'Cache-Control': 'no-cache',
          });
          res.end(content, 'utf-8');
        }
      });
    });

    server.on('error', (err) => {
      console.warn(`Static server notice (${err.code}): Proceeding with window creation.`);
      resolve();
    });

    server.listen(PORT, '127.0.0.1', () => {
      resolve();
    });
  });
}

function createMainWindow() {
  const iconPath = path.join(__dirname, '../assets/icon.png');

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 830,
    minWidth: 960,
    minHeight: 640,
    title: 'KeepMyTrack',
    backgroundColor: '#0F172A',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      sandbox: false,
    },
    autoHideMenuBar: true,
    show: true,
  });

  mainWindow.show();
  mainWindow.focus();

  const appUrl = isDev
    ? (process.env.EXPO_DEV_URL || 'http://localhost:8081')
    : `http://127.0.0.1:${PORT}`;

  const loadApp = () => {
    mainWindow.loadURL(appUrl);
  };

  mainWindow.webContents.session.clearCache().then(() => {
    loadApp();
  }).catch(() => {
    loadApp();
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  // Log renderer errors directly to stdout/stderr
  mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
    console.log(`[RENDERER CONSOLE]: level=${level} | ${message} (${sourceId}:${line})`);
  });

  // Open external links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http:') || url.startsWith('https:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.on('close', () => {
    app.isQuitting = true;
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createSystemTray() {
  const iconPath = path.join(__dirname, '../assets/icon.png');
  if (!fs.existsSync(iconPath)) return;

  try {
    tray = new Tray(iconPath);
    tray.setToolTip('KeepMyTrack — Personal Work & Study Tracker');

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Open KeepMyTrack',
        click: () => {
          if (mainWindow) {
            mainWindow.show();
            mainWindow.focus();
          }
        },
      },
      { type: 'separator' },
      {
        label: 'Quit',
        click: () => {
          app.isQuitting = true;
          app.quit();
        },
      },
    ]);

    tray.setContextMenu(contextMenu);
    tray.on('double-click', () => {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
  } catch (e) {
    console.warn('System tray creation notice:', e.message);
  }
}

// IPC Handlers
ipcMain.handle('app:version', () => app.getVersion());

ipcMain.handle('notion:api', async (event, { url, method = 'GET', headers = {}, body }) => {
  try {
    const fullUrl = url.startsWith('http') ? url : `https://api.notion.com${url}`;
    const cleanHeaders = {};
    if (headers) {
      for (const [k, v] of Object.entries(headers)) {
        if (typeof v === 'string') cleanHeaders[k] = v;
      }
    }

    const fetchOptions = {
      method,
      headers: cleanHeaders,
    };
    if (body) {
      fetchOptions.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const response = await fetch(fullUrl, fetchOptions);
    const contentType = response.headers.get('content-type') || '';
    let data = {};
    if (contentType.includes('application/json')) {
      data = await response.json();
    } else {
      const text = await response.text();
      data = { message: text };
    }

    return { ok: response.ok, status: response.status, data };
  } catch (err) {
    console.error('[Electron Notion API Error]:', err);
    return { ok: false, status: 500, error: err.message || 'Network error in Electron main process' };
  }
});

ipcMain.on('app:notify', (event, { title, body }) => {
  if (Notification.isSupported()) {
    new Notification({
      title: title || 'KeepMyTrack',
      body: body || '',
      icon: path.join(__dirname, '../assets/icon.png'),
    }).show();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  app.isQuitting = true;
  if (server) {
    server.close();
  }
});
