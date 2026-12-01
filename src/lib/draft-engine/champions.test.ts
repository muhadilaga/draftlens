import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CHAMPIONS } from './champions';

/**
 * Roster tests for the full live roster (patch 26.23, Data Dragon 16.23.1).
 *
 * The expected count (173) is the number of champions in
 * https://ddragon.leagueoflegends.com/cdn/16.23.1/data/en_US/champion.json,
 * verified live on 2 Dec 2026 via versions.json (first entry "16.23.1").
 * If Data Dragon adds a champion, update this count AND champions.ts together.
 */
const DATA_DRAGON_CHAMPION_COUNT = 173;

/** `id` rule (must match champions.ts): display name lowercased, all
 *  non-alphanumeric characters removed. */
function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

interface DatasetPlayer {
  position: string;
  player: string;
  champion: string;
}

interface DatasetGame {
  blue_team: { players: DatasetPlayer[] };
  red_team: { players: DatasetPlayer[] };
}

function datasetChampionNames(): string[] {
  const url = new URL('../../../data/matches-sample.json', import.meta.url);
  const games = JSON.parse(
    readFileSync(fileURLToPath(url), 'utf-8'),
  ) as DatasetGame[];
  const names = new Set<string>();
  for (const game of games) {
    for (const side of [game.blue_team, game.red_team]) {
      for (const p of side.players) names.add(p.champion);
    }
  }
  return Array.from(names).sort();
}

/** The 28 M1 sample champions: id -> exact display name. */
const M1_CHAMPIONS: Record<string, string> = {
  ahri: 'Ahri',
  azir: 'Azir',
  camille: 'Camille',
  corki: 'Corki',
  ezreal: 'Ezreal',
  gnar: 'Gnar',
  gwen: 'Gwen',
  jinx: 'Jinx',
  kaisa: "Kai'Sa",
  kalista: 'Kalista',
  karthus: 'Karthus',
  ksante: "K'Sante",
  leona: 'Leona',
  lucian: 'Lucian',
  maokai: 'Maokai',
  nautilus: 'Nautilus',
  orianna: 'Orianna',
  rakan: 'Rakan',
  renekton: 'Renekton',
  rumble: 'Rumble',
  sejuani: 'Sejuani',
  skarner: 'Skarner',
  syndra: 'Syndra',
  varus: 'Varus',
  vi: 'Vi',
  xayah: 'Xayah',
  xinzhao: 'Xin Zhao',
  zed: 'Zed',
};

describe('CHAMPIONS roster (patch 26.23 / Data Dragon 16.23.1)', () => {
  it('(a) has exactly the Data Dragon champion count', () => {
    expect(CHAMPIONS).toHaveLength(DATA_DRAGON_CHAMPION_COUNT);
  });

  it('(b) has unique ids', () => {
    const ids = CHAMPIONS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('(c) has unique names', () => {
    const names = CHAMPIONS.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it('(d) covers every champion picked in data/matches-sample.json', () => {
    const byId = new Map(CHAMPIONS.map((c) => [c.id, c.name]));
    const datasetNames = datasetChampionNames();
    // README: 156 distinct champions picked across the 2,666 games.
    expect(datasetNames).toHaveLength(156);
    const missing = datasetNames.filter((name) => !byId.has(slug(name)));
    expect(
      missing,
      `dataset champions missing from CHAMPIONS: ${missing.join(', ') || '(none)'}`,
    ).toEqual([]);
  });

  it('(e) keeps all 28 M1 champion ids with the same names', () => {
    const byId = new Map(CHAMPIONS.map((c) => [c.id, c.name]));
    expect(Object.keys(M1_CHAMPIONS)).toHaveLength(28);
    for (const [id, name] of Object.entries(M1_CHAMPIONS)) {
      expect(byId.get(id)).toBe(name);
    }
  });

  it('every id is the slug of its display name', () => {
    for (const c of CHAMPIONS) {
      expect(c.id, `id for "${c.name}"`).toBe(slug(c.name));
    }
  });

  it('every champion has at least one role', () => {
    for (const c of CHAMPIONS) {
      expect(c.roles.length, `roles for "${c.name}"`).toBeGreaterThan(0);
    }
  });
});
