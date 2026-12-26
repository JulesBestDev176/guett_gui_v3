import { BlockList, isIP } from 'node:net';
import type { Request } from 'express';

const internal = new BlockList();
internal.addSubnet('10.0.0.0', 8);
internal.addSubnet('172.16.0.0', 12);
internal.addSubnet('192.168.0.0', 16);
internal.addSubnet('127.0.0.0', 8);
internal.addAddress('::1', 'ipv6');
internal.addSubnet('fc00::', 7, 'ipv6');

const isInternal = (ip: string) => {
  const plain = ip.replace(/^::ffff:(?=\d+\.)/i, '');
  const version = isIP(plain);
  return version !== 0 && internal.check(plain, version === 6 ? 'ipv6' : 'ipv4');
};

/**
 * Adresse du visiteur. Derrière le tunnel Cloudflare, l'API ne voit qu'une adresse du réseau interne, la même
 * pour tout le monde : la vraie est dans `cf-connecting-ip`. Cet en-tête n'est pas cru quand la demande vient
 * directement d'Internet, où chacun peut l'écrire.
 */
export function clientIp(req: Pick<Request, 'ip' | 'headers'>): string {
  const seen = req.ip ?? '';
  const announced = req.headers['cf-connecting-ip'];
  return isInternal(seen) && typeof announced === 'string' && isIP(announced) ? announced : seen;
}
