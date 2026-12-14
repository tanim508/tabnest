'use strict';
// Windows only: reads and changes the MAC address of this PC's network adapters.
const { execFile } = require('child_process');
const { randomBytes } = require('crypto');

const GUID_RE = /^\{[0-9A-Fa-f-]{36}\}$/;
const MAC_RE = /^[0-9A-F]{12}$/;
const b64 = s => Buffer.from(s, 'utf16le').toString('base64');
const run = (script, timeout = 30000) => new Promise((resolve, reject) => {
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', b64(script)], { timeout, windowsHide: true },
    (err, out) => err ? reject(err) : resolve(String(out)));
});
const clean = m => String(m || '').replace(/[^0-9a-f]/gi, '').toUpperCase();

// First byte 02 = "locally administered", which Wi-Fi drivers require.
const randomMac = () => '02' + randomBytes(5).toString('hex').toUpperCase();

async function list() {
  if (process.platform !== 'win32') return [];
  const out = await run("$ProgressPreference='SilentlyContinue'; ConvertTo-Json -Compress @(Get-NetAdapter -Physical | Select-Object Name,InterfaceGuid,MacAddress,PermanentAddress,Status)");
  const data = JSON.parse(out.trim() || '[]');
  return (Array.isArray(data) ? data : [data]).map(a => ({
    guid: String(a.InterfaceGuid), name: String(a.Name), up: a.Status === 'Up', mac: clean(a.MacAddress), original: clean(a.PermanentAddress)
  })).filter(a => GUID_RE.test(a.guid)).sort((a, b) => b.up - a.up);
}

// mac = 12 hex digits to set, or '' to go back to the hardware address. Asks for administrator permission.
async function set(guid, mac) {
  if (process.platform !== 'win32') return 'unsupported';
  if (!GUID_RE.test(guid) || (mac && !MAC_RE.test(mac))) return 'invalid';
  const inner = `$ErrorActionPreference='Stop'
try {
  $a = Get-NetAdapter -Physical | Where-Object { $_.InterfaceGuid -eq '${guid}' }
  if (-not $a) { exit 2 }
  $key = Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e972-e325-11ce-bfc1-08002be10318}' -ErrorAction SilentlyContinue |
    Where-Object { (Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue).NetCfgInstanceId -eq '${guid}' } | Select-Object -First 1
  if (-not $key) { exit 3 }
  ${mac ? `Set-ItemProperty -Path $key.PSPath -Name NetworkAddress -Value '${mac}' -Type String`
    : `Remove-ItemProperty -Path $key.PSPath -Name NetworkAddress -ErrorAction SilentlyContinue`}
  Restart-NetAdapter -Name $a.Name -Confirm:$false
  exit 0
} catch { exit 1 }`;
  try {
    await run(`$p = Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList '-NoProfile','-EncodedCommand','${b64(inner)}'; exit $p.ExitCode`, 120000);
  } catch { return 'failed'; }
  // Some drivers silently ignore the new address, so read it back.
  await new Promise(r => setTimeout(r, 2000));
  const a = (await list().catch(() => [])).find(a => a.guid === guid);
  if (!a) return 'failed';
  return a.mac === (mac || a.original) ? 'ok' : 'ignored';
}
module.exports = { list, set, randomMac };
