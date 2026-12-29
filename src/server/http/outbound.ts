import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { getConfig } from '../config';

/**
 * The only way the server calls an address an admin typed in (a locker gateway, a courier company's
 * shipment service or sign-in). Without this, such a setting could point the server at itself, the
 * hosting provider's metadata service or a private machine. On a hosted deployment the address must be
 * https and every IP it resolves to must be public, unless the operator lists the host in
 * OUTBOUND_PRIVATE_HOSTS (a gateway reached over a VPN, for example). Redirects are never followed,
 * because they could lead somewhere that was not checked.
 *
 * The name is resolved once here and again by fetch, so a DNS server that changes its answer in between
 * is not covered; block private ranges at the network edge as well where the host allows it.
 */
const privateRanges = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) privateRanges.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) privateRanges.addSubnet(net, bits, 'ipv6');

/** True for loopback, private, link-local, multicast and reserved addresses, including IPv4 written as IPv6. */
export function isPrivateAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 0) return true; // not an address at all: never trust it
  return privateRanges.check(ip, family === 4 ? 'ipv4' : 'ipv6');
}

export async function assertPublicUrl(raw: string, resolve: (host: string) => Promise<string[]> = resolveAll): Promise<void> {
  const url = new URL(raw);
  const { APP_ENV, OUTBOUND_PRIVATE_HOSTS } = getConfig();
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('The address must start with https://.');
  if (APP_ENV === 'development') return; // local gateways and simulators
  if (OUTBOUND_PRIVATE_HOSTS.includes(url.hostname.toLowerCase())) return;
  if (url.protocol !== 'https:') throw new Error('The address must start with https://.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [host] : await resolve(host);
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) throw new Error('The address is not a public internet address.');
}

const resolveAll = async (host: string) => (await lookup(host, { all: true })).map((a) => a.address);

/** `fetch` for admin-configured addresses: checked first, and redirects are refused. */
export async function safeFetch(url: string, init?: RequestInit): Promise<Response> {
  await assertPublicUrl(url);
  return fetch(url, { ...init, redirect: 'error' });
}
