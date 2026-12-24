// Tells the web app it runs in the desktop app (src/lib/ownBrowser.ts there). Only duroma's own
// window gets this; the pages the agent opens get nothing.
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('duromaDesktop', {
  clearBrowser: () => ipcRenderer.invoke('clear-browser'),
});
