# NAND only club

[![tests](https://github.com/byafnan/nand-only-club/actions/workflows/tests.yml/badge.svg)](https://github.com/byafnan/nand-only-club/actions/workflows/tests.yml)

A small browser puzzle about universal gates. You get one kind of gate (NAND, or NOR in the last level) and have to wire it into NOT, AND, OR, XOR and a half adder. It is plain HTML, CSS and JavaScript modules: no build step, no libraries, nothing loaded from a CDN.

**Play it:** https://byafnan.github.io/nand-only-club/

![The half adder level solved in five NAND gates, with every truth table row marked as a match](docs/screenshot.png)

## How to play

Serve the folder with any static server and open it. ES modules do not load from `file://`, so double-clicking `index.html` will not work.

```
python -m http.server 8000
```

Then open <http://localhost:8000>.

- Pick a level at the top. Each one has fixed input pins on the left, output pins on the right, a target truth table and a par.
- **Add a gate** with the palette button. The palette only offers the gate that level allows.
- **Move a gate** by dragging it. With the keyboard, Tab to a gate and use the arrow keys (Shift moves further). Delete removes it.
- **Draw a wire**: click an output port (the filled dot on the right of a gate or input pin), then an input port (the hollow dot). An input takes one wire. An output can feed as many inputs as you like. Escape cancels.
- **Remove a wire** by clicking it.
- **Keyboard wiring**: the "Wire by keyboard" panel has From and To lists and a Connect button, plus lists of wires and gates with Remove buttons.

The truth table updates as you build. Each row says `✓ match`, `✗ wrong` or `– open` (an output is not wired yet), and is tinted green, red or grey to match. If the wiring has a loop, the table shows a message naming the gates in the loop instead of evaluating.

### Gate golf

The score box shows how many gates you are using next to par. Par is the known minimum:

| Level | Par |
| --- | --- |
| NOT from NAND | 1 |
| AND from NAND | 2 |
| OR from NAND | 3 |
| XOR from NAND | 4 |
| Half adder (SUM and CARRY) from NAND | 5 |
| OR from NOR | 2 |

Solved levels get a tick and your best count in the level list. That record lives in memory only, so a reload starts fresh.

## How it works

### Why NAND is universal

Any truth table can be written using only AND, OR and NOT. So if NAND alone can make those three, it can make anything. It can:

```
NOT A   = A NAND A
A AND B = NOT (A NAND B)            = (A NAND B) NAND (A NAND B)
A OR B  = (NOT A) NAND (NOT B)      = (A NAND A) NAND (B NAND B)
```

The OR line is De Morgan's law: NOT (X AND Y) = (NOT X) OR (NOT Y). Feed it inverted inputs and the NANDs become an OR.

XOR has a shorter build than "AND/OR/NOT, then translate", because one NAND can be shared:

```
N       = A NAND B
A XOR B = (A NAND N) NAND (B NAND N)
```

That is 4 gates. A half adder adds two bits: SUM = A XOR B and CARRY = A AND B. CARRY is just NOT N, so reusing N gives 5 gates in total instead of 4 + 2.

NOR is universal for the same reason with AND and OR swapped:

```
NOT A  = A NOR A
A OR B = NOT (A NOR B) = (A NOR B) NOR (A NOR B)
```

### The code

- `js/circuit.js` is the pure model. A netlist is a list of gates and a list of wires, where each wire goes from a source (an input pin or a gate's output) to a sink (a gate input or an output pin). `evaluate(netlist, inputs)` first looks for a loop with a depth-first search, then works out each output by recursively evaluating the gates feeding it. An unwired input makes that path `null`. `truthTable` runs every input combination and `matches` compares the result with the target, row by row.
- `js/levels.js` holds the six levels: pins, allowed gate, target and par.
- `js/ui.js` draws the board as SVG and handles clicks, drags and the keyboard panel. Every change rebuilds the netlist and re-runs the truth table.
- `css/style.css` is the graph paper look. Pencil strokes come from an SVG `feTurbulence` and `feDisplacementMap` filter on the lines, so there are no images.

## Testing

The test cases live in `tests/cases.js` and run two ways.

In CI (and anywhere Node 20 or newer is installed):

```
node --test
```

In a browser, serve the folder as above and open `tests.html`. It runs the same cases and lists each one as pass or fail.

What is covered:

- a single NAND and a single NOR against their truth tables
- a reference solution for every level (in `tests/solutions.js`, kept out of the game) reaches the target with exactly par gates and nothing left unwired
- a hand-checked row: the XOR solution with A = 1, B = 0 gives G1 = 1, G2 = 0, G3 = 1, Y = 1
- loop detection, including a gate wired into itself, and that fan-out alone is not a loop
- unwired gate inputs and output pins are reported and leave the output as `null`
- one wire per input port

## Limitations

- Progress is kept in memory only. Reloading clears the boards and the solved marks.
- An unwired gate input makes that gate's output unknown, even when the other input would decide it on its own (a NAND with a 0 is always 1). Wire every input and this never matters.
- The par check counts gates. It does not prove your circuit is minimal, only how it compares with the known minimum.
- The board is a fixed 720 by 400 drawing. On narrow screens it scrolls sideways rather than shrinking.
- Gates have exactly two inputs. There are no wider gates, no constants (0 or 1) and no sequential parts such as latches.

## License

© Afnan Amirruddin. All rights reserved. Shared for viewing and learning.
