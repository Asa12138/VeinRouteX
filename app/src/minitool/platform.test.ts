import { afterEach, expect, it, vi } from 'vitest';
import { sendPoster } from './platform';

const png = 'data:image/png;base64,iVBORw0KGgo=';
function mockHost(miniTool: object, buildVersion?: number) {
  vi.stubGlobal('window', { xhs: { miniTool, launchOptions: { miniToolEnv: { buildVersion } } } });
}
afterEach(() => vi.unstubAllGlobals());

it('checks individual results even after a successful album request', async () => {
  const saveMediaToPhotosAlbum = vi.fn().mockResolvedValue({ results: [{ errCode: 15101 }] });
  const writeTempFile = vi.fn().mockResolvedValue({ filePath: 'xhsfile://tmp/poster.png' });
  mockHost({ saveMediaToPhotosAlbum, writeTempFile }, 9560001);
  expect(await sendPoster(png, 'save')).toContain('保存失败');
  expect(saveMediaToPhotosAlbum).toHaveBeenCalledWith({
    items: [{ type: 'image', filePath: 'xhsfile://tmp/poster.png' }],
  });
});

it('reports denied permission without repeating the save', async () => {
  const saveImageToPhotosAlbum = vi.fn();
  mockHost({ saveMediaToPhotosAlbum: vi.fn().mockRejectedValue({ errCode: 20001 }), saveImageToPhotosAlbum }, 9560001);
  expect(await sendPoster(png, 'save')).toContain('未获得相册权限');
  expect(saveImageToPhotosAlbum).not.toHaveBeenCalled();
});

it('allows legacy image saving with a valid async version and no temporary file', async () => {
  const saveImageToPhotosAlbum = vi.fn().mockResolvedValue({});
  mockHost({ saveImageToPhotosAlbum, getLaunchOptions: async () => ({ miniToolEnv: { buildVersion: '9420000' } }) });
  expect(await sendPoster(png, 'save')).toContain('已保存');
  expect(saveImageToPhotosAlbum).toHaveBeenCalledWith({ filePath: png });
});

it('does not open the share panel on old clients', async () => {
  const share = vi.fn();
  mockHost({ share }, 9529999);
  expect(await sendPoster(png, 'share')).toContain('9.53');
  expect(share).not.toHaveBeenCalled();
});

it('does not claim delivery and gives actionable feedback outside fullscreen', async () => {
  const share = vi.fn().mockResolvedValueOnce({}).mockRejectedValueOnce({ errCode: 15502 });
  mockHost({ share }, 9530000);
  expect(await sendPoster(png, 'share')).toBe('');
  expect(share).toHaveBeenCalledWith({ type: 'image', image_resource: png });
  expect(await sendPoster(png, 'share')).toContain('全屏');
});
