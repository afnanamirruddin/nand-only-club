// Everything that touches the page. The circuit logic lives in circuit.js.
import { connect, matches, truthTable, unconnected } from './circuit.js';
import { LEVELS } from './levels.js';

const SVG = 'http://www.w3.org/2000/svg';
const W = 720;
const H = 400;
const GATE_W = 84;
const GATE_H = 48;
const IN_X = 56; // x of the input pin stubs
const OUT_X = W - 72; // x of the output pin stubs
const SNAP = 10;

// Gate outlines in local coordinates: inputs at y 14 and 34, output at (84, 24).
const SHAPES = {
  NAND: { body: 'M12 4H40A20 20 0 0 1 40 44H12Z', leads: 'M0 14H12M0 34H12M68 24H84', bubble: 64 },
  NOR: { body: 'M8 4Q32 4 56 24Q32 44 8 44Q20 24 8 4Z', leads: 'M0 14H14M0 34H14M64 24H84', bubble: 60 },
};

// All state is in memory on purpose: reloading the page starts fresh.
const boards = new Map(); // level id -> { net, pos, next }
const best = new Map(); // level id -> fewest gates used in a solve
let level = LEVELS[0];
let pending = null; // source waiting for a sink, e.g. 'A' or 'G2'
let wasSolved = false;

const $ = (id) => document.getElementById(id);

function svg(name, attrs, parent) {
  const node = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  parent?.append(node);
  return node;
}

function html(name, text, parent) {
  const node = document.createElement(name);
  if (text !== undefined) node.textContent = text;
  parent?.append(node);
  return node;
}

function board() {
  if (!boards.has(level.id)) {
    boards.set(level.id, {
      net: { inputs: level.inputs, outputs: level.outputs, gates: [], wires: [] },
      pos: {},
      next: 1,
    });
  }
  return boards.get(level.id);
}

const pinY = (list, i) => Math.round((H * (i + 1)) / (list.length + 1));
const sinkName = (to, pin) => (level.outputs.includes(to) ? to : `${to} input ${pin + 1}`);

function sourcePoint(id) {
  const i = level.inputs.indexOf(id);
  if (i >= 0) return [IN_X + 16, pinY(level.inputs, i)];
  const p = board().pos[id];
  return [p.x + GATE_W, p.y + 24];
}

function sinkPoint(to, pin) {
  const i = level.outputs.indexOf(to);
  if (i >= 0) return [OUT_X - 16, pinY(level.outputs, i)];
  const p = board().pos[to];
  return [p.x, p.y + (pin ? 34 : 14)];
}

function say(text) {
  $('status').textContent = text;
}

// ---- actions --------------------------------------------------------------

function addGate() {
  const b = board();
  const id = `G${b.next++}`;
  const n = b.net.gates.length;
  // Lay new gates out left to right in two staggered rows; drag them anywhere after.
  b.pos[id] = { x: 150 + (n % 4) * 110, y: 30 + (n % 2) * 110 + (Math.floor(n / 4) % 2) * 200 };
  b.net = { ...b.net, gates: [...b.net.gates, { id, type: level.gate }] };
  say(`Added ${id}.`);
  update();
}

function removeGate(id) {
  const b = board();
  b.net = {
    ...b.net,
    gates: b.net.gates.filter((g) => g.id !== id),
    wires: b.net.wires.filter((w) => w.from !== id && w.to !== id),
  };
  delete b.pos[id];
  if (pending === id) pending = null;
  say(`Removed ${id} and its wires.`);
  update();
}

function removeWire(index) {
  const b = board();
  const w = b.net.wires[index];
  b.net = { ...b.net, wires: b.net.wires.filter((_, i) => i !== index) };
  say(`Removed the wire from ${w.from} to ${sinkName(w.to, w.pin)}.`);
  update();
}

function wire(from, to, pin) {
  const b = board();
  const result = connect(b.net, from, to, pin);
  if (result.error) {
    say(result.error + '.');
    return false;
  }
  b.net = result;
  say(`Wired ${from} to ${sinkName(to, pin)}.`);
  update();
  return true;
}

function clickSource(id) {
  pending = pending === id ? null : id;
  say(pending ? `Wiring from ${id}. Now click a gate input or an output pin. Escape cancels.` : 'Wiring cancelled.');
  renderBoard();
}

function clickSink(to, pin) {
  if (!pending) {
    say('Click an output port first (the dot on the right of a gate or input pin), then this input.');
    return;
  }
  const from = pending;
  pending = null;
  if (!wire(from, to, pin)) renderBoard();
}

function cancelPending() {
  if (!pending) return;
  pending = null;
  say('Wiring cancelled.');
  renderBoard();
}

function moveGate(id, x, y) {
  const p = board().pos[id];
  p.x = Math.min(W - GATE_W - 4, Math.max(IN_X + 24, Math.round(x / SNAP) * SNAP));
  p.y = Math.min(H - GATE_H - 4, Math.max(4, Math.round(y / SNAP) * SNAP));
  document.querySelector(`[data-gate="${id}"]`)?.setAttribute('transform', `translate(${p.x} ${p.y})`);
  renderWires();
}

function selectLevel(i) {
  level = LEVELS[i];
  pending = null;
  wasSolved = matches(truthTable(board().net), level.target).solved;
  say('');
  update();
  $('level-title').focus();
}

// ---- board ----------------------------------------------------------------

function toBoard(e) {
  const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform($('board').getScreenCTM().inverse());
  return { x: pt.x, y: pt.y };
}

function port(parent, x, y, kind, label, onClick, armed = false) {
  svg('circle', { cx: x, cy: y, r: 4.5, class: `port ${kind}${armed ? ' armed' : ''}` }, parent);
  const hit = svg('circle', { cx: x, cy: y, r: 11, class: 'port-hit' }, parent);
  svg('title', {}, hit).textContent = label;
  hit.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
}

function renderWires() {
  const layer = $('wires');
  layer.replaceChildren();
  board().net.wires.forEach((w, i) => {
    const [x1, y1] = sourcePoint(w.from);
    const [x2, y2] = sinkPoint(w.to, w.pin);
    const dx = Math.max(30, Math.abs(x2 - x1) / 2);
    const d = `M${x1} ${y1}C${x1 + dx} ${y1} ${x2 - dx} ${y2} ${x2} ${y2}`;
    const g = svg('g', { class: 'wire' }, layer);
    svg('path', { d, class: 'wire-line', filter: 'url(#pencil)' }, g);
    const hit = svg('path', { d, class: 'wire-hit' }, g);
    svg('title', {}, hit).textContent = `Wire ${w.from} to ${sinkName(w.to, w.pin)}. Click to remove`;
    hit.addEventListener('click', (e) => {
      e.stopPropagation();
      removeWire(i);
    });
  });
}

function renderGate(layer, gate) {
  const p = board().pos[gate.id];
  const shape = SHAPES[gate.type];
  const g = svg('g', {
    class: 'gate',
    'data-gate': gate.id,
    transform: `translate(${p.x} ${p.y})`,
    tabindex: 0,
    role: 'group',
    'aria-roledescription': 'gate',
    'aria-label': `${gate.id}, ${gate.type} gate. Arrow keys move it, Delete removes it`,
  }, layer);
  svg('rect', { class: 'focus-ring', x: -8, y: -8, width: GATE_W + 16, height: GATE_H + 24, rx: 6 }, g);
  svg('path', { d: shape.body, class: 'gate-body', filter: 'url(#pencil)' }, g);
  svg('path', { d: shape.leads, class: 'gate-lead', filter: 'url(#pencil)' }, g);
  svg('circle', { cx: shape.bubble, cy: 24, r: 4, class: 'gate-bubble' }, g);
  svg('text', { x: 30, y: GATE_H + 12, class: 'gate-label', 'text-anchor': 'middle' }, g).textContent = gate.id;

  port(g, 0, 14, 'in', `${gate.id} input 1`, () => clickSink(gate.id, 0));
  port(g, 0, 34, 'in', `${gate.id} input 2`, () => clickSink(gate.id, 1));
  port(g, GATE_W, 24, 'out', `${gate.id} output`, () => clickSource(gate.id), pending === gate.id);

  g.addEventListener('pointerdown', (e) => {
    if (e.target.classList.contains('port-hit')) return;
    e.preventDefault();
    g.focus({ preventScroll: true });
    g.setPointerCapture(e.pointerId);
    const start = toBoard(e);
    const origin = { ...p };
    const move = (ev) => {
      const now = toBoard(ev);
      moveGate(gate.id, origin.x + now.x - start.x, origin.y + now.y - start.y);
    };
    const up = () => {
      g.removeEventListener('pointermove', move);
      g.removeEventListener('pointerup', up);
      g.removeEventListener('pointercancel', up);
    };
    g.addEventListener('pointermove', move);
    g.addEventListener('pointerup', up);
    g.addEventListener('pointercancel', up);
  });

  g.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 40 : SNAP;
    const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) {
      e.preventDefault();
      moveGate(gate.id, p.x + moves[e.key][0], p.y + moves[e.key][1]);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      removeGate(gate.id);
      $('add-gate').focus();
    }
  });
}

function renderBoard() {
  const layer = $('parts');
  layer.replaceChildren();
  level.inputs.forEach((name, i) => {
    const y = pinY(level.inputs, i);
    const g = svg('g', { class: 'pin' }, layer);
    svg('path', { d: `M${IN_X} ${y - 10}V${y + 10}M${IN_X} ${y}H${IN_X + 16}`, class: 'gate-lead', filter: 'url(#pencil)' }, g);
    svg('text', { x: IN_X - 10, y: y + 5, class: 'pin-label', 'text-anchor': 'end' }, g).textContent = name;
    port(g, IN_X + 16, y, 'out', `Input pin ${name}`, () => clickSource(name), pending === name);
  });
  level.outputs.forEach((name, i) => {
    const y = pinY(level.outputs, i);
    const g = svg('g', { class: 'pin' }, layer);
    svg('path', { d: `M${OUT_X - 16} ${y}H${OUT_X}M${OUT_X} ${y - 10}V${y + 10}`, class: 'gate-lead', filter: 'url(#pencil)' }, g);
    svg('text', { x: OUT_X + 10, y: y + 5, class: 'pin-label' }, g).textContent = name;
    port(g, OUT_X - 16, y, 'in', `Output pin ${name}`, () => clickSink(name, 0));
  });
  for (const gate of board().net.gates) renderGate(layer, gate);
  $('board').classList.toggle('wiring', Boolean(pending));
  renderWires();
}

// ---- side panels ----------------------------------------------------------

function renderTable() {
  const { net } = board();
  const table = truthTable(net);
  const result = matches(table, level.target);
  const rowCount = 2 ** level.inputs.length;

  const loop = $('loop');
  loop.hidden = !table.cycle;
  if (table.cycle) {
    loop.textContent = `Loop found: ${table.cycle.join(' → ')}. A gate feeds back into its own input, so the circuit never settles. Remove one wire in the loop to evaluate again.`;
  }

  const el = $('truth');
  el.replaceChildren();
  html('caption', `Target for ${level.title} and what your circuit gives`, el).className = 'visually-hidden';
  const head = html('tr', undefined, html('thead', undefined, el));
  for (const name of level.inputs) html('th', name, head).scope = 'col';
  for (const name of level.outputs) {
    html('th', `${name} want`, head).scope = 'col';
    html('th', `${name} got`, head).scope = 'col';
  }
  html('th', 'Result', head).scope = 'col';

  const body = html('tbody', undefined, el);
  for (let i = 0; i < rowCount; i++) {
    const status = result.rows ? result.rows[i] : 'open';
    const tr = html('tr', undefined, body);
    tr.className = status;
    level.inputs.forEach((_, k) => html('td', String((i >> (level.inputs.length - 1 - k)) & 1), tr));
    for (const name of level.outputs) {
      html('td', String(level.target[name][i]), tr);
      const got = table.rows ? table.rows[i].outputs[name] : null;
      html('td', got === null ? '–' : String(got), tr);
    }
    const text = { ok: '✓ match', bad: '✗ wrong', open: table.cycle ? '– loop' : '– open' }[status];
    html('td', text, tr).className = 'result';
  }

  const open = table.cycle ? [] : unconnected(net);
  $('open').textContent = open.length ? `Not wired yet: ${open.join(', ')}` : '';

  const count = net.gates.length;
  const verdict = $('verdict');
  if (result.solved) {
    const prev = best.get(level.id);
    if (prev === undefined || count < prev) best.set(level.id, count);
    const over = count - level.par;
    verdict.textContent = `✓ Solved with ${count} gate${count === 1 ? '' : 's'}. ${over > 0 ? `${over} over par.` : 'On par.'}`;
    verdict.className = 'verdict solved';
    if (!wasSolved) say(verdict.textContent);
  } else {
    const okRows = result.rows ? result.rows.filter((r) => r === 'ok').length : 0;
    verdict.textContent = `${okRows} of ${rowCount} rows match.`;
    verdict.className = 'verdict';
  }
  wasSolved = result.solved;
}

function fillSelect(select, options) {
  const keep = select.value;
  select.replaceChildren();
  for (const [value, label, disabled] of options) {
    const opt = html('option', label, select);
    opt.value = value;
    opt.disabled = Boolean(disabled);
  }
  if (options.some(([v, , d]) => v === keep && !d)) select.value = keep;
  else select.selectedIndex = Math.max(0, options.findIndex(([, , d]) => !d));
}

function renderLists() {
  const { net } = board();
  const taken = (to, pin) => net.wires.some((w) => w.to === to && w.pin === pin);
  fillSelect($('wire-from'), [
    ...level.inputs.map((name) => [name, `${name} (input pin)`]),
    ...net.gates.map((g) => [g.id, `${g.id} output`]),
  ]);
  fillSelect($('wire-to'), [
    ...net.gates.flatMap((g) => [0, 1].map((pin) => [`${g.id}:${pin}`, `${g.id} input ${pin + 1}${taken(g.id, pin) ? ' (wired)' : ''}`, taken(g.id, pin)])),
    ...level.outputs.map((name) => [`${name}:0`, `${name} (output pin)${taken(name, 0) ? ' (wired)' : ''}`, taken(name, 0)]),
  ]);

  const wires = $('wire-list');
  wires.replaceChildren();
  if (!net.wires.length) html('li', 'None yet', wires).className = 'empty';
  net.wires.forEach((w, i) => {
    const li = html('li', undefined, wires);
    html('span', `${w.from} → ${sinkName(w.to, w.pin)}`, li);
    const btn = html('button', 'Remove', li);
    btn.type = 'button';
    btn.setAttribute('aria-label', `Remove wire ${w.from} to ${sinkName(w.to, w.pin)}`);
    btn.addEventListener('click', () => {
      removeWire(i);
      $('wire-from').focus();
    });
  });

  const gates = $('gate-list');
  gates.replaceChildren();
  if (!net.gates.length) html('li', 'None yet', gates).className = 'empty';
  for (const g of net.gates) {
    const li = html('li', undefined, gates);
    html('span', `${g.id} (${g.type})`, li);
    const btn = html('button', 'Remove', li);
    btn.type = 'button';
    btn.setAttribute('aria-label', `Remove gate ${g.id}`);
    btn.addEventListener('click', () => {
      removeGate(g.id);
      $('add-gate').focus();
    });
  }
}

function renderLevels() {
  const list = $('levels');
  list.replaceChildren();
  LEVELS.forEach((l, i) => {
    const btn = html('button', undefined, html('li', undefined, list));
    btn.type = 'button';
    html('span', `${i + 1}. ${l.title}`, btn).className = 'level-name';
    const score = best.get(l.id);
    html('span', score === undefined ? `par ${l.par}` : `✓ ${score} / par ${l.par}`, btn).className = 'level-score';
    if (score !== undefined) btn.classList.add('done');
    if (l === level) btn.setAttribute('aria-current', 'step');
    btn.addEventListener('click', () => selectLevel(i));
  });
}

function update() {
  $('level-title').textContent = level.title;
  $('level-goal').textContent = level.goal;
  $('count').textContent = board().net.gates.length;
  $('par').textContent = level.par;
  $('add-gate').textContent = `Add ${level.gate} gate`;
  renderBoard();
  renderTable();
  renderLists();
  renderLevels();
}

// ---- wiring up the page ----------------------------------------------------

$('add-gate').addEventListener('click', addGate);
$('clear').addEventListener('click', () => {
  const b = board();
  b.net = { ...b.net, gates: [], wires: [] };
  b.pos = {};
  b.next = 1;
  pending = null;
  say('Board cleared.');
  update();
});
$('board-bg').addEventListener('click', cancelPending);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') cancelPending();
});
$('wire-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const from = $('wire-from').value;
  const [to, pin] = $('wire-to').value.split(':');
  if (!from || !to) {
    say('Add a gate first, then pick where the wire starts and ends.');
    return;
  }
  wire(from, to, Number(pin));
});

update();
