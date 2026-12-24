// duroma for Mac and Windows: the web app in a window, plus a browser of its own for the agent (a
// <webview> beside the chat, src/components/PhoneBrowser.tsx). The agent's pages run in a separate,
// sandboxed session that keeps their sign-ins on this computer.

import { app, BrowserWindow, ipcMain, Menu, session, shell, type MenuItemConstructorOptions } from 'electron';
import { join } from 'node:path';
import { checkUrl } from '../../worker/src/page';

// Another address only while developing.
const APP_URL = (!app.isPackaged && process.env.DUROMA_URL) || 'https://duroma.duroma.workers.dev';
const APP_ORIGIN = new URL(APP_URL).origin;
const AGENT = 'persist:agent';

const isWeb = (url: string) => /^https?:\/\//i.test(url);
const origin = (url: string) => {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
};

let win: BrowserWindow | null = null;

function setUpAgentSession() {
  const agent = session.fromPartition(AGENT);
  // Nothing the agent opens may reach this computer or the local network, not even from inside a page.
  agent.webRequest.onBeforeRequest((details, done) => {
    const url = details.url.replace(/^ws/i, 'http');
    done({ cancel: isWeb(url) ? typeof checkUrl(url) === 'string' : !/^(data|blob|about|devtools|chrome-error):/i.test(url) });
  });
  agent.setPermissionRequestHandler((_, __, done) => done(false));
  agent.setPermissionCheckHandler(() => false);
  agent.on('will-download', (e) => e.preventDefault());
  return agent;
}

function open() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 640,
    title: 'duroma',
    backgroundColor: '#FFFFFF',
    webPreferences: { preload: join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, webviewTag: true, backgroundThrottling: false },
  });
  const page = win.webContents;

  // The agent's browser gets no access to the app or to Node, whatever the page asks for.
  page.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload;
    prefs.nodeIntegration = false;
    prefs.nodeIntegrationInSubFrames = false;
    prefs.contextIsolation = true;
    prefs.sandbox = true;
    prefs.webSecurity = true;
    // The agent goes on at full speed behind other windows.
    prefs.backgroundThrottling = false;
    if (params.partition !== AGENT || !isWeb(params.src)) e.preventDefault();
  });
  // This window only ever shows duroma; links and connect pages open in the user's own browser.
  page.on('will-navigate', (e) => {
    if (origin(e.url) === APP_ORIGIN) return;
    e.preventDefault();
    if (isWeb(e.url)) void shell.openExternal(e.url);
  });
  page.setWindowOpenHandler(({ url }) => {
    if (isWeb(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  page.on('did-fail-load', (_, code, __, ___, isMainFrame) => {
    if (!isMainFrame || code === -3) return;
    const text = app.getLocale().startsWith('ko') ? ['인터넷에 연결되지 않았어요.', '다시 시도'] : ['You’re offline.', 'Try again'];
    const html = `<!doctype html><meta charset="utf-8"><body style="font:16px -apple-system,'Segoe UI',sans-serif;display:grid;place-content:center;height:90vh;text-align:center"><p>${text[0]}</p><a href="${APP_URL}/home" style="color:#fff;background:#000;padding:12px 24px;border-radius:24px;text-decoration:none">${text[1]}</a>`;
    void win?.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  });
  win.on('closed', () => (win = null));
  void win.loadURL(`${APP_URL}/home`).catch(() => {});
}

// Pages inside the agent's browser: pop-ups open in place, and only web pages open at all.
app.on('web-contents-created', (_, contents) => {
  if (contents.getType() !== 'webview') return;
  contents.setWindowOpenHandler(({ url }) => {
    if (isWeb(url)) void contents.loadURL(url).catch(() => {});
    return { action: 'deny' };
  });
  contents.on('will-navigate', (e) => {
    if (!isWeb(e.url)) e.preventDefault();
  });
});

const menu: MenuItemConstructorOptions[] = [
  ...(process.platform === 'darwin' ? [{ role: 'appMenu' } as const] : []),
  { role: 'editMenu' },
  { label: 'View', submenu: [{ role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
  { role: 'windowMenu' },
];

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  void app.whenReady().then(() => {
    const agent = setUpAgentSession();
    ipcMain.handle('clear-browser', async (e) => {
      if (e.sender === win?.webContents) await agent.clearStorageData();
    });
    Menu.setApplicationMenu(Menu.buildFromTemplate(menu));
    open();
    app.on('activate', () => {
      if (!win) open();
    });
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
