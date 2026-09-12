import { promises as dns } from 'dns';
import { isIP } from 'net';

// A hostname the DNS check below would never catch, since these only
// resolve inside this app's own Docker network — an extra, cheap layer on
// top of the IP-range check for this specific deployment shape.
const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'backend',
  'postgres',
  'redis',
  'rabbitmq',
  'mobile-bff',
  'frontend',
]);

/**
 * True if `ip` (IPv4 or IPv6, dotted/colon notation) is loopback,
 * link-local (includes the 169.254.169.254 cloud-metadata address every
 * major cloud provider uses), private (RFC 1918), carrier-grade NAT, or
 * unspecified — the ranges a webhook URL should never be allowed to reach,
 * since this server would be making the request on the attacker's behalf
 * from inside the private network.
 */
function isPrivateOrReservedIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 127 || // loopback
      a === 10 || // RFC 1918
      (a === 172 && b >= 16 && b <= 31) || // RFC 1918
      (a === 192 && b === 168) || // RFC 1918
      (a === 169 && b === 254) || // link-local, incl. cloud metadata
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      a === 0 // unspecified/"this network"
    );
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fe80:') || lower.startsWith('fe80::')) return true; // link-local
    if (/^f[cd][0-9a-f]{2}:/.test(lower)) return true; // unique local (fc00::/7)
    // IPv4-mapped IPv6 (::ffff:a.b.c.d) — re-check the embedded IPv4.
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateOrReservedIp(mapped[1]);
    return false;
  }
  return false; // not a recognizable IP at all — let URL parsing have already rejected this
}

/**
 * Resolves `url`'s hostname and rejects if it (or the hostname itself,
 * for this app's own internal Docker service names) points at a private
 * or reserved address. Called both when a webhook URL is saved (fail-fast
 * UX) and immediately before every delivery (the check that actually
 * matters — DNS can answer differently between save-time and send-time,
 * so trusting only the save-time check would leave a DNS-rebinding gap).
 */
export async function assertPublicWebhookUrl(url: string): Promise<void> {
  let hostname: string;
  try {
    hostname = new URL(url).hostname;
  } catch {
    throw new Error('Invalid URL');
  }

  if (BLOCKED_HOSTNAMES.has(hostname.toLowerCase())) {
    throw new Error(
      'This URL points at an internal address and cannot be used as a webhook.',
    );
  }

  // A literal IP in the URL (no DNS involved) — check it directly.
  if (isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error(
        'This URL points at an internal address and cannot be used as a webhook.',
      );
    }
    return;
  }

  let addresses: { address: string }[];
  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error("Could not resolve this URL's host.");
  }

  if (addresses.some((a) => isPrivateOrReservedIp(a.address))) {
    throw new Error(
      'This URL points at an internal address and cannot be used as a webhook.',
    );
  }
}
