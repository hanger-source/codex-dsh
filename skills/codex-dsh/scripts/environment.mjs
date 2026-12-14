// Installation discovery only: no process launch, profile changes or credential output.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

export function dshHome(env = process.env, home = os.homedir()) {
  const configured = env.DSH_HOME?.trim();
  if (!configured) return path.join(home, '.dsh');
  const expanded = configured.replace(/^~(?=[/\\]|$)/, () => home);
  if (!path.isAbsolute(expanded)) throw new Error('DSH_HOME 必须是绝对路径。');
  return path.normalize(expanded);
}

// Windows PowerShell 5 writes redirected text as UTF-16LE; PowerShell 7 uses UTF-8.
export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.subarray(2).toString('utf16le');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return Buffer.from(bytes.subarray(2)).swap16().toString('utf16le');
  return bytes.toString('utf8').replace(/^\uFEFF/, '');
}

export function localLaunchUrl(text) {
  let url;
  try { url = new URL(text); } catch { throw new Error('DSH 启动地址格式无效；请核对本机地址文件，不要将含 token 的内容贴到消息里。'); }
  if (!['http:', 'https:'].includes(url.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('DSH 连接只接受无用户名密码的本机回环 HTTP(S) 地址。');
  }
  if (!url.searchParams.get('token')) throw new Error('DSH 启动地址缺少 token；官方 Desktop 的私有 IPC 凭据不是 Web 启动地址，请按 native-link.md 启用接入插件。');
  return url;
}

export async function readDshLaunch(options = {}) {
  const urlFile = options.urlFile || process.env.CODEX_DSH_URL_FILE;
  const logPath = options.logPath || process.env.CODEX_DSH_LOG;
  if (urlFile && logPath) throw new Error('只指定 urlFile/--url-file 或 logPath/--log 之一。');
  const source = urlFile || logPath || path.join(dshHome(), 'runtime/codex-dsh/desktop.url');
  let handle;
  try { handle = await fs.open(source, 'r'); }
  catch (error) {
    const hint = !urlFile && !logPath && error.code === 'ENOENT'
      ? '；在原 DSH Web profile 启用 Codex DSH 连接插件，不要用脱敏日志或另起服务。' : '';
    throw new Error(`无法读取 DSH 连接文件（${error.code}）：${source}${hint}`);
  }
  let text;
  try {
    const info = await handle.stat();
    if (!info.isFile()) throw new Error('DSH 连接来源必须是普通文件。');
    if (!logPath && process.platform !== 'win32' && ((info.mode & 0o077) || info.uid !== process.getuid())) {
      throw new Error('DSH URL 文件必须归当前用户所有且仅该用户可访问（0600）。');
    }
    text = decodeText(await handle.readFile());
  } finally { await handle.close(); }
  const value = logPath ? [...text.matchAll(/dsh web:\s+(https?:\/\/[^\s]+)/g)].at(-1)?.[1] : text.trim();
  if (!value) throw new Error('没有 DSH 连接地址；请使用原 Host 发布的私有 URL 文件。');
  const launch = localLaunchUrl(value);
  if (options.expectedEndpoint && new URL('./', launch).href !== options.expectedEndpoint) {
    throw new Error('当前 DSH 连接入口与绑定 endpoint 不符；核对原服务，不自动改绑。');
  }
  return { launch, source };
}

export async function codexCandidates(explicit) {
  const selected = explicit || process.env.CODEX_DSH_CODEX;
  if (selected) return [selected];
  const files = process.platform === 'darwin'
    ? ['/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex'] : [];
  for (const entry of (process.env.PATH || '').split(path.delimiter)) {
    const directory = entry.replace(/^"|"$/g, '');
    if (path.isAbsolute(directory)) files.push(path.join(directory, process.platform === 'win32' ? 'codex.exe' : 'codex'));
  }
  const found = [];
  for (const file of files) {
    try { if ((await fs.stat(file)).isFile()) found.push(await fs.realpath(file)); }
    catch (error) { if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error; }
  }
  return [...new Set(found)];
}
