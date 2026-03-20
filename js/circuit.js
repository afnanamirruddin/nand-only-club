// Pure circuit model. No DOM here, so node --test and the browser share it.
//
// A netlist looks like:
//   { inputs: ['A', 'B'], outputs: ['Y'],
//     gates:  [{ id: 'G1', type: 'NAND' }],
//     wires:  [{ from: 'A', to: 'G1', pin: 0 }, { from: 'G1', to: 'Y', pin: 0 }] }
// A wire starts at a source (an input pin name or a gate id, since every gate
// has one output) and ends at a sink (a gate input 0/1, or an output pin, pin 0).

export const GATES = {
  NAND: (a, b) => (a && b ? 0 : 1),
  NOR: (a, b) => (a || b ? 0 : 1),
};

function isGate(netlist, id) {
  return netlist.gates.some((g) => g.id === id);
}

function driverOf(netlist, to, pin) {
  return netlist.wires.find((w) => w.to === to && w.pin === pin);
}

// Add a wire if it is legal. Returns a new netlist, or { error } with a reason.
// An input port takes one wire; a source may fan out to any number of sinks.
export function connect(netlist, from, to, pin = 0) {
  const isSource = netlist.inputs.includes(from) || isGate(netlist, from);
  if (!isSource) return { error: `${from} is not something you can wire from` };
  const isSink = isGate(netlist, to) ? pin === 0 || pin === 1 : netlist.outputs.includes(to) && pin === 0;
  if (!isSink) return { error: `${to} is not something you can wire into` };
  if (driverOf(netlist, to, pin)) return { error: 'That input already has a wire. Remove it first' };
  return { ...netlist, wires: [...netlist.wires, { from, to, pin }] };
}

// Find a loop of gates feeding back into themselves. Returns the gate ids
// along the loop (first id repeated at the end), or null when there is none.
export function findCycle(netlist) {
  const feeds = new Map(netlist.gates.map((g) => [g.id, []]));
  for (const w of netlist.wires) {
    if (feeds.has(w.from) && feeds.has(w.to)) feeds.get(w.from).push(w.to);
  }
  const state = new Map(); // undefined = unseen, 1 = on current path, 2 = done
  const path = [];
  function visit(id) {
    state.set(id, 1);
    path.push(id);
    for (const next of feeds.get(id)) {
      if (state.get(next) === 1) return [...path.slice(path.indexOf(next)), next];
      if (!state.get(next)) {
        const found = visit(next);
        if (found) return found;
      }
    }
    path.pop();
    state.set(id, 2);
    return null;
  }
  for (const g of netlist.gates) {
    if (!state.get(g.id)) {
      const found = visit(g.id);
      if (found) return found;
    }
  }
  return null;
}

// Gate inputs and output pins with no wire, as readable labels.
export function unconnected(netlist) {
  const open = [];
  for (const g of netlist.gates) {
    for (const pin of [0, 1]) if (!driverOf(netlist, g.id, pin)) open.push(`${g.id} input ${pin + 1}`);
  }
  for (const out of netlist.outputs) if (!driverOf(netlist, out, 0)) open.push(out);
  return open;
}

// Evaluate once for one set of input values, e.g. { A: 1, B: 0 }.
// Output values are 0, 1, or null when something on the way is not wired.
// shortcut: a missing wire makes the whole gate null even when the other input
// alone would decide it (NAND with a 0). Fine for a puzzle that wants every port wired.
export function evaluate(netlist, values) {
  const cycle = findCycle(netlist);
  if (cycle) return { cycle, outputs: null };
  const types = new Map(netlist.gates.map((g) => [g.id, g.type]));
  const memo = new Map();
  function valueOf(source) {
    if (netlist.inputs.includes(source)) return values[source] ?? null;
    if (memo.has(source)) return memo.get(source);
    const [a, b] = [0, 1].map((pin) => {
      const w = driverOf(netlist, source, pin);
      return w ? valueOf(w.from) : null;
    });
    const v = a === null || b === null ? null : GATES[types.get(source)](a, b);
    memo.set(source, v);
    return v;
  }
  const outputs = {};
  for (const out of netlist.outputs) {
    const w = driverOf(netlist, out, 0);
    outputs[out] = w ? valueOf(w.from) : null;
  }
  return { cycle: null, outputs };
}

// Every input combination in counting order, first input as the high bit:
// for A, B the rows are 00, 01, 10, 11.
export function truthTable(netlist) {
  const n = netlist.inputs.length;
  const rows = [];
  for (let i = 0; i < 2 ** n; i++) {
    const bits = netlist.inputs.map((_, k) => (i >> (n - 1 - k)) & 1);
    const values = Object.fromEntries(netlist.inputs.map((name, k) => [name, bits[k]]));
    const { cycle, outputs } = evaluate(netlist, values);
    if (cycle) return { cycle, rows: null };
    rows.push({ inputs: bits, outputs });
  }
  return { cycle: null, rows };
}

// Compare a truth table with a target like { Y: [0, 1, 1, 1] }.
// Each row is 'ok', 'bad' (a known output is wrong) or 'open' (an output is null).
export function matches(table, target) {
  if (!table.rows) return { rows: null, solved: false };
  const rows = table.rows.map((row, i) => {
    let open = false;
    for (const [name, want] of Object.entries(target)) {
      const got = row.outputs[name];
      if (got === null || got === undefined) open = true;
      else if (got !== want[i]) return 'bad';
    }
    return open ? 'open' : 'ok';
  });
  return { rows, solved: rows.every((r) => r === 'ok') };
}
