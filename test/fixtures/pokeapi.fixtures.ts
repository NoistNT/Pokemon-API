export const BASE_URL = 'https://pokeapi.co/api/v2';

export const createRawPikachu = () => ({
  id: 25,
  name: 'pikachu',
  sprites: {
    front_default: 'https://raw.githubusercontent.com/front.png',
    other: { home: { front_default: 'https://raw.githubusercontent.com/home.png' } },
  },
  stats: [
    { base_stat: 35, stat: { name: 'hp' } },
    { base_stat: 55, stat: { name: 'attack' } },
    { base_stat: 40, stat: { name: 'defense' } },
    { base_stat: 90, stat: { name: 'speed' } },
    { base_stat: 50, stat: { name: 'special-attack' } },
  ],
  types: [{ type: { name: 'electric' } }],
  height: 4,
  weight: 60,
});

export const createRawBulbasaur = () => ({
  id: 1,
  name: 'bulbasaur',
  sprites: {
    front_default: 'https://raw.githubusercontent.com/bulbasaur-front.png',
    other: { home: { front_default: 'https://raw.githubusercontent.com/bulbasaur-home.png' } },
  },
  stats: [
    { base_stat: 45, stat: { name: 'hp' } },
    { base_stat: 49, stat: { name: 'attack' } },
    { base_stat: 49, stat: { name: 'defense' } },
    { base_stat: 45, stat: { name: 'speed' } },
  ],
  types: [{ type: { name: 'grass' } }, { type: { name: 'poison' } }],
  height: 7,
  weight: 69,
});
