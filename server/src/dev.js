import dns from 'node:dns';
import { execFile } from 'node:child_process';
import { isIP } from 'node:net';
import { promisify } from 'node:util';
import { loadEnv } from './config/env.js';

const env = loadEnv();
const currentServers = dns.getServers();
const loopbackOnly = currentServers.length > 0 && currentServers.every(server => server === '127.0.0.1' || server === '::1');

if (env.NODE_ENV === 'development' && process.platform === 'win32' && loopbackOnly) {
  const command = "@(Get-DnsClientServerAddress -AddressFamily IPv4 | ForEach-Object { $_.ServerAddresses } | Where-Object { $_ -and $_ -notlike '127.*' -and $_ -ne '0.0.0.0' } | Select-Object -Unique) | ConvertTo-Json -Compress";
  const { stdout } = await promisify(execFile)('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', command], { timeout: 20000 });
  let configuredServers;
  try {
    configuredServers = JSON.parse(stdout.trim());
  } catch (error) {
    throw new Error('Could not read the configured Windows DNS servers for development', { cause: error });
  }
  const servers = (Array.isArray(configuredServers) ? configuredServers : [configuredServers]).filter(value => typeof value === 'string' && isIP(value));
  if (!servers.length) throw new Error('No usable Windows DNS servers are configured for development');
  dns.setServers(servers);
}

await import('./index.js');
