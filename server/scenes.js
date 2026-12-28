import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCENES_FILE = path.resolve(__dirname, '../data/scenes.json');

let cachedScenes = null;

export function getScenes() {
  if (!cachedScenes) {
    const raw = fs.readFileSync(SCENES_FILE, 'utf8');
    cachedScenes = JSON.parse(raw);
  }
  return cachedScenes;
}

export function getSceneFilePath(scene) {
  return path.resolve(__dirname, '../public', scene.src.replace(/^\/+/, ''));
}
