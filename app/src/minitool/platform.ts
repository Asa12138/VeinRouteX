/// <reference types="vite/client" />
export const isMini = import.meta.env.MODE === 'minitool';

type Options = { miniToolEnv?: { buildVersion?: number | string } };
type Rect = { width: number; height: number; bottom: number; top: number; right: number };
type WindowInfo = {
  windowHeight: number;
  safeArea?: Rect;
  gestureArea?: Rect;
  menuButtons?: Partial<Record<'capsule' | 'me' | 'back' | 'share', Rect | null>>;
};
type Host = {
  launchOptions?: Options;
  miniTool?: {
    getLaunchOptions?: () => Promise<Options>;
    getStorage?: (options: { key: string }) => Promise<{ data: string }>;
    setStorage?: (options: { key: string; data: string }) => Promise<unknown>;
    getWindowInfo?: () => Promise<WindowInfo>;
    writeTempFile?: (options: { data: string }) => Promise<{ filePath: string }>;
    saveMediaToPhotosAlbum?: (options: { items: { type: 'image'; filePath: string }[] }) =>
      Promise<{ results: { errCode: number }[] }>;
    saveImageToPhotosAlbum?: (options: { filePath: string }) => Promise<unknown>;
    share?: (options: { type: 'image'; image_resource: string }) => Promise<unknown>;
  };
};
const host = () => (window as Window & { xhs?: Host }).xhs;
function version(options?: Options) {
  const raw = options?.miniToolEnv?.buildVersion;
  if ((typeof raw !== 'number' && typeof raw !== 'string') ||
      !/^[1-9]\d{6,}$/.test(String(raw)) || !Number.isSafeInteger(Number(raw))) return 0;
  return Math.floor(Number(raw) / 1000);
}
export async function clientVersion() {
  const xhs = host();
  const sync = version(xhs?.launchOptions);
  if (sync || typeof xhs?.miniTool?.getLaunchOptions !== 'function') return sync;
  try { return version(await xhs.miniTool.getLaunchOptions()); } catch { return 0; }
}

let measurement = 0;
export async function fitWindow() {
  const id = ++measurement;
  const tool = host()?.miniTool;
  const root = document.documentElement;
  root.style.setProperty('--app-height', (window.visualViewport?.height || window.innerHeight) + 'px');
  window.dispatchEvent(new Event('minitoolresize'));
  if (typeof tool?.getWindowInfo !== 'function') return;
  const client = await clientVersion();
  if (client < 9490 || id !== measurement) return;
  try {
    const info = await tool.getWindowInfo();
    if (id !== measurement) return;
    const menu = info.menuButtons;
    const buttons = client >= 9550 && menu?.capsule?.height ? [menu.capsule] : [menu?.back, menu?.me, menu?.share];
    const top = Math.max(info.safeArea?.top || 0, ...buttons.map(b => b?.height && b.width ? b.bottom : 0));
    const bottom = info.safeArea?.bottom ? Math.max(0, info.windowHeight - info.safeArea.bottom) : 0;
    root.style.setProperty('--host-top', top + 'px');
    root.style.setProperty('--host-bottom', bottom + 'px');
    root.style.setProperty('--gesture', (info.gestureArea?.right || 0) + 'px');
    window.dispatchEvent(new Event('minitoolresize'));
  } catch { /* Keep the CSS safe area when the bridge is unavailable. */ }
}

export async function sendPoster(data: string, action: 'save' | 'share'): Promise<string> {
  const tool = host()?.miniTool;
  const client = await clientVersion();
  const unsupported = '当前环境不支持此操作，可截屏保留海报。';
  if (!tool) return unsupported;
  if (action === 'share' && (client < 9530 || typeof tool.share !== 'function')) {
    return '请在小红书 9.53 或更高版本中全屏打开后分享。';
  }
  const unified = typeof tool.saveMediaToPhotosAlbum === 'function';
  if (action === 'save' && !unified && (client < 9420 || typeof tool.saveImageToPhotosAlbum !== 'function')) return unsupported;
  try {
    let filePath = data;
    if (typeof tool.writeTempFile === 'function') {
      try {
        const tmp = await tool.writeTempFile({ data });
        if (tmp.filePath?.startsWith('xhsfile://')) filePath = tmp.filePath;
      } catch { /* Both image APIs also accept a data URI. */ }
    }
    if (action === 'share') {
      await tool.share!({ type: 'image', image_resource: filePath });
      return '';
    }
    if (unified) {
      const response = await tool.saveMediaToPhotosAlbum!({ items: [{ type: 'image', filePath }] });
      const item = response.results?.[0];
      if (item?.errCode !== 0) throw item;
    } else {
      await tool.saveImageToPhotosAlbum!({ filePath });
    }
    return '海报已保存到相册。';
  } catch (e) {
    const code = (e as { errCode?: number } | undefined)?.errCode;
    if (code === 20001) return '未获得相册权限，海报仍可预览。';
    if (code === 15502) return '请在小红书中全屏打开，关闭其他分享面板后再试。';
    if (code === 15503) return '今天的分享次数已用完，可保存海报。';
    return action === 'save' ? '保存失败，可重试或截屏保留。' : '暂时无法分享，可先保存海报。';
  }
}

export async function readMiniSound(key: string): Promise<unknown> {
  const tool = host()?.miniTool;
  if (!tool?.getStorage || await clientVersion() < 9460) return;
  const { data } = await tool.getStorage({ key });
  return JSON.parse(data);
}

export async function saveMiniSound(key: string, value: string) {
  const tool = host()?.miniTool;
  if (tool?.setStorage && await clientVersion() >= 9460) {
    await tool.setStorage({ key, data: JSON.stringify(value) });
  }
}
