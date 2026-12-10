// 🟥 micro:bit on screen: `from microbit import *` runs in the browser. The
// 5 × 5 lights, buttons A and B, shake and the touch logo are drawn by the
// page (microbitpanel.js). Like turtle and game, it sends what it does with
// ccRobot(json) and reads button presses with ccUiPoll(). Also `import music`
// (notes through the page's sound) and a do-nothing `import radio`.

export const MICROBIT_SIM = String.raw`
import json as _json
from js import ccRobot as _send, ccSimSleep as _sleep, ccUiPoll as _poll, ccSimNow as _now
from pyodide.ffi import run_sync as _run_sync, can_run_sync as _can_run_sync

_real = _can_run_sync()
_t0 = _now()
_virtual = [0]
_px = [0] * 25
_state = {'dirty': True, 'sent': -1000, 'yield': 0, 'gesture': None, 'gestures': [], 'logo': False}

def running_time():
    return int(_now() - _t0) if _real else _virtual[0]

def _emit(**kw):
    kw['t'] = 'microbit'
    _send(_json.dumps(kw))

def _flush(force=False):
    if _state['dirty'] and (force or running_time() - _state['sent'] >= 30):
        _state['dirty'] = False
        _state['sent'] = running_time()
        _emit(op='frame', px=''.join(str(v) for v in _px))

def _pump():
    """Read button presses from the page, and let the page draw during busy loops."""
    while True:
        raw = _poll()
        if not raw:
            break
        try:
            ev = _json.loads(raw)
        except ValueError:
            continue
        k = ev.get('mb')
        if k in ('a', 'b'):
            b = button_a if k == 'a' else button_b
            if ev.get('down'):
                b._down = True
                b._presses += 1
                b._was = True
            else:
                b._down = False
        elif k == 'logo':
            _state['logo'] = bool(ev.get('down'))
        elif k == 'shake':
            _state['gesture'] = 'shake'
            _state['gestures'].append('shake')
        elif k == 'tilt':
            accelerometer._x = int(ev.get('x', 0))
            accelerometer._y = int(ev.get('y', 0))
            g = 'left' if accelerometer._x < -400 else 'right' if accelerometer._x > 400 else 'up' if accelerometer._y < -400 else 'down' if accelerometer._y > 400 else 'face up'
            if g != _state['gesture']:
                _state['gesture'] = g
                _state['gestures'].append(g)
    _flush()
    if _real and running_time() - _state['yield'] > 20:
        _state['yield'] = running_time()
        _run_sync(_sleep(1))

def sleep(ms):
    _flush(True)
    ms = max(0, int(ms))
    if _real:
        end = running_time() + ms
        while True:
            _pump()
            left = end - running_time()
            if left <= 0:
                break
            _run_sync(_sleep(min(left, 20)))
    else:
        _virtual[0] += ms

def temperature():
    return 22

def panic(n=0):
    display.scroll('Panic ' + str(n))
    raise SystemExit(n)

def reset():
    raise SystemExit(0)

class Image:
    def __init__(self, *args):
        if len(args) == 1 and isinstance(args[0], str):
            rows = [r for r in args[0].split(':') if r != '']
            self._w = max(len(r) for r in rows) if rows else 0
            self._h = len(rows)
            self._p = [[int(c) if c.isdigit() else 0 for c in r.ljust(self._w, '0')] for r in rows]
        else:
            w, h = (args + (5, 5))[:2] if args else (5, 5)
            self._w, self._h = int(w), int(h)
            self._p = [[0] * self._w for _ in range(self._h)]
    def width(self):
        return self._w
    def height(self):
        return self._h
    def get_pixel(self, x, y):
        return self._p[y][x]
    def set_pixel(self, x, y, v):
        self._p[y][x] = max(0, min(9, int(v)))
    def copy(self):
        return Image(str(self))
    def invert(self):
        i = self.copy()
        i._p = [[9 - v for v in r] for r in i._p]
        return i
    def fill(self, v):
        self._p = [[int(v)] * self._w for _ in range(self._h)]
    def _shift(self, dx, dy):
        i = Image(self._w, self._h)
        for y in range(self._h):
            for x in range(self._w):
                sx, sy = x + dx, y + dy
                if 0 <= sx < self._w and 0 <= sy < self._h:
                    i._p[y][x] = self._p[sy][sx]
        return i
    def shift_left(self, n):
        return self._shift(n, 0)
    def shift_right(self, n):
        return self._shift(-n, 0)
    def shift_up(self, n):
        return self._shift(0, n)
    def shift_down(self, n):
        return self._shift(0, -n)
    def __str__(self):
        return ':'.join(''.join(str(v) for v in r) for r in self._p) + ':'
    def __repr__(self):
        return "Image('" + str(self) + "')"
    def __add__(self, other):
        i = self.copy()
        i._p = [[min(9, a + b) for a, b in zip(r1, r2)] for r1, r2 in zip(self._p, other._p)]
        return i

_PICTURES = {
    'HEART': '09090:99999:99999:09990:00900', 'HEART_SMALL': '00000:09090:09990:00900:00000',
    'HAPPY': '00000:09090:00000:90009:09990', 'SMILE': '00000:00000:00000:90009:09990',
    'SAD': '00000:09090:00000:09990:90009', 'CONFUSED': '00000:09090:00000:09090:90909',
    'ANGRY': '90009:09090:00000:99999:90909', 'ASLEEP': '00000:99099:00000:09990:00000',
    'SURPRISED': '09090:00000:00900:09090:00900', 'SILLY': '90009:00000:99999:00909:00999',
    'FABULOUS': '99999:99099:00000:09090:09990', 'MEH': '09090:00000:00090:00900:09000',
    'YES': '00000:00009:00090:90900:09000', 'NO': '90009:09090:00900:09090:90009',
    'TRIANGLE': '00000:00900:09090:99999:00000', 'DIAMOND': '00900:09090:90009:09090:00900',
    'SQUARE': '99999:90009:90009:90009:99999', 'SQUARE_SMALL': '00000:09990:09090:09990:00000',
    'CHESSBOARD': '09090:90909:09090:90909:09090', 'TARGET': '00900:09990:99099:09990:00900',
    'SKULL': '09990:90909:99999:09990:09990', 'UMBRELLA': '09990:99999:00900:90900:09900',
    'SNAKE': '99000:99099:09090:09990:00000', 'RABBIT': '90900:90900:99990:99090:99990',
    'COW': '90009:90009:99999:09990:00900', 'DUCK': '09900:99900:09999:09990:00000',
    'HOUSE': '00900:09990:99999:09990:09090', 'TORTOISE': '00000:09990:99999:09090:00000',
    'BUTTERFLY': '99099:99999:00900:99999:99099', 'GIRAFFE': '99000:09000:09000:09990:09090',
    'GHOST': '99999:90909:99999:99999:90909', 'SWORD': '00900:00900:00900:09990:00900',
    'PACMAN': '09999:99090:99900:99990:09999', 'MUSIC_CROTCHET': '00900:00900:00900:99900:99900',
    'MUSIC_QUAVER': '00900:00990:00909:99900:99900', 'PITCHFORK': '90909:90909:99999:00900:00900',
    'STICKFIGURE': '00900:99999:00900:09090:90009', 'XMAS': '00900:09990:00900:09990:99999',
    'ARROW_N': '00900:09990:90909:00900:00900', 'ARROW_S': '00900:00900:90909:09990:00900',
    'ARROW_E': '00900:00090:99999:00090:00900', 'ARROW_W': '00900:09000:99999:09000:00900',
    'ARROW_NE': '00999:00099:00909:09000:90000', 'ARROW_NW': '99900:99000:90900:00090:00009',
    'ARROW_SE': '90000:09000:00909:00099:00999', 'ARROW_SW': '00009:00090:90900:99000:99900',
}
for _n, _s in _PICTURES.items():
    setattr(Image, _n, Image(_s))
Image.ALL_ARROWS = [getattr(Image, 'ARROW_' + d) for d in ('N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW')]
Image.ALL_CLOCKS = [Image.ARROW_N] * 12

class _Display:
    def __init__(self):
        self._on = True
    def set_pixel(self, x, y, v):
        if not (0 <= x < 5 and 0 <= y < 5):
            raise ValueError('x and y go from 0 to 4')
        _px[y * 5 + x] = max(0, min(9, int(v)))
        _state['dirty'] = True
        _flush()
    def get_pixel(self, x, y):
        return _px[y * 5 + x]
    def clear(self):
        for i in range(25):
            _px[i] = 0
        _state['dirty'] = True
        _flush(True)
    def _image(self, img):
        for y in range(5):
            for x in range(5):
                _px[y * 5 + x] = img._p[y][x] if y < img._h and x < img._w else 0
        _state['dirty'] = True
        _flush(True)
    def show(self, x, delay=400, wait=True, loop=False, clear=False):
        if isinstance(x, Image):
            self._image(x)
            return
        items = list(x) if isinstance(x, (list, tuple)) else None
        while True:
            if items is not None:
                for it in items:
                    self.show(it, delay)
                    sleep(delay)
            else:
                text = str(x)
                if len(text) == 1:
                    for i in range(25):
                        _px[i] = 0
                    _state['dirty'] = False
                    _emit(op='text', text=text)
                else:
                    for ch in text:
                        _emit(op='text', text=ch)
                        sleep(delay)
            if not loop:
                break
        if clear:
            self.clear()
    def scroll(self, text, delay=150, wait=True, loop=False, monospace=False):
        text = str(text)
        while True:
            _emit(op='scroll', text=text, delay=int(delay))
            if wait or loop:
                sleep((len(text) * 6 + 6) * int(delay))
            if not loop:
                break
    def on(self):
        self._on = True
    def off(self):
        self._on = False
    def is_on(self):
        return self._on
    def read_light_level(self):
        return 128
display = _Display()

class _Button:
    def __init__(self):
        self._down = False
        self._presses = 0
        self._was = False
    def is_pressed(self):
        _pump()
        return self._down
    def was_pressed(self):
        _pump()
        w, self._was = self._was, False
        return w
    def get_presses(self):
        _pump()
        n, self._presses = self._presses, 0
        return n
button_a = _Button()
button_b = _Button()

class _Accelerometer:
    _x = 0
    _y = 0
    def get_x(self):
        _pump()
        return self._x
    def get_y(self):
        _pump()
        return self._y
    def get_z(self):
        _pump()
        return -1024
    def get_values(self):
        return (self.get_x(), self.get_y(), self.get_z())
    def current_gesture(self):
        _pump()
        return _state['gesture'] or 'face up'
    def is_gesture(self, name):
        return self.current_gesture() == name
    def was_gesture(self, name):
        _pump()
        if name in _state['gestures']:
            _state['gestures'].clear()
            if _state['gesture'] == 'shake':
                _state['gesture'] = None
            return True
        return False
    def get_gestures(self):
        _pump()
        g = tuple(_state['gestures'])
        _state['gestures'].clear()
        return g
accelerometer = _Accelerometer()

class _Compass:
    def heading(self):
        return 0
    def calibrate(self):
        pass
    def is_calibrated(self):
        return True
compass = _Compass()

class _Pin:
    def __init__(self, logo=False):
        self._logo = logo
        self._v = 0
    def read_digital(self):
        return self._v
    def write_digital(self, v):
        self._v = int(v)
    def read_analog(self):
        return 0
    def write_analog(self, v):
        pass
    def is_touched(self):
        _pump()
        return _state['logo'] if self._logo else False
    def set_touch_mode(self, *a):
        pass
pin0, pin1, pin2, pin3, pin4, pin8, pin12, pin13, pin14, pin15, pin16 = [_Pin() for _ in range(11)]
pin_logo = _Pin(True)

class _Microphone:
    def sound_level(self):
        return 0
    def current_event(self):
        return None
    def was_event(self, *a):
        return False
microphone = _Microphone()

class _Speaker:
    def on(self):
        pass
    def off(self):
        pass
speaker = _Speaker()
`;

export const MUSIC_SIM = String.raw`
import json as _json
from js import ccRobot as _send
import microbit as _mb

_tempo = {'ticks': 4, 'bpm': 120}
_last = {'octave': 4, 'dur': 4}
_NAMES = {'C': -9, 'D': -7, 'E': -5, 'F': -4, 'G': -2, 'A': 0, 'B': 2}

def set_tempo(ticks=4, bpm=120):
    _tempo['ticks'], _tempo['bpm'] = int(ticks), int(bpm)

def get_tempo():
    return (_tempo['ticks'], _tempo['bpm'])

def reset():
    set_tempo()
    _last.update(octave=4, dur=4)

def _tick_ms():
    return 60000 / _tempo['bpm'] / _tempo['ticks']

def _note(n):
    n = n.strip()
    name, _, dur = n.partition(':')
    if dur:
        _last['dur'] = int(dur)
    name = name.upper()
    if not name or name[0] == 'R':
        return None, _last['dur']
    semis = _NAMES.get(name[0], 0)
    rest = name[1:]
    if rest.startswith('#'):
        semis += 1
        rest = rest[1:]
    elif rest.startswith('B'):
        semis -= 1
        rest = rest[1:]
    if rest.isdigit():
        _last['octave'] = int(rest)
    return 440.0 * 2 ** ((semis + 12 * (_last['octave'] - 4)) / 12), _last['dur']

def pitch(frequency, duration=-1, pin=None, wait=True):
    secs = 1.0 if duration < 0 else duration / 1000
    _send(_json.dumps({'t': 'sound', 'op': 'tone', 'f': float(frequency), 's': secs, 'w': 'square', 'v': 0.3}))
    if wait:
        _mb.sleep(int(secs * 1000))

def play(music, pin=None, wait=True, loop=False):
    notes = [music] if isinstance(music, str) else list(music)
    while True:
        for n in notes:
            f, ticks = _note(n)
            ms = ticks * _tick_ms()
            if f:
                _send(_json.dumps({'t': 'sound', 'op': 'tone', 'f': f, 's': ms / 1000 * 0.9, 'w': 'square', 'v': 0.3}))
            _mb.sleep(int(ms))
        if not loop:
            break

def stop(pin=None):
    _send(_json.dumps({'t': 'sound', 'op': 'stop'}))

DADADADUM = ['r4:2', 'g', 'g', 'g', 'eb:8', 'r:2', 'f', 'f', 'f', 'd:8']
ENTERTAINER = ['d4:1', 'd#', 'e', 'c5:2', 'e4:1', 'c5:2', 'e4:1', 'c5:3', 'c:1', 'd', 'd#', 'e', 'c', 'd', 'e:2', 'b4:1', 'd5:2', 'c:4']
PRELUDE = ['c4:1', 'e', 'g', 'c5', 'e', 'g4', 'c5', 'e', 'c4', 'e', 'g', 'c5', 'e', 'g4', 'c5', 'e']
ODE = ['e4', 'e', 'f', 'g', 'g', 'f', 'e', 'd', 'c', 'c', 'd', 'e', 'e:6', 'd:2', 'd:8']
NYAN = ['f#5:2', 'g#', 'c#:1', 'd#:2', 'b4:1', 'd5:1', 'c#', 'b4:2', 'b', 'c#5', 'd', 'd:1', 'c#', 'b4:1', 'c#5:1', 'd#', 'f#', 'g#', 'd#', 'f#', 'c#', 'd', 'b4', 'c#5', 'b4']
BIRTHDAY = ['c4:3', 'c:1', 'd:4', 'c:4', 'f', 'e:8', 'c:3', 'c:1', 'd:4', 'c:4', 'g', 'f:8']
BA_DING = ['b5:1', 'e6:3']
JUMP_UP = ['c5:1', 'd', 'e', 'f', 'g']
JUMP_DOWN = ['g5:1', 'f', 'e', 'd', 'c']
POWER_UP = ['g4:1', 'c5', 'e', 'g:2', 'e:1', 'g:3']
POWER_DOWN = ['g5:1', 'd#', 'c', 'g4:2', 'b:1', 'c5:3']
`;

export const RADIO_SIM = String.raw`
# radio needs two real micro:bits; on screen it sends nowhere and receives nothing.
def on(): pass
def off(): pass
def config(**k): pass
def reset(): pass
def send(message): pass
def send_bytes(message): pass
def receive(): return None
def receive_bytes(): return None
def receive_full(): return None
`;
