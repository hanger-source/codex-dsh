// Discovery only: authentication and API peer lifecycle remain with the Host.
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths';

export const name = 'codex-dsh-desktop';
export const inject = ['connection.authentication', 'webServer'];

export async function apply(ctx) {
  if (!['127.0.0.1', '::1'].includes(ctx.webServer.host)) throw new Error('Codex DSH discovery requires a loopback-only Host.');
  const settled = ctx.get('loader')?.await();
  await ctx.effect(async () => {
    let disposed = false;
    let publication;
    const publish = () => { if (!disposed) publication = publishAddress(ctx); return publication; };
    // In a profile the WebServer and the official entry contributor must have settled.
    // Do not await the loader from inside plugin activation: the loader awaits us.
    if (settled) {
      void settled.then(publish).catch(error => {
        if (!disposed) ctx.logger.error('Codex DSH discovery could not publish the local address: %s', error.message);
      });
    } else {
      await publish();
    }
    return async () => {
      disposed = true;
      const remove = await publication?.catch(() => undefined);
      await remove?.();
    };
  }, 'codex-dsh-desktop: local connection discovery');
}

async function publishAddress(ctx) {
  const origin = new URL(ctx.webServer.getOrigin()).origin;
  const entries = [];
  ctx.emit(ctx.webServer, 'webserver/entry-url', origin + '/', entries);
  const candidates = entries.filter(item => item.label === 'dsh web');
  if (candidates.length !== 1) throw new Error('Enable exactly one official DSH Token Provider in this Host profile.');
  let url;
  try { url = new URL(candidates[0].url); } catch { throw new Error('Official DSH entry returned an invalid URL.'); }
  if (url.origin !== origin || url.pathname !== '/' || url.username || url.password || url.hash || !url.searchParams.get('token')) {
    throw new Error('Official DSH entry did not return an authenticated URL for this loopback listener.');
  }
  const directory = path.join(resolveDshHome(), 'runtime', 'codex-dsh');
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const directoryInfo = await fs.lstat(directory);
  if (!directoryInfo.isDirectory() || (process.platform !== 'win32' && ((directoryInfo.mode & 0o077) || directoryInfo.uid !== process.getuid()))) {
    throw new Error('Codex DSH discovery directory must be owned by the current user and private (0700).');
  }
  const file = path.join(directory, 'desktop.url');
  const temporary = path.join(directory, `desktop.${randomUUID()}.tmp`);
  const handle = await fs.open(temporary, 'wx', 0o600);
  let identity;
  try {
    try {
      await handle.writeFile(url.href + '\n');
      identity = await handle.stat();
    } finally { await handle.close(); }
    await fs.rename(temporary, file);
  } catch (error) {
    await fs.unlink(temporary);
    throw error;
  }
  return async () => {
    try {
      const current = await fs.lstat(file);
      if (current.dev === identity.dev && current.ino === identity.ino) await fs.unlink(file);
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  };
}
