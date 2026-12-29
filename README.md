**English** | [العربية](README.ar.md)

# Electronics Lab

A 3D browser game that teaches electronics and programming on a 5-volt board, from the first LED to a fan with a transistor. English and Arabic.

**[Play it in your browser](https://bouazizfortas95.github.io/electronics-lab/)**

Everything in the game runs on 5 volts from a USB socket. It does not teach work on mains electricity.

## Screenshots

![The bench with a running traffic light](docs/screenshots/home.jpg)

| | |
| --- | --- |
| ![Program, meter and light slider](docs/screenshots/program.jpg) A night light: program, meter and moving current | ![An overloaded LED](docs/screenshots/overload.jpg) An LED without a resistor, and why it failed |
| ![A repair with its test](docs/screenshots/repair.jpg) A repair: the customer's words and what must work | ![The resistor calculator](docs/screenshots/academy.jpg) Resistor calculator |

<img src="docs/screenshots/mobile.jpg" width="280" alt="Phone layout"> <img src="docs/screenshots/ar/mobile.jpg" width="280" alt="Phone layout in Arabic">

## What you can do

| Mode | Content |
| --- | --- |
| Learning ladder | 6 tiers for a class, from a first look at a circuit to the exam |
| Missions | 10 guided circuits: LED, button, blink, reading an input, traffic light, dimmer, night light, heat alarm, servo barrier, fan |
| Repairs | 10 faults in the wiring, the parts or the program, such as a reversed LED, an input that nothing holds, or a missing diode |
| Exam | 3 customers with a list of needs, a target time and a grade |
| Free lab | Build anything. The bench is saved in your browser |
| Academy | 12 short topics and a resistor calculator |

Programs are made of blocks. A second tab shows the same program as Arduino code.

Wires can be placed with the mouse, by touch, or from a list with the keyboard.

## Learning ladder

![The learning ladder](docs/screenshots/ladder.jpg)

Six tiers lead from a first look at a finished circuit to the exam. Each one adds a single new idea.

| Tier | Name | What is new |
| --- | --- | --- |
| 0 | A first look | Find the LED, the resistor and the button, then explain why the LED goes dark |
| 1 | Build your first lamp | Rails, wires, the right resistor, and a button in the loop |
| 2 | The first program | Pins, switching, waiting, and a traffic light |
| 3 | The board decides | The "if" block, an input that nothing holds, and a light sensor |
| 4 | Repair clinic | Three circuits with one fault each, with the check ladder as a guide |
| 5 | The full game | PWM, servo and transistor, the other faults, and the exam with full scoring |

- Every tier can be opened directly, so a teacher can start a class at any rung.
- In tiers 0 to 3 refused changes are only explained. They take no points and there is no timer.
- A short card introduces each new part or block: what it does, where it is, and a common mistake.
- "Show all parts and blocks" opens everything at any time.
- The check ladder asks four questions in a fixed order: voltage, loop, amount, time. The first "no" shows where to look.

The original modes (missions, repairs, exam, free lab) are still in the menu.

## Run

    npm install
    npm run dev        # development server
    npm run build      # production files in dist/
    npm run preview    # serve the production build
    npm test           # circuit, program, mission, ladder, repair and translation tests

The production build must be opened through a web server, not as a local file.

## What is simulated

The game works out the voltage at every point and the current through every wire and part. The moving dots, the brightness of the LEDs and the meter all show these values.

Modelled: resistors, LEDs, a button, a knob, light and temperature sensors, a buzzer, a servo, a transistor, a diode, a motor, PWM, pull-up resistors, inputs that nothing holds, and the limits of an LED (30 mA), a pin (40 mA) and the USB socket (500 mA).

Simplified:

- The board has its own layout. It is similar to an Arduino Uno but has fewer pins.
- Each block takes 0.1 ms. A real board is faster.
- The push button has two legs. Most real ones have four.
- A motor without its diode destroys the transistor the first time it stops. A real transistor may last longer.
- An LED the wrong way round only stays dark. Heat, noise and tolerances are left out.
- On a real Uno, the Servo library turns off PWM on pins 9 and 10. The game does not show this.
- The Arduino code is generated from the blocks. It has not been compiled or run on a real board.

## Structure

| Folder | Purpose |
| --- | --- |
| `src/engine` | Pure logic. `bench.ts` (parts, wires, actions), `solve.ts` (voltages and currents), `sim.ts` (runs the program in time), `blocks.ts` (editing blocks, Arduino code), `goals.ts` (mission steps and tests), `tiers.ts` (the learning ladder: what each tier shows, asks and starts), `content.ts` (missions, faults, exams), `score.ts` |
| `src/scene` | 3D board, breadboard, parts, wires, camera |
| `src/ui` | Menus, parts panel, block editor, meter, academy. `Tiers.tsx` holds the learning ladder and its introduction cards |
| `src/i18n` | All text, `en.ts` and `ar.ts`. The texts of the ladder are in `ladder.en.ts` and `ladder.ar.ts` |
| `src/store` | `game.ts` (game state, saved in the browser), `save.ts` (reads older saves with safe defaults) |
| `src/audio` | Synthesised sounds |

`apply(bench, action)` never changes its input. The game, the "Show me" button and the tests all use it.

## Adding a fault

Add an entry to `FAULTS` in `src/engine/content.ts`: `make` breaks a working circuit, `checks` lists what must work again and `cure` is the repair. Then add its text to `en.ts` and `ar.ts`. The tests check that the circuit fails before the cure and passes after it.

## License

[MIT](LICENSE)
