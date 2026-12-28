import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import archiver from 'archiver';
import { getLocaleList, getLocaleConfig } from './locales.js';
import { generateMovie, generateMoviePage } from './generator.js';
import { renderTrailerMp4, sanitizeFileName } from './videoExport.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use('/scenes', express.static(path.resolve(__dirname, '../public/scenes'), { maxAge: '7d' }));

function parseQueryParams(query) {
  const locale = String(query.locale || 'en_US');
  const seed = String(query.seed ?? '123456789012');
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSize = Math.max(1, Math.min(40, Number.parseInt(query.size, 10) || 20));
  const likes = Math.max(0, Math.min(10, Number.parseFloat(query.likes) || 0));
  const reviews = Math.max(0, Math.min(10, Number.parseFloat(query.reviews) || 0));
  return { locale, seed, page, pageSize, likes, reviews };
}

app.get('/api/locales', (_req, res) => {
  res.json({ locales: getLocaleList() });
});

app.get('/api/movies', (req, res) => {
  const { locale, seed, page, pageSize, likes, reviews } = parseQueryParams(req.query);
  const data = generateMoviePage({
    userSeed: seed,
    localeCode: locale,
    page,
    pageSize,
    likesAvg: likes,
    reviewsAvg: reviews,
  });
  res.json(data);
});

app.get('/api/movies/:index/trailer.mp4', async (req, res) => {
  const index = Math.max(1, Number.parseInt(req.params.index, 10) || 1);
  const { locale, seed, likes, reviews } = parseQueryParams(req.query);
  const movie = generateMovie({
    userSeed: seed,
    localeCode: locale,
    index,
    likesAvg: likes,
    reviewsAvg: reviews,
  });

  try {
    const mp4 = await renderTrailerMp4(movie, { width: 854, height: 480, fps: 24 });
    const filename = `${sanitizeFileName(movie.title, movie.index)}.mp4`;
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.send(mp4);
  } catch (err) {
    console.error('Failed to render trailer MP4:', err);
    res.status(500).json({ error: 'Video rendering failed.' });
  }
});

// Streams a ZIP archive containing one MP4 trailer per movie on the requested Table page.
app.get('/api/export', async (req, res) => {
  const { locale, seed, page, pageSize, likes, reviews } = parseQueryParams(req.query);
  const localeConfig = getLocaleConfig(locale);
  const pageData = generateMoviePage({
    userSeed: seed,
    localeCode: localeConfig.code,
    page,
    pageSize: Math.min(pageSize, 20),
    likesAvg: likes,
    reviewsAvg: reviews,
  });

  const zipName = `reel-archive-${localeConfig.code}-page-${page}.zip`;
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);

  const archive = archiver('zip', { zlib: { level: 3 } });
  archive.on('error', (err) => {
    console.error('Archive error:', err);
    if (!res.headersSent) res.status(500).end();
  });
  archive.pipe(res);

  const usedNames = new Set();
  let aborted = false;
  req.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
      archive.abort();
    }
  });

  try {
    const items = pageData.items;
    const concurrency = 3;
    for (let i = 0; i < items.length && !aborted; i += concurrency) {
      const batch = items.slice(i, i + concurrency);
      const rendered = await Promise.all(
        batch.map(async (movie) => ({
          movie,
          mp4: await renderTrailerMp4(movie, { width: 640, height: 360, fps: 20 }),
        })),
      );
      for (const { movie, mp4 } of rendered) {
        if (aborted) break;
        let baseName = sanitizeFileName(movie.title, movie.index);
        if (usedNames.has(baseName.toLowerCase())) {
          baseName = `${baseName} (${movie.index})`;
        }
        usedNames.add(baseName.toLowerCase());
        archive.append(mp4, { name: `${baseName}.mp4` });
      }
    }
    if (!aborted) {
      await archive.finalize();
    }
  } catch (err) {
    console.error('ZIP export failed:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'ZIP export failed.' });
    } else {
      res.end();
    }
  }
});

const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Not found' });
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Reel Archive server running at http://localhost:${PORT}`);
});
