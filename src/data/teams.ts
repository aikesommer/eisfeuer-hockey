import type { PlayerInfo, TeamInfo } from '../shared/types';

// Invented league data. All names are fictional; do not use names of real clubs, players or brands.

function roster(rows: Array<[string, number, PlayerInfo['role'], PlayerInfo['hand'], number]>): PlayerInfo[] {
  return rows.map(([name, number, role, hand, height]) => ({ name, number, role, hand, height }));
}

export const POLARWOELFE: TeamInfo = {
  id: 'polarwoelfe',
  name: 'Polarwölfe',
  short: 'PWO',
  kit: {
    jersey: '#17376b',
    jersey2: '#8fd3ff',
    trim: '#ffffff',
    text: '#ffffff',
    pants: '#0f2448',
    helmet: '#17376b',
    socks: '#17376b',
    gloves: '#0f2448',
  },
  roster: roster([
    ['Tjark Brodersen', 17, 'C', 'L', 1.86],
    ['Malte Ihlenfeld', 9, 'LW', 'L', 1.82],
    ['Jannik Vossberg', 22, 'RW', 'R', 1.88],
    ['Henrik Aldag', 4, 'LD', 'L', 1.91],
    ['Ole Stuhrmann', 27, 'RD', 'R', 1.89],
    ['Fiete Kallweit', 31, 'G', 'L', 1.9],
  ]),
};

export const STAHLFALKEN: TeamInfo = {
  id: 'stahlfalken',
  name: 'Stahlfalken',
  short: 'STF',
  kit: {
    jersey: '#d9531e',
    jersey2: '#2b2f36',
    trim: '#f4d35e',
    text: '#ffffff',
    pants: '#2b2f36',
    helmet: '#2b2f36',
    socks: '#d9531e',
    gloves: '#2b2f36',
  },
  roster: roster([
    ['Korbinian Zehetmair', 11, 'C', 'R', 1.84],
    ['Leander Pruckner', 14, 'LW', 'L', 1.8],
    ['Valentin Rothmoser', 71, 'RW', 'R', 1.87],
    ['Quirin Haberzettl', 5, 'LD', 'L', 1.93],
    ['Simon Oberleitner', 44, 'RD', 'R', 1.9],
    ['Benedikt Schwaiger', 30, 'G', 'L', 1.88],
  ]),
};

export const SAMPLE_TEAMS: [TeamInfo, TeamInfo] = [POLARWOELFE, STAHLFALKEN];
