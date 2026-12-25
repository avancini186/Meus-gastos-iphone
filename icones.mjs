import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
const tracos = [[35, 25, 35, 45], [25, 35, 45, 35], [55, 35, 75, 35], [25, 60, 75, 60], [42, 76, 75, 76]];
const fundo = [255, 200, 51], tinta = [29, 26, 18];
const bloco = (tipo, dados) => {
  const t = Buffer.concat([Buffer.from(tipo), dados]), n = Buffer.alloc(4), c = Buffer.alloc(4);
  n.writeUInt32BE(dados.length); c.writeUInt32BE(crc32(t));
  return Buffer.concat([n, t, c]);
};
mkdirSync('site/icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const px = Buffer.alloc(n * (n * 3 + 1)), e = 100 / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const X = (x + 0.5) * e, Y = (y + 0.5) * e;
    const d = Math.min(...tracos.map(([a, b, c, f]) => Math.hypot(X - Math.min(Math.max(X, a), c), Y - Math.min(Math.max(Y, b), f))));
    const k = Math.min(1, Math.max(0, (3.5 - d) / e + 0.5));
    for (let i = 0; i < 3; i++) px[y * (n * 3 + 1) + 1 + x * 3 + i] = Math.round(fundo[i] + (tinta[i] - fundo[i]) * k);
  }
  const cab = Buffer.alloc(13); cab.writeUInt32BE(n, 0); cab.writeUInt32BE(n, 4); cab[8] = 8; cab[9] = 2;
  writeFileSync(`site/icons/icon-${n}.png`, Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), bloco('IHDR', cab), bloco('IDAT', deflateSync(px)), bloco('IEND', Buffer.alloc(0))]));
}
