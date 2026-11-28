import { Rng } from '../core/rng.js';

const CITY_HEADS = ['Tarn', 'Lis', 'Kessel', 'Marrow', 'Vran', 'Ost', 'Brenn', 'Hald', 'Grall', 'Sted', 'Morr', 'Ebb', 'Fenn', 'Holl', 'Rask', 'Dorn', 'Ask', 'Wend', 'Strell', 'Kolm', 'Brak', 'Ulm', 'Pell', 'Varn', 'Sedge', 'Coln'];
const CITY_TAILS = ['holm', 'au', 'gate', 'ford', 'mark', 'wick', 'stad', 'by', 'mouth', 'ley', 'haven', 'hithe', 'cross', 'minster', 'borough', 'field', 'brück', 'over', 'ness', 'sund'];
const RIVERS = ['Wend', 'Strell', 'Ostra', 'Varn', 'Lisk', 'Morra', 'Kell', 'Avon Dubh', 'Sedge', 'Tamm', 'Ebbe', 'Ruhl'];

const TRADES = ['Tanner', 'Cooper', 'Chandler', 'Fletcher', 'Mason', 'Weaver', 'Dyer', 'Ropemaker', 'Glazier', 'Brewer', 'Miller', 'Salter', 'Potter', 'Saddler', 'Cutler', 'Furrier', 'Turner', 'Vintner', 'Baker', 'Smith'];
const SAINTS = ['St Ida', 'St Brannoc', 'St Wendel', 'St Agnes', 'St Odo', 'St Lucan', 'St Mara', 'St Gall', 'St Hedda', 'St Ivo', 'St Clement', 'St Bride'];
const THINGS = ['Weir', 'Mill', 'Lock', 'Ferry', 'Kiln', 'Quarry', 'Granary', 'Tollhouse', 'Gallows', 'Orchard', 'Tannery', 'Hop', 'Barley', 'Elder', 'Rook', 'Heron', 'Linden', 'Chapel', 'Bell', 'Anchor', 'Lantern', 'Coal', 'Salt', 'Wool', 'Pump', 'Cistern', 'Gasworks', 'Foundry', 'Brickfield', 'Beacon', 'Pound', 'Hythe', 'Shambles', 'Almshouse', 'Workhouse', 'Ropewalk', 'Cattle', 'Glebe'];
const MINOR_TYPES = ['Street', 'Lane', 'Row', 'Walk', 'Close', 'Yard', 'Steps', 'Terrace', 'Alley', 'Passage', 'Court'];
const MAIN_TYPES = ['Street', 'Road', 'Parade', 'Way', 'Hill', 'Avenue'];
const BRIDGE_HEADS = ['Iron', 'Old', 'Ferry', 'Toll', 'Weir', 'Mill', 'Railway', 'King\'s', 'Lantern', 'Chain', 'Salt', 'Cattle'];

export function cityName(seed) {
  const rng = new Rng('city:' + seed);
  let name = rng.pick(CITY_HEADS) + rng.pick(CITY_TAILS);
  name = name.replace(/([aeiou])\1/g, '$1');
  return name;
}

export class StreetNamer {
  constructor(seed) {
    this.rng = new Rng('streets:' + seed);
    this.used = new Set();
    this.river = this.rng.pick(RIVERS);
  }
  unique(make) {
    for (let i = 0; i < 40; i++) {
      const n = make();
      if (!this.used.has(n)) { this.used.add(n); return n; }
    }
    const n = make() + ' ' + (this.used.size % 9 + 2);
    this.used.add(n);
    return n;
  }
  possessive(word) { return word.endsWith('s') ? word + "'" : word + "'s"; }
  street(kind) {
    const r = this.rng;
    if (kind === 'arterial') return this.unique(() => r.pick(CITY_HEADS) + r.pick(CITY_TAILS) + ' Road');
    if (kind === 'ring') return this.unique(() => r.pick(['Ring', 'Wall Ring', 'Bastion Ring', 'Moat Ring', 'Boulevard']));
    if (kind === 'quay') return this.unique(() => r.pick([this.river + ' Embankment', this.river + ' Wharf', r.pick(THINGS) + ' Quay', r.pick(TRADES) + 's\' Quay']));
    const types = kind === 'main' ? MAIN_TYPES : MINOR_TYPES;
    return this.unique(() => {
      const roll = r.next();
      if (roll < 0.34) return this.possessive(r.pick(TRADES)) + ' ' + r.pick(types);
      if (roll < 0.52) return this.possessive(r.pick(SAINTS)) + ' ' + r.pick(types);
      if (roll < 0.62 && kind !== 'main') return r.pick(TRADES) + 's\' ' + r.pick(['Row', 'Yard', 'Walk']);
      return r.pick(THINGS) + ' ' + r.pick(types);
    });
  }
  bridge() { return this.unique(() => this.rng.pick(BRIDGE_HEADS) + ' Bridge'); }
  park() { return this.unique(() => this.rng.pick([this.possessive(this.rng.pick(SAINTS)) + ' Green', this.rng.pick(THINGS) + ' Park', this.rng.pick(THINGS) + ' Gardens', 'The ' + this.rng.pick(['Common', 'Meadows', 'Glebe', 'Pleasance'])])); }
  shelter() { return this.unique(() => this.rng.pick([this.possessive(this.rng.pick(SAINTS)), this.rng.pick(THINGS) + ' School', this.rng.pick(TRADES) + 's\' Hall', this.rng.pick(THINGS) + ' Baths', 'The ' + this.rng.pick(['Corn Exchange', 'Assembly Rooms', 'Drill Hall', 'Lido', 'Infirmary', 'Library'])])); }
}

export const RIVER_NAMES = RIVERS;
