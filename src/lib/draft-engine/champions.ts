import { Champion } from './types';

/**
 * Sample champion roster for M1.
 *
 * A deliberately small subset of real League of Legends champions, used by
 * the demo page. NOT a complete roster — a full roster (Data Dragon /
 * CommunityDragon sync) is an M2 item. Names are the official in-game
 * champion names; `id` is the slug used by the draft engine.
 */
export const SAMPLE_CHAMPIONS: Champion[] = [
  { id: 'ahri', name: 'Ahri', roles: ['Mid'] },
  { id: 'azir', name: 'Azir', roles: ['Mid'] },
  { id: 'camille', name: 'Camille', roles: ['Top'] },
  { id: 'corki', name: 'Corki', roles: ['Mid', 'ADC'] },
  { id: 'ezreal', name: 'Ezreal', roles: ['ADC'] },
  { id: 'gnar', name: 'Gnar', roles: ['Top'] },
  { id: 'gwen', name: 'Gwen', roles: ['Top'] },
  { id: 'jinx', name: 'Jinx', roles: ['ADC'] },
  { id: 'kaisa', name: "Kai'Sa", roles: ['ADC'] },
  { id: 'kalista', name: 'Kalista', roles: ['ADC'] },
  { id: 'karthus', name: 'Karthus', roles: ['Jungle'] },
  { id: 'ksante', name: "K'Sante", roles: ['Top'] },
  { id: 'leona', name: 'Leona', roles: ['Support'] },
  { id: 'lucian', name: 'Lucian', roles: ['ADC'] },
  { id: 'maokai', name: 'Maokai', roles: ['Jungle', 'Support'] },
  { id: 'nautilus', name: 'Nautilus', roles: ['Support'] },
  { id: 'orianna', name: 'Orianna', roles: ['Mid'] },
  { id: 'rakan', name: 'Rakan', roles: ['Support'] },
  { id: 'renekton', name: 'Renekton', roles: ['Top'] },
  { id: 'rumble', name: 'Rumble', roles: ['Top', 'Mid'] },
  { id: 'sejuani', name: 'Sejuani', roles: ['Jungle'] },
  { id: 'skarner', name: 'Skarner', roles: ['Jungle', 'Top'] },
  { id: 'syndra', name: 'Syndra', roles: ['Mid'] },
  { id: 'varus', name: 'Varus', roles: ['ADC'] },
  { id: 'vi', name: 'Vi', roles: ['Jungle'] },
  { id: 'xayah', name: 'Xayah', roles: ['ADC'] },
  { id: 'xinzhao', name: 'Xin Zhao', roles: ['Jungle'] },
  { id: 'zed', name: 'Zed', roles: ['Mid'] },
];

export function championName(id: string): string {
  return SAMPLE_CHAMPIONS.find((c) => c.id === id)?.name ?? id;
}
