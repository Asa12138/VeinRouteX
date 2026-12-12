// The frozen workspace lock lacks @types/node. Declare only the built-ins used by this adapter.
// Remove this file when the workspace adds @types/node.
declare module 'node:crypto' {
  export function randomInt(max: number): number;
  export function randomUUID(): string;
}
declare module 'node:fs/promises' {
  export function mkdir(path: string, options: { recursive: true }): Promise<string | undefined>;
  export function readFile(path: string, encoding: 'utf8'): Promise<string>;
  export function writeFile(path: string, data: string, options: { mode: number; flag: 'wx' }): Promise<void>;
  export function rename(oldPath: string, newPath: string): Promise<void>;
  export function unlink(path: string): Promise<void>;
  export function mkdtemp(prefix: string): Promise<string>;
  export function rm(path: string, options: { recursive: true; force: true }): Promise<void>;
}
declare module 'node:path' {
  export function resolve(...paths: string[]): string;
  export function dirname(path: string): string;
}
declare module 'node:url' {
  export function fileURLToPath(url: URL): string;
}
declare module 'node:process' {
  const process: { env: Record<string, string | undefined>; exitCode: number | undefined };
  export default process;
}
