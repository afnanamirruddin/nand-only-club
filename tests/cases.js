// Test cases shared by node --test (circuit.test.js) and the browser (tests.html).
// Each case gets an assert object with equal, deepEqual and ok.

import { connect, evaluate, findCycle, matches, truthTable, unconnected } from '../js/circuit.js';
import { LEVELS } from '../js/levels.js';
import { SOLUTIONS } from './solutions.js';

const oneGate = (type) => ({
  inputs: ['A', 'B'],
  outputs: ['Y'],
  gates: [{ id: 'G1', type }],
  wires: [{ from: 'A', to: 'G1', pin: 0 }, { from: 'B', to: 'G1', pin: 1 }, { from: 'G1', to: 'Y', pin: 0 }],
});

const ys = (netlist) => truthTable(netlist).rows.map((r) => r.outputs.Y);

export const CASES = [
  ['a single NAND gives 1, 1, 1, 0', (t) => t.deepEqual(ys(oneGate('NAND')), [1, 1, 1, 0])],
  ['a single NOR gives 1, 0, 0, 0', (t) => t.deepEqual(ys(oneGate('NOR')), [1, 0, 0, 0])],

  ['truth table rows count up with A as the high bit', (t) => {
    t.deepEqual(truthTable(oneGate('NAND')).rows.map((r) => r.inputs), [[0, 0], [0, 1], [1, 0], [1, 1]]);
  }],

  // Hand check, XOR solution with A = 1, B = 0:
  // G1 = 1 NAND 0 = 1, G2 = A NAND G1 = 1 NAND 1 = 0,
  // G3 = B NAND G1 = 0 NAND 1 = 1, Y = G2 NAND G3 = 0 NAND 1 = 1.
  ['hand-checked XOR row A=1 B=0 gives Y=1', (t) => {
    const level = LEVELS.find((l) => l.id === 'xor');
    const net = { inputs: level.inputs, outputs: level.outputs, ...SOLUTIONS.xor };
    t.deepEqual(evaluate(net, { A: 1, B: 0 }).outputs, { Y: 1 });
  }],

  ...LEVELS.map((level) => [`reference solution for "${level.title}" hits the target at par ${level.par}`, (t) => {
    const net = { inputs: level.inputs, outputs: level.outputs, ...SOLUTIONS[level.id] };
    t.ok(net.gates.every((g) => g.type === level.gate), 'only the allowed gate');
    t.equal(net.gates.length, level.par);
    t.deepEqual(unconnected(net), []);
    const result = matches(truthTable(net), level.target);
    t.deepEqual(result.rows, level.target[level.outputs[0]].map(() => 'ok'));
    t.ok(result.solved);
  }]),

  ['a two-gate loop is found and not evaluated', (t) => {
    const net = {
      inputs: ['A'], outputs: ['Y'],
      gates: [{ id: 'G1', type: 'NAND' }, { id: 'G2', type: 'NAND' }],
      wires: [
        { from: 'A', to: 'G1', pin: 0 }, { from: 'G2', to: 'G1', pin: 1 },
        { from: 'G1', to: 'G2', pin: 0 }, { from: 'A', to: 'G2', pin: 1 },
        { from: 'G2', to: 'Y', pin: 0 },
      ],
    };
    t.deepEqual(findCycle(net), ['G1', 'G2', 'G1']);
    t.equal(evaluate(net, { A: 1 }).outputs, null);
    t.equal(truthTable(net).rows, null);
    t.equal(matches(truthTable(net), { Y: [1, 0] }).solved, false);
  }],

  ['a gate wired into itself is a loop', (t) => {
    const net = {
      inputs: ['A'], outputs: ['Y'], gates: [{ id: 'G1', type: 'NAND' }],
      wires: [{ from: 'A', to: 'G1', pin: 0 }, { from: 'G1', to: 'G1', pin: 1 }],
    };
    t.deepEqual(findCycle(net), ['G1', 'G1']);
  }],

  ['fan-out without a loop is not a cycle', (t) => t.equal(findCycle({ inputs: ['A', 'B'], outputs: [], ...SOLUTIONS['half-adder'] }), null)],

  ['unconnected gate input is reported and makes the output null', (t) => {
    const net = {
      inputs: ['A', 'B'], outputs: ['Y'], gates: [{ id: 'G1', type: 'NAND' }],
      wires: [{ from: 'A', to: 'G1', pin: 0 }, { from: 'G1', to: 'Y', pin: 0 }],
    };
    t.deepEqual(unconnected(net), ['G1 input 2']);
    t.deepEqual(evaluate(net, { A: 0, B: 0 }).outputs, { Y: null });
    t.deepEqual(matches(truthTable(net), { Y: [1, 1, 1, 0] }).rows, ['open', 'open', 'open', 'open']);
  }],

  ['unconnected output pin is reported', (t) => {
    const net = { inputs: ['A'], outputs: ['Y'], gates: [], wires: [] };
    t.deepEqual(unconnected(net), ['Y']);
    t.deepEqual(evaluate(net, { A: 1 }).outputs, { Y: null });
  }],

  ['a wrong known output marks the row bad', (t) => {
    t.deepEqual(matches(truthTable(oneGate('NAND')), { Y: [0, 0, 0, 1] }).rows, ['bad', 'bad', 'bad', 'bad']);
    t.deepEqual(matches(truthTable(oneGate('NAND')), { Y: [1, 1, 1, 1] }).rows, ['ok', 'ok', 'ok', 'bad']);
  }],

  ['an input port takes one wire, a source fans out', (t) => {
    let net = { inputs: ['A'], outputs: ['Y'], gates: [{ id: 'G1', type: 'NAND' }], wires: [] };
    net = connect(net, 'A', 'G1', 0);
    net = connect(net, 'A', 'G1', 1);
    t.equal(net.wires.length, 2);
    t.ok(connect(net, 'A', 'G1', 0).error);
    t.ok(connect(net, 'Y', 'G1', 0).error, 'an output pin is not a source');
    t.ok(connect(net, 'G1', 'A').error, 'an input pin is not a sink');
  }],
];
