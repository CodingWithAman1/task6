import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = path.resolve(__dirname, '../data/locales');

let cache = null;

function loadAllLocales() {
  const files = fs.readdirSync(LOCALES_DIR).filter((f) => f.endsWith('.json')).sort();
  const map = new Map();
  for (const file of files) {
    const raw = fs.readFileSync(path.join(LOCALES_DIR, file), 'utf8');
    const data = JSON.parse(raw);
    if (data && data.code) {
      map.set(data.code, data);
    }
  }
  return map;
}

export function getLocalesMap() {
  if (!cache) {
    cache = loadAllLocales();
  }
  return cache;
}

export function getLocaleList() {
  const list = [];
  for (const data of getLocalesMap().values()) {
    list.push({
      code: data.code,
      isDefault: Boolean(data.default),
      label: data.label,
      shortLabel: data.shortLabel || data.code,
      ui: data.ui,
    });
  }
  list.sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  return list;
}

export function getLocaleConfig(code) {
  const map = getLocalesMap();
  if (map.has(code)) return map.get(code);
  const first = map.values().next().value;
  if (!first) {
    throw new Error('No locale configuration files found in data/locales/');
  }
  return first;
}
