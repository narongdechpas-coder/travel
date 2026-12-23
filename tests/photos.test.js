import { existsSync, readdirSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import DEST from '../src/data/destinations.json';
import PHOTOS from '../src/data/photos.json';

test('ทุกรูปตรงกับสถานที่ในแอป มีไฟล์ ชื่อผู้ถ่าย license และลิงก์ต้นทาง', () => {
  const names = DEST.flatMap(d => d.places.map(p => p.name));
  for (const [n, p] of Object.entries(PHOTOS)) {
    expect(names).toContain(n);
    expect(existsSync(`public/photos/${p.file}`), n).toBe(true);
    expect(statSync(`public/photos/${p.file}`).size).toBeLessThan(120000);
    expect(p.by).toBeTruthy();
    expect(p.license, n).toMatch(/^(CC BY(-SA)? [\d.]+( \w+)?|CC0|Public domain)$/);
    if (p.license.startsWith('CC')) expect(p.licenseUrl).toMatch(/^https:\/\/creativecommons\.org\//);
    expect(p.page).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  }
  if (existsSync('public/photos')) expect(readdirSync('public/photos').sort()).toEqual(Object.values(PHOTOS).map(p => p.file).sort());
});
