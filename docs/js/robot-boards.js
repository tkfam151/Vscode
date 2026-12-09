// 🔌 Send a robot program to a micro:bit or Raspberry Pi Pico robot car.
// The same `from vex import *` program runs there: a small vex.py goes on the
// board next to main.py and turns drivetrain.drive_for(...) and friends into
// the two wheel motors of the car. Distances and turns are timed, so each car
// is calibrated once (how far it goes in a second, how far it turns).

export const BOARDS = [
  ['vex', 'VEX robot (VEXcode)'],
  ['microbit', 'micro:bit robot car'],
  ['maqueen', 'micro:bit Maqueen car'],
  ['pico', 'Pico robot car'],
];

export const DEFAULT_CAR = { pins: { microbit: '13,14,15,16', pico: '8,9,10,11' }, speed: 300, turn: 180 };

/** The board's settings, kept tidy: four motor pins, mm per second and degrees per second at full speed. */
export function cleanCar(c = {}) {
  const pins = { ...DEFAULT_CAR.pins };
  for (const k of ['microbit', 'pico']) {
    const v = String(c.pins?.[k] ?? '').trim();
    if (/^\d{1,2}(\s*,\s*\d{1,2}){3}$/.test(v)) pins[k] = v.replace(/\s+/g, '');
  }
  const num = (v, lo, hi, d) => (Number.isFinite(+v) && +v >= lo && +v <= hi ? +v : d);
  return { pins, speed: num(c.speed, 20, 3000, DEFAULT_CAR.speed), turn: num(c.turn, 10, 2000, DEFAULT_CAR.turn) };
}

/** vex.py for the board: the parts of VEX Python that a two-motor car can do. */
export function vexForBoard(board, car) {
  car = cleanCar(car);
  const pins = board === 'pico' ? car.pins.pico : board === 'microbit' ? car.pins.microbit : '';
  return `# vex.py for a ${board === 'pico' ? 'Raspberry Pi Pico' : 'micro:bit'} robot car, made by ClassCode.
# It lets a VEX Python program drive two wheel motors. Moves are timed:
# change SPEED and TURN after measuring your car (full speed for 1 second).
BOARD = ${JSON.stringify(board)}
PINS = [${pins}]  # left forward, left back, right forward, right back
SPEED = ${car.speed}  # mm the car drives in 1 second at 100%
TURN = ${car.turn}  # degrees the car turns in 1 second at 100%
try:
    import utime as time
except ImportError:
    import time

MSEC, SECONDS, PERCENT, MM, INCHES, DEGREES, TURNS, RPM = 'msec', 'sec', 'pct', 'mm', 'in', 'deg', 'turns', 'rpm'
FORWARD, REVERSE, LEFT, RIGHT = 1, -1, -1, 1
BRAKE = COAST = HOLD = 'brake'
class Ports:
    pass
for _i in range(1, 22):
    setattr(Ports, 'PORT%d' % _i, _i)
class GearSetting:
    RATIO_36_1 = RATIO_18_1 = RATIO_6_1 = 0
class DirectionType:
    FORWARD, REVERSE = FORWARD, REVERSE
class TurnType:
    LEFT, RIGHT = LEFT, RIGHT
class Color:
    RED, GREEN, BLUE, YELLOW, NONE = 'red', 'green', 'blue', 'yellow', None

# ---- the two wheel motors
if BOARD == 'pico':
    from machine import Pin, PWM
    _pwm = []
    for _p in PINS:
        _o = PWM(Pin(_p))
        _o.freq(1000)
        _pwm.append(_o)
    def _side(i, pct):
        d = int(min(100, abs(pct)) * 655.35)
        _pwm[i * 2].duty_u16(d if pct > 0 else 0)
        _pwm[i * 2 + 1].duty_u16(d if pct < 0 else 0)
elif BOARD == 'maqueen':
    from microbit import i2c
    def _side(i, pct):
        i2c.write(0x10, bytes([i * 2, 0 if pct >= 0 else 1, int(min(100, abs(pct)) * 2.55)]))
else:
    import microbit
    _mpins = [getattr(microbit, 'pin%d' % _p) for _p in PINS]
    def _side(i, pct):
        d = int(min(100, abs(pct)) * 10.23)
        _mpins[i * 2].write_analog(d if pct > 0 else 0)
        _mpins[i * 2 + 1].write_analog(d if pct < 0 else 0)

def _seconds(t, units):
    return t / 1000 if units == MSEC else t
def wait(t, units=SECONDS):
    time.sleep_ms(int(_seconds(t, units) * 1000))

class _Screen:
    def print(self, *a, **k):
        print(*a, end='')
    def next_row(self):
        print()
    def clear_screen(self):
        print()
    def set_cursor(self, *a):
        pass
    def clear_row(self, *a):
        pass
class _ThreeWire:
    a = b = c = d = e = f = g = h = None
class Brain:
    def __init__(self):
        self.screen = _Screen()
        self.three_wire_port = _ThreeWire()
        self.timer = Timer()
    def play_sound(self, *a):
        pass
class Timer:
    def __init__(self):
        self._t = time.ticks_ms()
    def time(self, units=MSEC):
        ms = time.ticks_diff(time.ticks_ms(), self._t)
        return ms if units == MSEC else ms / 1000
    def clear(self):
        self._t = time.ticks_ms()
    reset = clear

class Motor:
    """A wheel motor once a drivetrain uses it; any other motor (arm, claw) does nothing on a car."""
    def __init__(self, port=None, *a):
        self._side = None
        self._rev = any(x is True for x in a)
        self._vel = 50
    def set_velocity(self, v, units=PERCENT):
        self._vel = v
    def spin(self, direction=FORWARD, velocity=None, units=PERCENT):
        if self._side is not None:
            _side(self._side, direction * (self._vel if velocity is None else velocity))
    def stop(self, *a):
        if self._side is not None:
            _side(self._side, 0)
    def spin_for(self, direction, amount, units=DEGREES, *a, **k):
        pass
    def spin_to_position(self, *a, **k):
        pass
    def set_stopping(self, *a):
        pass
    def set_max_torque(self, *a):
        pass
    def position(self, *a):
        return 0
    def is_spinning(self):
        return False
MotorGroup = Motor

class SmartDrive:
    def __init__(self, left=None, right=None, *a):
        if isinstance(left, Motor):
            left._side = 0
        if isinstance(right, Motor):
            right._side = 1
        self._v, self._tv, self._heading = 50, 50, 0
    def set_drive_velocity(self, v, units=PERCENT):
        self._v = v
    def set_turn_velocity(self, v, units=PERCENT):
        self._tv = v
    set_velocity = set_drive_velocity
    def set_stopping(self, *a):
        pass
    def set_timeout(self, *a):
        pass
    def set_heading(self, h, *a):
        self._heading = h
    def heading(self, *a):
        return self._heading % 360
    def drive(self, direction=FORWARD, velocity=None, units=PERCENT):
        v = direction * (self._v if velocity is None else velocity)
        _side(0, v)
        _side(1, v)
    def turn(self, direction=RIGHT, velocity=None, units=PERCENT):
        v = direction * (self._tv if velocity is None else velocity)
        _side(0, v)
        _side(1, -v)
    def stop(self, *a):
        _side(0, 0)
        _side(1, 0)
    def drive_for(self, direction, distance, units=MM, velocity=None, *a, **k):
        mm = distance * 25.4 if units == INCHES else distance
        v = max(5, self._v if velocity is None else velocity)
        self.drive(direction, v)
        time.sleep_ms(int(abs(mm) / (SPEED * v / 100) * 1000))
        self.stop()
    def turn_for(self, direction, angle, units=DEGREES, velocity=None, *a, **k):
        v = max(5, self._tv if velocity is None else velocity)
        self.turn(direction, v)
        time.sleep_ms(int(abs(angle) / (TURN * v / 100) * 1000))
        self.stop()
        self._heading += direction * angle
    def turn_to_heading(self, h, *a, **k):
        d = (h - self._heading + 540) % 360 - 180
        self.turn_for(RIGHT if d > 0 else LEFT, abs(d))
DriveTrain = SmartDrive

class _Sensor:
    """Sensors the car hasn't got: they answer as if nothing is there."""
    def __init__(self, *a):
        pass
    def object_distance(self, *a):
        return 9999
    def is_object_detected(self):
        return False
    def pressing(self):
        return False
    def pressed(self, callback):
        pass
    def color(self):
        return Color.NONE
    def is_near_object(self):
        return False
    def brightness(self, *a):
        return 0
    def heading(self, *a):
        return 0
    def rotation(self, *a):
        return 0
    def calibrate(self):
        pass
    def is_calibrating(self):
        return False
    def set_heading(self, *a):
        pass
    def set_light(self, *a):
        pass
Distance = Bumper = Optical = Inertial = TouchLED = Sonar = Gyro = _Sensor

class _Axis:
    def position(self):
        return 0
    def changed(self, cb):
        pass
class _Button:
    def pressing(self):
        return False
    def pressed(self, cb):
        pass
    released = pressed
class Controller:
    def __init__(self, *a):
        for n in ('axis1', 'axis2', 'axis3', 'axis4', 'axisA', 'axisB', 'axisC', 'axisD'):
            setattr(self, n, _Axis())
        for n in ('buttonA', 'buttonB', 'buttonX', 'buttonY', 'buttonL1', 'buttonL2', 'buttonR1', 'buttonR2', 'buttonUp', 'buttonDown', 'buttonLeft', 'buttonRight', 'buttonEUp', 'buttonEDown', 'buttonFUp', 'buttonFDown', 'buttonLUp', 'buttonLDown', 'buttonRUp', 'buttonRDown'):
            setattr(self, n, _Button())
        self.screen = _Screen()
    def rumble(self, *a):
        pass

class Thread:
    def __init__(self, fn):
        fn()
`;
}

/** The two files for the board: the program as main.py, and vex.py. */
export function boardFiles(board, car, code) {
  return [
    { name: 'vex.py', content: vexForBoard(board, car) },
    { name: 'main.py', content: code },
  ];
}
