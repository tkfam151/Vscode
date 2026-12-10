// The practice robot: a Python module named `vex` with the same names as
// VEXcode's Python (V5 and IQ), that drives a robot on a field drawn next to
// the code instead of a real one. Loaded into Pyodide by py-worker.js.
//
// The robot sends what it does to the page with ccRobot(json):
//   { t: 'start', field, kit, x, y, h, size }   a new run (positions in mm, heading in degrees, 0 = up)
//   { t: 'pose', x, y, h, bump }                where the robot is now
//   { t: 'screen', lines }                      the Brain's screen
//   { t: 'motor', name, pos }                   an arm or claw motor turned (degrees)
//   { t: 'sound', name }
// Keyboard state for the controller comes from ccSimKeys() (a JSON list of pressed keys).

export const VEX_SIM = String.raw`
import json as _json, math as _math
from js import ccRobot as _ccRobot, ccSimNow as _ccNow, ccSimSleep as _ccSleep, ccSimKeys as _ccKeys, ccSimConfig as _ccConfig
from pyodide.ffi import run_sync as _run_sync, can_run_sync as _can_run_sync

class _Enum:
    def __init__(self, name, value=0):
        self.name = name
        self.value = value
    def __repr__(self):
        return self.name
    def __eq__(self, other):
        return isinstance(other, _Enum) and other.name == self.name
    def __hash__(self):
        return hash(self.name)

def _group(cls_name, *names):
    return type(cls_name, (), {n: _Enum(n, i) for i, n in enumerate(names)})

DirectionType = _group('DirectionType', 'FORWARD', 'REVERSE', 'UNDEFINED')
TurnType = _group('TurnType', 'LEFT', 'RIGHT', 'UNDEFINED')
DistanceUnits = _group('DistanceUnits', 'MM', 'INCHES', 'CM')
RotationUnits = _group('RotationUnits', 'DEG', 'REV', 'RAW')
VelocityUnits = _group('VelocityUnits', 'PERCENT', 'RPM', 'DPS')
TimeUnits = _group('TimeUnits', 'SECONDS', 'MSEC')
PercentUnits = _group('PercentUnits', 'PERCENT')
BrakeType = _group('BrakeType', 'COAST', 'BRAKE', 'HOLD')
GearSetting = _group('GearSetting', 'RATIO_36_1', 'RATIO_18_1', 'RATIO_6_1')
FontType = _group('FontType', 'MONO12', 'MONO15', 'MONO20', 'MONO30', 'MONO40', 'MONO60', 'PROP20', 'PROP30', 'PROP40', 'PROP60')
SoundType = _group('SoundType', 'POWER_DOWN', 'POWER_UP', 'DOOR_CLOSE', 'DOOR_OPEN', 'FILLUP', 'HEADLIGHTS_ON', 'HEADLIGHTS_OFF', 'SIREN', 'TADA', 'WRONG_WAY', 'WRONG_WAY_SLOW', 'ALARM', 'ALARM2', 'RATCHET', 'RATCHET2', 'CAR', 'TOLLBOOTH')
FORWARD, REVERSE = DirectionType.FORWARD, DirectionType.REVERSE
LEFT, RIGHT = TurnType.LEFT, TurnType.RIGHT
MM, INCHES, CM = DistanceUnits.MM, DistanceUnits.INCHES, DistanceUnits.CM
DEGREES, TURNS, RAW = RotationUnits.DEG, RotationUnits.REV, RotationUnits.RAW
PERCENT, RPM, DPS = VelocityUnits.PERCENT, VelocityUnits.RPM, VelocityUnits.DPS
SECONDS, MSEC = TimeUnits.SECONDS, TimeUnits.MSEC
COAST, BRAKE, HOLD = BrakeType.COAST, BrakeType.BRAKE, BrakeType.HOLD
XAXIS, YAXIS, ZAXIS = _Enum('XAXIS'), _Enum('YAXIS'), _Enum('ZAXIS')

class Color:
    def __init__(self, name='NONE', hex_value=None):
        self.name = name
    def __repr__(self):
        return 'Color.' + self.name
    def __eq__(self, other):
        return isinstance(other, Color) and other.name == self.name
    def __hash__(self):
        return hash(self.name)
for _c in ('NONE', 'RED', 'GREEN', 'BLUE', 'YELLOW', 'ORANGE', 'PURPLE', 'WHITE', 'BLACK', 'CYAN', 'TRANSPARENT'):
    setattr(Color, _c, Color(_c))

class _Port:
    def __init__(self, n):
        self.n = n
    def __repr__(self):
        return 'PORT%d' % self.n
Ports = type('Ports', (), {'PORT%d' % i: _Port(i) for i in range(1, 23)})

def _to_mm(v, units):
    if units == INCHES:
        return v * 25.4
    if units == CM:
        return v * 10
    return v

def _from_mm(v, units):
    if units == INCHES:
        return v / 25.4
    if units == CM:
        return v / 10
    return v

def _to_seconds(v, units):
    return v / 1000 if units == MSEC else v

# ------------------------------------------------------------------ the field --
_cfg = _json.loads(_ccConfig or '{}')
_kit = 'IQ' if _cfg.get('kit') == 'IQ' else 'V5'
_FIELD = 2440  # mm: 4 x 4 foam tiles
_SIZE = 260 if _kit == 'IQ' else 330
_RADIUS = _SIZE / 2
_MAX_SPEED = 420.0 if _kit == 'IQ' else 800.0  # mm/s at 100%
_TRACK = 173.0 if _kit == 'IQ' else 295.0
# the robot the student built (🔧 Build): speed, size and which sensors it has
_build = _cfg.get('build') or {}
def _num(key, lo, hi, default):
    try:
        return max(lo, min(hi, float(_build.get(key, default))))
    except (TypeError, ValueError):
        return default
_SIZE = _num('size', 150, 450, _SIZE)
_RADIUS = _SIZE / 2
_MAX_SPEED = _num('speed', 100, 2000, _MAX_SPEED)
_TRACK = _num('track', 100, 400, _TRACK)
_PARTS = set(_build['parts']) if isinstance(_build.get('parts'), list) else {'distance', 'bumper', 'optical', 'inertial', 'arm', 'claw'}
_PART_NAMES = {'distance': 'a Distance Sensor', 'bumper': 'a Bumper Switch', 'optical': 'an Optical Sensor', 'inertial': 'an Inertial Sensor'}
def _need(part):
    if part not in _PARTS:
        raise RuntimeError("Your robot doesn't have " + _PART_NAMES[part] + ". Click 🔧 Build to add one, then run your program again.")
_FIELDS = {
    'empty': {'walls': [], 'zones': []},
    'obstacles': {'walls': [[500, 600, 300, 300], [1500, 400, 400, 200], [1100, 1300, 250, 500], [300, 1500, 450, 200]], 'zones': []},
    'zones': {'walls': [], 'zones': [[200, 200, 500, 500, 'RED'], [1740, 200, 500, 500, 'BLUE'], [200, 1740, 500, 500, 'GREEN'], [1740, 1740, 500, 500, 'YELLOW']]},
    'line': {'walls': [], 'zones': [[400, 400, 1640, 50, 'LINE'], [400, 1990, 1640, 50, 'LINE'], [400, 400, 50, 1640, 'LINE'], [1990, 400, 50, 1640, 'LINE']]},
    'maze': {'walls': [[600, 0, 60, 1500], [1220, 940, 60, 1500], [1840, 0, 60, 1500]], 'zones': [[2000, 200, 380, 380, 'GREEN']]},
}
_field = _FIELDS.get(_cfg.get('field'), _FIELDS['empty'])
# 🗺 a map the student made: walls and zones in mm, and where the robot starts
_map = _cfg.get('map') if isinstance(_cfg.get('map'), dict) else None
if _map:
    _field = {'walls': [list(w)[:4] for w in (_map.get('walls') or [])][:200], 'zones': [list(z)[:5] for z in (_map.get('zones') or [])][:200]}

class _Bot:
    pass
_bot = _Bot()

def _start_pose():
    if _map and isinstance(_map.get('start'), list) and len(_map['start']) == 3:
        return float(_map['start'][0]), float(_map['start'][1]), float(_map['start'][2])
    if _cfg.get('field') == 'line':
        return 425.0, 1800.0, 0.0
    if _cfg.get('field') == 'maze':
        return 300.0, 2100.0, 0.0
    return _FIELD / 2, _FIELD - 400.0, 0.0

_bot.x, _bot.y, _bot.h = _start_pose()
_bot.rotation = 0.0
_bot.left = 0.0   # wheel speeds, mm/s
_bot.right = 0.0
_bot.until = None
_bot.bump = False
_real = _can_run_sync()
_virtual = [0.0]
_t0 = _ccNow() / 1000
_bot.last = 0.0
_last_yield = [0.0]
_last_emit = [-1.0]

def _now():
    return (_ccNow() / 1000 - _t0) if _real else _virtual[0]

def _emit(kind, **kw):
    kw['t'] = kind
    kw['ts'] = round(_now() * 1000)
    _ccRobot(_json.dumps(kw))

def _blocked(x, y):
    r = _RADIUS - 8
    if x < r or y < r or x > _FIELD - r or y > _FIELD - r:
        return True
    for wx, wy, ww, wh in _field['walls']:
        cx = min(max(x, wx), wx + ww)
        cy = min(max(y, wy), wy + wh)
        if (x - cx) ** 2 + (y - cy) ** 2 < r * r:
            return True
    return False

def _ray(x, y, heading, limit=2000.0):
    """Distance from (x, y) along heading to the first wall or the field edge."""
    dx, dy = _math.sin(_math.radians(heading)), -_math.cos(_math.radians(heading))
    step, d = 5.0, 0.0
    while d < limit:
        px, py = x + dx * d, y + dy * d
        if px < 0 or py < 0 or px > _FIELD or py > _FIELD:
            return d
        for wx, wy, ww, wh in _field['walls']:
            if wx <= px <= wx + ww and wy <= py <= wy + wh:
                return d
        d += step
    return limit

def _integrate(dt):
    v = (_bot.left + _bot.right) / 2
    w = _math.degrees((_bot.left - _bot.right) / _TRACK)
    steps = max(1, int(dt / 0.01))
    for _ in range(steps):
        s = dt / steps
        nh = _bot.h + w * s
        nx = _bot.x + _math.sin(_math.radians(nh)) * v * s
        ny = _bot.y - _math.cos(_math.radians(nh)) * v * s
        _bot.rotation += w * s
        _bot.h = nh % 360
        if v and _blocked(nx, ny):
            _bot.bump = True
        else:
            if v:
                _bot.bump = False
            _bot.x, _bot.y = nx, ny

def _advance(force=False):
    now = _now()
    if _bot.until is not None and now >= _bot.until:
        _integrate(max(0.0, _bot.until - _bot.last))
        _bot.left = _bot.right = 0.0
        _bot.until = None
        _bot.last = now
    else:
        _integrate(max(0.0, now - _bot.last))
        _bot.last = now
    if force or now - _last_emit[0] >= 0.03:
        _last_emit[0] = now
        _emit('pose', x=round(_bot.x, 1), y=round(_bot.y, 1), h=round(_bot.h, 1), bump=_bot.bump, d=round(max(0.0, _ray(_bot.x, _bot.y, _bot.h) - _RADIUS)) if 'distance' in _PARTS else None)
    # let the page update (and the keyboard reach the controller) during busy loops
    if _real and now - _last_yield[0] > 0.02:
        _last_yield[0] = now
        _run_sync(_ccSleep(1))
        _check_events()

def wait(time, units=SECONDS):
    seconds = max(0.0, _to_seconds(time, units))
    if not _real:
        _virtual[0] += seconds
        _advance(True)
        return
    end = _now() + seconds
    while True:
        left = end - _now()
        if left <= 0:
            break
        _run_sync(_ccSleep(min(30, left * 1000)))
        _advance()
        _check_events()
    _advance(True)

def _wait_until_done():
    while _bot.until is not None:
        left = _bot.until - _now()
        wait(max(0.0, min(left, 0.03)) or 0.001)

# ------------------------------------------------------------- brain & screen --
class _Screen:
    def __init__(self):
        self.rows = 12 if _kit == 'V5' else 5
        self.lines = ['']
        self.cursor = 0
    def _send(self):
        _emit('screen', lines=self.lines[-self.rows:])
    def print(self, *args, sep=' ', precision=2):
        text = sep.join(('%.*f' % (precision, a)) if isinstance(a, float) else str(a) for a in args)
        while len(self.lines) <= self.cursor:
            self.lines.append('')
        self.lines[self.cursor] += text
        self._send()
    def next_row(self):
        self.cursor += 1
        while len(self.lines) <= self.cursor:
            self.lines.append('')
        self._send()
    new_line = next_row
    def set_cursor(self, row, col=1):
        self.cursor = max(0, int(row) - 1)
        while len(self.lines) <= self.cursor:
            self.lines.append('')
        self.lines[self.cursor] = self.lines[self.cursor][: max(0, int(col) - 1)].ljust(max(0, int(col) - 1))
    def clear_screen(self, color=None):
        self.lines = ['']
        self.cursor = 0
        self._send()
    def clear_row(self, row=None, color=None):
        r = self.cursor if row is None else int(row) - 1
        if 0 <= r < len(self.lines):
            self.lines[r] = ''
        self._send()
    def print_at(self, *args, x=0, y=0, sep='', opaque=True):
        self.set_cursor(max(1, int(y // 20) + 1), max(1, int(x // 10) + 1))
        self.print(*args, sep=sep)
    def row(self):
        return self.cursor + 1
    def column(self):
        return len(self.lines[self.cursor]) + 1 if self.cursor < len(self.lines) else 1
    def set_font(self, *a, **k): pass
    def set_pen_color(self, *a, **k): pass
    def set_pen_width(self, *a, **k): pass
    def set_fill_color(self, *a, **k): pass
    def draw_pixel(self, *a, **k): pass
    def draw_line(self, *a, **k): pass
    def draw_rectangle(self, *a, **k): pass
    def draw_circle(self, *a, **k): pass
    def render(self, *a, **k): return True

class _Timer:
    def __init__(self):
        self.start = _now()
    def time(self, units=MSEC):
        t = _now() - self.start
        return t if units == SECONDS else t * 1000
    def value(self):
        return _now() - self.start
    def clear(self):
        self.start = _now()
    reset = clear

class _Battery:
    def capacity(self, *a): return 100
    def voltage(self, *a): return 12.8 if _kit == 'V5' else 7.2
    def current(self, *a): return 0.5

class _ThreeWire:
    def __getattr__(self, name):
        return name

class Brain:
    def __init__(self):
        self.screen = _Screen()
        self.timer = _Timer()
        self.battery = _Battery()
        self.three_wire_port = _ThreeWire()
        self.buttonCheck = _Button('check')
        self.buttonLeft = _Button('left')
        self.buttonRight = _Button('right')
    def play_sound(self, sound=None, *a):
        _emit('sound', name=str(sound or 'TADA'))
    def play_note(self, *a, **k):
        _emit('sound', name='note')
    def program_stop(self):
        raise SystemExit(0)

# ------------------------------------------------------------------- motors --
class Motor:
    def __init__(self, port=None, *args):
        self.port = port
        self.reversed = any(a is True for a in args)
        self._vel = 50.0
        self._pos = 0.0
        self._spin = 0.0
        self._since = _now()
        self._until = None
        self._side = None
        self._name = ('Motor port %d' % port.n) if hasattr(port, 'n') else 'Motor'
    def _rate(self):
        return self._vel / 100 * 600  # degrees a second at 100%
    def _update(self):
        now = _now()
        end = min(now, self._until) if self._until is not None else now
        if self._spin:
            self._pos += self._spin * max(0.0, end - self._since)
        self._since = now
        if self._until is not None and now >= self._until:
            self._spin = 0.0
            self._until = None
        if self._side is None:
            _emit('motor', name=self._name, pos=round(self._pos, 1))
    def _wheel(self, sign):
        speed = sign * self._vel / 100 * _MAX_SPEED
        if self._side == 'L':
            _bot.left = speed
        else:
            _bot.right = speed
        _bot.until = None
    def set_velocity(self, value, units=PERCENT):
        self._update()
        self._vel = max(-100.0, min(100.0, value if units == PERCENT else value / 2))
    def set_stopping(self, *a): pass
    def set_max_torque(self, *a): pass
    def set_timeout(self, *a): pass
    def set_position(self, value, units=DEGREES):
        self._update()
        self._pos = value * 360 if units == TURNS else value
    def reset_position(self):
        self.set_position(0)
    def spin(self, direction=FORWARD, velocity=None, units=PERCENT):
        _advance()
        if velocity is not None:
            self.set_velocity(velocity, units)
        sign = -1 if direction == REVERSE else 1
        if self._side:
            self._wheel(sign)
            return
        self._update()
        self._spin = sign * self._rate()
        self._until = None
    def spin_for(self, direction, value, units=DEGREES, velocity=None, units_v=PERCENT, wait=True):
        if isinstance(direction, (int, float)):
            direction, value, units = FORWARD, direction, value if isinstance(value, _Enum) else DEGREES
        if velocity is not None:
            self.set_velocity(velocity, units_v)
        if units in (SECONDS, MSEC):
            seconds = _to_seconds(value, units)
            degrees = self._rate() * seconds
        else:
            degrees = abs(value * 360 if units == TURNS else value)
            seconds = degrees / max(1.0, abs(self._rate()))
        sign = (-1 if direction == REVERSE else 1) * (1 if value >= 0 else -1)
        if self._side:
            self._wheel(sign)
            _bot.until = _now() + seconds
            if wait:
                _wait_until_done()
            return True
        self._update()
        self._spin = sign * abs(self._rate())
        self._until = _now() + seconds
        if wait:
            self._finish()
        return True
    def spin_to_position(self, value, units=DEGREES, velocity=None, units_v=PERCENT, wait=True):
        self._update()
        target = value * 360 if units == TURNS else value
        delta = target - self._pos
        return self.spin_for(FORWARD, delta, DEGREES, velocity, units_v, wait)
    def _finish(self):
        while self._until is not None:
            wait(min(0.03, max(0.001, self._until - _now())))
            self._update()
    def stop(self, mode=None):
        if self._side:
            _advance()
            if self._side == 'L':
                _bot.left = 0.0
            else:
                _bot.right = 0.0
            return
        self._update()
        self._spin = 0.0
        self._until = None
        self._update()
    def is_done(self):
        self._update()
        return self._until is None
    def is_spinning(self):
        return not self.is_done() and self._spin != 0
    def position(self, units=DEGREES):
        self._update()
        return self._pos / 360 if units == TURNS else self._pos
    def velocity(self, units=PERCENT):
        return self._vel
    def current(self, *a): return 0.2
    def power(self, *a): return 1.0
    def torque(self, *a): return 0.1
    def efficiency(self, *a): return 80
    def temperature(self, *a): return 30
    def installed(self): return True

class MotorGroup(Motor):
    def __init__(self, *motors):
        super().__init__(None)
        self.motors = list(motors)
    def count(self):
        return len(self.motors)

class _Drive:
    def __init__(self, left=None, right=None, *args):
        self._gyro = None
        for m in (left, right):
            pass
        if isinstance(left, Motor):
            left._side = 'L'
        if isinstance(right, Motor):
            right._side = 'R'
        self._drive_vel = 50.0
        self._turn_vel = 50.0
        self._heading_offset = 0.0
        self._timeout = None
    def _speed(self):
        return self._drive_vel / 100 * _MAX_SPEED
    def _turn_speed(self):
        return _math.degrees(2 * (self._turn_vel / 100 * _MAX_SPEED) / _TRACK) / 2
    def set_drive_velocity(self, value, units=PERCENT):
        self._drive_vel = max(0.0, min(100.0, value if units == PERCENT else value / 2))
    def set_turn_velocity(self, value, units=PERCENT):
        self._turn_vel = max(0.0, min(100.0, value if units == PERCENT else value / 2))
    def set_stopping(self, *a): pass
    def set_timeout(self, value, units=SECONDS):
        self._timeout = _to_seconds(value, units)
    def set_gear_ratio(self, *a): pass
    def drive(self, direction=FORWARD, velocity=None, units=PERCENT):
        _advance()
        if velocity is not None:
            self.set_drive_velocity(velocity, units)
        s = self._speed() * (-1 if direction == REVERSE else 1)
        _bot.left = _bot.right = s
        _bot.until = None
    def drive_for(self, direction, distance=None, units=MM, velocity=None, units_v=PERCENT, wait=True):
        if isinstance(direction, (int, float)):
            direction, distance, units = FORWARD, direction, distance if isinstance(distance, _Enum) else MM
        _advance(True)
        if velocity is not None:
            self.set_drive_velocity(velocity, units_v)
        mm = _to_mm(distance, units)
        sign = (-1 if direction == REVERSE else 1) * (1 if mm >= 0 else -1)
        speed = max(1.0, self._speed())
        _bot.left = _bot.right = sign * speed
        _bot.until = _now() + abs(mm) / speed
        if wait:
            _wait_until_done()
        return not _bot.bump
    def turn(self, direction=RIGHT, velocity=None, units=PERCENT):
        _advance()
        if velocity is not None:
            self.set_turn_velocity(velocity, units)
        s = self._turn_vel / 100 * _MAX_SPEED * (-1 if direction == LEFT else 1)
        _bot.left, _bot.right = s, -s
        _bot.until = None
    def turn_for(self, direction, angle=None, units=DEGREES, velocity=None, units_v=PERCENT, wait=True):
        if isinstance(direction, (int, float)):
            direction, angle, units = RIGHT, direction, angle if isinstance(angle, _Enum) else DEGREES
        _advance(True)
        if velocity is not None:
            self.set_turn_velocity(velocity, units_v)
        deg = angle * 360 if units == TURNS else angle
        sign = (-1 if direction == LEFT else 1) * (1 if deg >= 0 else -1)
        s = max(1.0, self._turn_vel / 100 * _MAX_SPEED)
        rate = _math.degrees(2 * s / _TRACK)
        _bot.left, _bot.right = sign * s, -sign * s
        _bot.until = _now() + abs(deg) / rate
        if wait:
            _wait_until_done()
        return True
    def turn_to_heading(self, angle, units=DEGREES, velocity=None, units_v=PERCENT, wait=True):
        _advance()
        delta = (angle - self.heading()) % 360
        if delta > 180:
            delta -= 360
        return self.turn_for(RIGHT if delta >= 0 else LEFT, abs(delta), DEGREES, velocity, units_v, wait)
    def turn_to_rotation(self, angle, units=DEGREES, velocity=None, units_v=PERCENT, wait=True):
        _advance()
        delta = angle - self.rotation()
        return self.turn_for(RIGHT if delta >= 0 else LEFT, abs(delta), DEGREES, velocity, units_v, wait)
    def stop(self, mode=None):
        _advance()
        _bot.left = _bot.right = 0.0
        _bot.until = None
        _advance(True)
    def is_done(self):
        _advance()
        return _bot.until is None
    def is_moving(self):
        _advance()
        return _bot.left != 0 or _bot.right != 0
    def heading(self, units=DEGREES):
        _advance()
        return round((_bot.h - self._heading_offset) % 360, 2)
    def rotation(self, units=DEGREES):
        _advance()
        return round(_bot.rotation, 2)
    def set_heading(self, value, units=DEGREES):
        _advance()
        self._heading_offset = (_bot.h - value) % 360
    def set_rotation(self, value, units=DEGREES):
        _advance()
        _bot.rotation = value
    def velocity(self, units=PERCENT):
        return self._drive_vel
    def current(self, *a): return 0.5
    def power(self, *a): return 2.0
    def torque(self, *a): return 0.2
    def efficiency(self, *a): return 80
    def temperature(self, *a): return 30

class DriveTrain(_Drive):
    pass

class Drivetrain(_Drive):
    pass

class SmartDrive(_Drive):
    def __init__(self, left=None, right=None, gyro=None, *args):
        super().__init__(left, right)
        self._gyro = gyro

# ------------------------------------------------------------------ sensors --
class Inertial:
    def __init__(self, port=None, *a):
        self._offset = 0.0
    def calibrate(self): wait(0.05)
    def is_calibrating(self): return False
    def heading(self, units=DEGREES):
        _advance()
        return round((_bot.h - self._offset) % 360, 2)
    def rotation(self, units=DEGREES):
        _advance()
        return round(_bot.rotation, 2)
    def set_heading(self, value, units=DEGREES):
        _advance()
        self._offset = (_bot.h - value) % 360
    def set_rotation(self, value, units=DEGREES):
        _bot.rotation = value
    def reset_heading(self): self.set_heading(0)
    def reset_rotation(self): self.set_rotation(0)
    def acceleration(self, *a): return 0.0
    def gyro_rate(self, *a): return 0.0
    def orientation(self, *a): return 0.0
    def installed(self): return True
Gyro = Inertial

class Distance:
    def __init__(self, port=None, *a):
        pass
    def _d(self):
        _advance()
        return max(0.0, _ray(_bot.x, _bot.y, _bot.h) - _RADIUS)
    def object_distance(self, units=MM):
        d = self._d()
        return 9999 if d >= 2000 - _RADIUS else round(_from_mm(d, units), 1)
    def is_object_detected(self):
        return self._d() < 1000
    found_object = is_object_detected
    def object_size(self): return 'LARGE'
    def object_velocity(self): return 0.0
    def installed(self): return True

class Sonar(Distance):
    def distance(self, units=MM):
        return self.object_distance(units)

class Bumper:
    def __init__(self, port=None, *a):
        self._callbacks = []
    def pressing(self):
        _advance()
        return bool(_bot.bump) or _ray(_bot.x, _bot.y, _bot.h, 400) - _RADIUS <= 6
    value = pressing
    def pressed(self, callback):
        _listeners.append((self.pressing, callback, [False]))
TouchLED = Bumper

class Optical:
    def __init__(self, port=None, *a):
        pass
    def _zone(self):
        _advance()
        for zx, zy, zw, zh, name in _field['zones']:
            if zx <= _bot.x <= zx + zw and zy <= _bot.y <= zy + zh:
                return name
        return None
    def color(self):
        z = self._zone()
        return getattr(Color, 'BLACK' if z == 'LINE' else z) if z else Color.NONE
    def is_near_object(self):
        return self._zone() not in (None, 'LINE')
    def brightness(self, *a):
        z = self._zone()
        return 5 if z == 'LINE' else 70 if z else 20
    def hue(self):
        return {'RED': 0, 'YELLOW': 60, 'GREEN': 120, 'BLUE': 240}.get(self._zone(), 0)
    def set_light(self, *a): pass
    def set_light_power(self, *a): pass
    def installed(self): return True
ColorSensor = Optical

# 〰 line trackers under the front of the robot. Which 3-wire port it is on says
# where: e = left, f = middle, g = right (any other port: the middle).
_LINE_SIDE = {'e': -1, 'f': 0, 'g': 1}
def _on_line(x, y):
    for zx, zy, zw, zh, name in _field['zones']:
        if name == 'LINE' and zx <= x <= zx + zw and zy <= y <= zy + zh:
            return True
    return False
class Line:
    def __init__(self, port=None, *a):
        self._side = _LINE_SIDE.get(str(port), 0)
    def reflectivity(self, units=PERCENT):
        _advance()
        r = _math.radians(_bot.h)
        fx, fy = _math.sin(r) * _RADIUS * 0.8, -_math.cos(r) * _RADIUS * 0.8
        sx, sy = _math.cos(r) * 45 * self._side, _math.sin(r) * 45 * self._side
        return 5 if _on_line(_bot.x + fx + sx, _bot.y + fy + sy) else 70
    def value(self, *a):
        return round(self.reflectivity() * 40.95)
    def installed(self): return True
LineTracker = Line

# --------------------------------------------------------------- controller --
_KEY_AXES = {
    'axis1': ('ArrowLeft', 'ArrowRight'), 'axis2': ('ArrowDown', 'ArrowUp'), 'axis3': ('ArrowDown', 'ArrowUp'), 'axis4': ('ArrowLeft', 'ArrowRight'),
    'axisA': ('ArrowDown', 'ArrowUp'), 'axisB': ('ArrowLeft', 'ArrowRight'), 'axisC': ('ArrowLeft', 'ArrowRight'), 'axisD': ('ArrowDown', 'ArrowUp'),
}
_KEY_BUTTONS = {
    'buttonA': 'a', 'buttonB': 'b', 'buttonX': 'x', 'buttonY': 'y', 'buttonUp': 'i', 'buttonDown': 'k', 'buttonLeft': 'j', 'buttonRight': 'l',
    'buttonL1': 'q', 'buttonL2': 'e', 'buttonR1': 'o', 'buttonR2': 'p',
    'buttonEUp': 'a', 'buttonEDown': 'b', 'buttonFUp': 'x', 'buttonFDown': 'y', 'buttonLUp': 'q', 'buttonLDown': 'e', 'buttonRUp': 'o', 'buttonRDown': 'p', 'buttonL3': 'z', 'buttonR3': 'm',
}
_listeners = []

def _keys():
    try:
        return set(_json.loads(_ccKeys() or '[]'))
    except Exception:
        return set()

def _check_events():
    for test, callback, state in list(_listeners):
        now = bool(test())
        if now and not state[0]:
            state[0] = True
            callback()
        elif not now:
            state[0] = False

class _Axis:
    def __init__(self, name):
        self.name = name
    def position(self, units=PERCENT):
        k = _keys()
        lo, hi = _KEY_AXES[self.name]
        return (100 if hi in k else 0) - (100 if lo in k else 0)
    value = position
    def changed(self, callback):
        last = [None]
        def test():
            p = self.position()
            changed = last[0] is not None and p != last[0]
            last[0] = p
            return changed
        _listeners.append((test, callback, [False]))

class _Button:
    def __init__(self, key):
        self.key = key
    def pressing(self):
        _advance()
        return self.key in _keys()
    def pressed(self, callback):
        _listeners.append((self.pressing, callback, [False]))
    def released(self, callback):
        _listeners.append((lambda: not self.pressing(), callback, [True]))

class _ControllerScreen:
    def print(self, *args, **k): _emit('controller', text=' '.join(str(a) for a in args))
    def clear_screen(self): pass
    def clear_row(self, *a): pass
    def set_cursor(self, *a): pass
    def next_row(self): pass

class Controller:
    def __init__(self, *a):
        for n in _KEY_AXES:
            setattr(self, n, _Axis(n))
        for n, key in _KEY_BUTTONS.items():
            setattr(self, n, _Button(key))
        self.screen = _ControllerScreen()
    def rumble(self, *a): pass

class Thread:
    """Practice mode runs threads one after the other (a real robot runs them side by side)."""
    def __init__(self, callback, args=()):
        callback(*args)
    def stop(self): pass

class Event:
    def __init__(self, callback=None):
        self._callbacks = [callback] if callback else []
    def __call__(self, callback):
        self._callbacks.append(callback)
    def broadcast(self):
        for c in self._callbacks:
            c()
    broadcast_and_wait = broadcast

class Competition:
    """Practice mode runs the autonomous part, then driver control."""
    def __init__(self, driver_control, autonomous):
        print('Practice competition: autonomous, then driver control.')
        autonomous()
        driver_control()
    def is_enabled(self): return True
    def is_driver_control(self): return True
    def is_autonomous(self): return False
    def is_competition_switch(self): return False
    def is_field_control(self): return False

def sleep(time, units=MSEC):
    wait(time, units)

# --------------------------------------------------------------------- start --
# a sensor the built robot doesn't have: using it explains what's missing
def _guard(cls, part):
    for k, v in list(vars(cls).items()):
        if callable(v) and not k.startswith('_') and k != 'installed':
            def w(*a, _f=v, **kw):
                _need(part)
                return _f(*a, **kw)
            setattr(cls, k, w)
    cls.installed = lambda self: part in _PARTS
for _c, _p in ((Inertial, 'inertial'), (Distance, 'distance'), (Bumper, 'bumper'), (Optical, 'optical')):
    _guard(_c, _p)

_emit('start', field=_cfg.get('field') or 'empty', kit=_kit, x=_bot.x, y=_bot.y, h=_bot.h, size=_SIZE, build={'parts': sorted(_PARTS), 'color': _build.get('color'), 'name': _build.get('name')}, fieldSize=_FIELD, walls=_field['walls'], zones=_field['zones'])
`;
