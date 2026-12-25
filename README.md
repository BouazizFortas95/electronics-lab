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
| Missions | 10 guided circuits: LED, button, blink, reading an input, traffic light, dimmer, night light, heat alarm, servo barrier, fan |
| Repairs | 10 faults in the wiring, the parts or the program, such as a reversed LED, an input that nothing holds, or a missing diode |
| Exam | 3 customers with a list of needs, a target time and a grade |
| Free lab | Build anything. The bench is saved in your browser |
| Academy | 12 short topics and a resistor calculator |

Programs are made of blocks. A second tab shows the same program as Arduino code.

Wires can be placed with the mouse, by touch, or from a list with the keyboard.

## Run

    npm install
    npm run dev        # development server
    npm run build      # production files in dist/
    npm run preview    # serve the production build
    npm test           # circuit, program, mission, repair and translation tests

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
| `src/engine` | Pure logic. `bench.ts` (parts, wires, actions), `solve.ts` (voltages and currents), `sim.ts` (runs the program in time), `blocks.ts` (editing blocks, Arduino code), `goals.ts` (mission steps and tests), `content.ts` (missions, faults, exams), `score.ts` |
| `src/scene` | 3D board, breadboard, parts, wires, camera |
| `src/ui` | Menus, parts panel, block editor, meter, academy |
| `src/i18n` | All text, `en.ts` and `ar.ts` |
| `src/store` | Game state, saved in the browser |
| `src/audio` | Synthesised sounds |

`apply(bench, action)` never changes its input. The game, the "Show me" button and the tests all use it.

## Adding a fault

Add an entry to `FAULTS` in `src/engine/content.ts`: `make` breaks a working circuit, `checks` lists what must work again and `cure` is the repair. Then add its text to `en.ts` and `ar.ts`. The tests check that the circuit fails before the cure and passes after it.

## License

[MIT](LICENSE)
