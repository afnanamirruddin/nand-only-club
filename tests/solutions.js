// Known-good answers, one per level, each using exactly par gates.
// Kept out of js/ so the game never loads them.

const g = (...ids) => ids.map((id) => ({ id, type: 'NAND' }));
const w = (from, to, pin = 0) => ({ from, to, pin });

export const SOLUTIONS = {
  // NOT A = A NAND A
  not: { gates: g('G1'), wires: [w('A', 'G1', 0), w('A', 'G1', 1), w('G1', 'Y')] },

  // A AND B = NOT (A NAND B)
  and: {
    gates: g('G1', 'G2'),
    wires: [w('A', 'G1', 0), w('B', 'G1', 1), w('G1', 'G2', 0), w('G1', 'G2', 1), w('G2', 'Y')],
  },

  // A OR B = (NOT A) NAND (NOT B)
  or: {
    gates: g('G1', 'G2', 'G3'),
    wires: [
      w('A', 'G1', 0), w('A', 'G1', 1),
      w('B', 'G2', 0), w('B', 'G2', 1),
      w('G1', 'G3', 0), w('G2', 'G3', 1), w('G3', 'Y'),
    ],
  },

  // With N = A NAND B: A XOR B = (A NAND N) NAND (B NAND N)
  xor: {
    gates: g('G1', 'G2', 'G3', 'G4'),
    wires: [
      w('A', 'G1', 0), w('B', 'G1', 1),
      w('A', 'G2', 0), w('G1', 'G2', 1),
      w('B', 'G3', 0), w('G1', 'G3', 1),
      w('G2', 'G4', 0), w('G3', 'G4', 1), w('G4', 'Y'),
    ],
  },

  // The XOR above for SUM, plus CARRY = NOT N, reusing N
  'half-adder': {
    gates: g('G1', 'G2', 'G3', 'G4', 'G5'),
    wires: [
      w('A', 'G1', 0), w('B', 'G1', 1),
      w('A', 'G2', 0), w('G1', 'G2', 1),
      w('B', 'G3', 0), w('G1', 'G3', 1),
      w('G2', 'G4', 0), w('G3', 'G4', 1), w('G4', 'SUM'),
      w('G1', 'G5', 0), w('G1', 'G5', 1), w('G5', 'CARRY'),
    ],
  },

  // A OR B = NOT (A NOR B), and NOT X = X NOR X
  'or-nor': {
    gates: [{ id: 'G1', type: 'NOR' }, { id: 'G2', type: 'NOR' }],
    wires: [w('A', 'G1', 0), w('B', 'G1', 1), w('G1', 'G2', 0), w('G1', 'G2', 1), w('G2', 'Y')],
  },
};
