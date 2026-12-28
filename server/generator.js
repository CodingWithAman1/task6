import { Faker, en_US, en_IN, en, de, uk, base } from '@faker-js/faker';
import { deriveSeed, createRng, sampleFractionalCount } from './rng.js';
import { getLocaleConfig } from './locales.js';
import { getScenes } from './scenes.js';
import { buildTrailerBlueprint } from './trailerBlueprint.js';

const FAKER_LOCALE_PACKS = {
  en_US: [en_US, en, base],
  en_IN: [en_IN, en, base],
  de: [de, en, base],
  uk: [uk, en, base],
};

function createLocalizedFaker(localeConfig, seedInt) {
  const basePack = FAKER_LOCALE_PACKS[localeConfig.fakerLocale] || [en_US, en, base];
  // When a locale JSON supplies its own personNames, extend Faker directly
  // so generated actor, director, and reviewer names stay in the target script.
  const pack = localeConfig.personNames
    ? [
        {
          title: localeConfig.label,
          person: {
            first_name: localeConfig.personNames.firstName,
            last_name: localeConfig.personNames.lastName,
            name: [{ value: '{{person.firstName}} {{person.lastName}}', weight: 1 }],
          },
        },
        ...basePack,
      ]
    : basePack;
  const faker = new Faker({ locale: pack });
  faker.seed(seedInt);
  return faker;
}

function buildMovieTitle(localeConfig, rng) {
  const template = rng.pick(localeConfig.titleTemplates);
  const v = localeConfig.vocab;
  return template.replace(/\{(\w+)\}/g, (_, key) => {
    switch (key) {
      case 'adj':
        return rng.pick(v.adjectives);
      case 'noun':
        return rng.pick(v.nouns);
      case 'noun2':
        return rng.pick(v.secondNouns);
      case 'verb':
        return rng.pick(v.verbs);
      case 'place':
        return rng.pick(v.places);
      case 'sub':
        return rng.pick(v.subtitles);
      case 'number':
        return rng.pick(v.numbers);
      default:
        return '';
    }
  });
}

function generateReviews(userSeed, localeConfig, recordIndex, avgReviews) {
  const countRng = createRng(deriveSeed(userSeed, localeConfig.code, recordIndex, 'reviews-count'));
  const reviewCount = sampleFractionalCount(avgReviews, countRng);
  const reviews = [];

  for (let i = 0; i < reviewCount; i++) {
    // Each review gets its own sub-seed so raising 2.0 -> 3.0 keeps the first two identical.
    const rRng = createRng(deriveSeed(userSeed, localeConfig.code, recordIndex, `review:${i}`));
    const faker = createLocalizedFaker(localeConfig, rRng.fakerSeed());

    const author = faker.person.fullName();
    const opener = rRng.pick(localeConfig.reviews.openers);
    const middle = rRng.pick(localeConfig.reviews.middles);
    const closer = rRng.chance(0.75) ? ' ' + rRng.pick(localeConfig.reviews.closers) : '';
    const rating = rRng.int(2, 5);
    const day = rRng.int(1, 28);
    const month = rRng.int(1, 12);
    const year = rRng.int(2021, 2026);
    const date = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(localeConfig.dateLocale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });

    reviews.push({
      id: `${recordIndex}-r${i}`,
      author,
      rating,
      date,
      text: `${opener} ${middle}${closer}`,
    });
  }

  return reviews;
}

export function generateMovie({ userSeed, localeCode, index, likesAvg = 0, reviewsAvg = 0 }) {
  const localeConfig = getLocaleConfig(localeCode);
  const scenes = getScenes();

  // Core metadata depends strictly on (userSeed, locale, index).
  const coreRng = createRng(deriveSeed(userSeed, localeConfig.code, index, 'core'));
  const faker = createLocalizedFaker(localeConfig, coreRng.fakerSeed());

  const title = buildMovieTitle(localeConfig, coreRng);
  const genre = coreRng.pick(localeConfig.genres);
  const year = coreRng.int(1972, 2026);
  const actorCount = coreRng.int(2, 4);
  const actors = Array.from({ length: actorCount }, () => faker.person.fullName());
  const director = faker.person.fullName();
  const studio = `${coreRng.pick(localeConfig.studioPrefixes)} ${coreRng.pick(localeConfig.studioSuffixes)}`;
  const certificate = coreRng.pick(localeConfig.certificates);
  const tagline = coreRng.pick(localeConfig.trailer.taglines);

  // Occasionally generate a TV series with seasons (optional requirement in the brief)
  const isSeries = coreRng.chance(0.18);
  let seasons = null;
  let runtime = coreRng.int(84, 158);
  if (isSeries) {
    const seasonCount = coreRng.int(1, 5);
    const templates = localeConfig.series?.seasonTemplates || [];
    seasons = Array.from({ length: seasonCount }, (_, sIdx) => ({
      number: sIdx + 1,
      title: templates[sIdx % templates.length] || String(sIdx + 1),
      episodes: coreRng.int(6, 12),
      year: Math.min(2026, year + sIdx),
    }));
    runtime = coreRng.int(38, 62);
  }

  const trailerRng = createRng(deriveSeed(userSeed, localeConfig.code, index, 'trailer'));
  const movieCore = {
    index,
    title,
    actors,
    director,
    year,
    genreId: genre.id,
    genre: genre.label,
    genreMoods: genre.moods,
    runtime,
    studio,
    certificate,
    tagline,
    isSeries,
    seasons,
  };

  const trailer = buildTrailerBlueprint({
    movie: movieCore,
    localeConfig,
    scenes,
    rng: trailerRng,
  });

  // Likes live on a completely separate RNG stream from core data and reviews.
  const likesRng = createRng(deriveSeed(userSeed, localeConfig.code, index, 'likes'));
  const likes = sampleFractionalCount(likesAvg, likesRng);

  const reviews = generateReviews(userSeed, localeConfig, index, reviewsAvg);

  return {
    ...movieCore,
    likes,
    reviews,
    trailer,
  };
}

export function generateMoviePage({ userSeed, localeCode, page = 1, pageSize = 20, likesAvg = 0, reviewsAvg = 0 }) {
  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const safeSize = Math.max(1, Math.min(50, Math.floor(Number(pageSize) || 20)));
  const startIndex = (safePage - 1) * safeSize + 1;

  const items = [];
  for (let i = 0; i < safeSize; i++) {
    items.push(
      generateMovie({
        userSeed,
        localeCode,
        index: startIndex + i,
        likesAvg,
        reviewsAvg,
      }),
    );
  }

  return {
    locale: getLocaleConfig(localeCode).code,
    seed: String(userSeed),
    page: safePage,
    pageSize: safeSize,
    startIndex,
    items,
  };
}
