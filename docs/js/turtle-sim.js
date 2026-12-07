// Turtle drawing: a Python module named `turtle` with the same names as
// Python's own (Tk-based) turtle, drawing on a canvas next to the code.
// Loaded into Pyodide by py-worker.js, which also resets it before each run.
//
// It sends drawing steps to the page in batches with ccRobot(json):
//   { t: 'turtle', ops: [[kind, ...args], ...] }
// kinds: reset w h bg | bg color | size w h | line id x1 y1 x2 y2 color width |
//        pose id x y heading visible shape color scale | fill id points fill stroke width |
//        dot id x y size color | text id x y text color font align | stamp id x y heading shape color fill scale | clear id
// Coordinates are turtle coordinates (0, 0 in the middle, y up); headings are
// degrees counterclockwise from east, like Python's turtle in "standard" mode.

export const TURTLE_SIM = String.raw`
import json as _json, math as _math
from js import ccRobot as _send, ccSimSleep as _sleep
from pyodide.ffi import run_sync as _run_sync, can_run_sync as _can_run_sync

_real = _can_run_sync()
_ops = []
_timers = []

def _op(*args):
    _ops.append(list(args))
    if len(_ops) >= 400:
        _flush()

def _flush():
    if _ops:
        _send(_json.dumps({'t': 'turtle', 'ops': _ops}))
        _ops.clear()

def _pause(ms):
    _flush()
    if _real and ms > 0:
        _run_sync(_sleep(ms))

class Terminator(Exception):
    pass

class TurtleGraphicsError(Exception):
    pass

class Vec2D(tuple):
    def __new__(cls, x, y):
        return tuple.__new__(cls, (x, y))
    def __add__(self, other):
        return Vec2D(self[0] + other[0], self[1] + other[1])
    def __sub__(self, other):
        return Vec2D(self[0] - other[0], self[1] - other[1])
    def __mul__(self, other):
        if isinstance(other, Vec2D):
            return self[0] * other[0] + self[1] * other[1]
        return Vec2D(self[0] * other, self[1] * other)
    __rmul__ = __mul__
    def __abs__(self):
        return _math.hypot(*self)
    def __neg__(self):
        return Vec2D(-self[0], -self[1])
    def __repr__(self):
        return '(%.2f,%.2f)' % self

class _Screen:
    def __init__(self):
        self._bg = 'white'
        self._w = 400
        self._h = 400
        self._tracer = 1
        self._mode = 1.0
        self._title = ''
        self._turtles = []
        _op('reset', self._w, self._h, self._bg)

    def _color(self, args):
        if len(args) == 1:
            args = args[0]
        if isinstance(args, str):
            return args.replace(' ', '')
        if isinstance(args, (tuple, list)) and len(args) == 3:
            r, g, b = args
            if self._mode == 1.0:
                r, g, b = r * 255, g * 255, b * 255
            if not all(0 <= v <= 255.01 for v in (r, g, b)):
                raise TurtleGraphicsError('bad color sequence: %r' % (args,))
            return '#%02x%02x%02x' % (round(r), round(g), round(b))
        raise TurtleGraphicsError('bad color arguments: %r' % (args,))

    def bgcolor(self, *args):
        if not args:
            return self._bg
        self._bg = self._color(args)
        _op('bg', self._bg)
    def colormode(self, cmode=None):
        if cmode is None:
            return self._mode
        if cmode not in (1, 1.0, 255):
            raise TurtleGraphicsError('colormode must be 1.0 or 255')
        self._mode = 1.0 if cmode == 1 else 255
    def setup(self, width=400, height=400, startx=None, starty=None):
        if isinstance(width, float) and width <= 1:
            width = 400
        if isinstance(height, float) and height <= 1:
            height = 400
        self._w, self._h = int(width), int(height)
        _op('size', self._w, self._h)
    def screensize(self, canvwidth=None, canvheight=None, bg=None):
        if canvwidth is None:
            return (self._w, self._h)
        self.setup(canvwidth, canvheight or self._h)
        if bg:
            self.bgcolor(bg)
    def window_width(self):
        return self._w
    def window_height(self):
        return self._h
    def title(self, text):
        self._title = str(text)
    def tracer(self, n=None, delay=None):
        if n is None:
            return self._tracer
        self._tracer = int(n)
        if self._tracer:
            _flush()
    def update(self):
        for t in self._turtles:
            t._pose()
        _flush()
    def delay(self, d=None):
        return 0
    def turtles(self):
        return list(self._turtles)
    def clear(self):
        _op('clear', None)
        self._bg = 'white'
        _op('bg', self._bg)
    clearscreen = clear
    def reset(self):
        for t in self._turtles:
            t.reset()
    resetscreen = reset
    def mainloop(self):
        self.update()
        # run ontimer() callbacks (animations), in order, until there are none left
        n = 0
        while _timers and n < 100000:
            wait, fun = _timers.pop(0)
            _pause(wait)
            fun()
            n += 1
        self.update()
    done = mainloop
    def exitonclick(self):
        self.mainloop()
    def bye(self):
        _timers.clear()
        self.update()
    # keys, clicks and timers need a live window, which this practice canvas doesn't have
    def listen(self, *a, **k):
        pass
    def onkey(self, *a, **k):
        pass
    onkeypress = onkeyrelease = onclick = onscreenclick = onkey
    def ontimer(self, fun=None, t=0):
        if fun:
            _timers.append((t, fun))
    def textinput(self, title, prompt):
        return input(prompt + ' ')
    def numinput(self, title, prompt, default=None, minval=None, maxval=None):
        return float(input(prompt + ' '))
    def getcanvas(self):
        return None
    def register_shape(self, *a, **k):
        pass
    addshape = register_shape
    def getshapes(self):
        return ['arrow', 'blank', 'circle', 'classic', 'square', 'triangle', 'turtle']

_screen = None
def Screen():
    global _screen
    if _screen is None:
        _screen = _Screen()
    return _screen

_SPEEDS = {'fastest': 0, 'fast': 10, 'normal': 6, 'slow': 3, 'slowest': 1}

class Turtle:
    def __init__(self, shape='classic', undobuffersize=1000, visible=True):
        self.screen = Screen()
        self._id = len(self.screen._turtles)
        self.screen._turtles.append(self)
        self._shape = shape
        self._visible = visible
        self._scale = 1
        self.reset()

    def reset(self):
        self._x = 0.0
        self._y = 0.0
        self._h = 0.0
        self._down = True
        self._pen = 'black'
        self._fill = 'black'
        self._width = 1
        self._speed = 3
        self._poly = None
        _op('clear', self._id)
        self._pose()

    # -- what the page sees
    def _animate(self):
        return self.screen._tracer != 0 and self._speed != 0
    def _pose(self):
        _op('pose', self._id, self._x, self._y, self._h, self._visible, self._shape, self._pen, self._fill, self._scale)

    def _goto(self, x, y):
        sx, sy = self._x, self._y
        dist = _math.hypot(x - sx, y - sy)
        if self._animate() and dist > 0:
            pxps = self._speed * 90.0
            steps = max(1, int(dist / max(4.0, pxps / 30.0)))
            for i in range(1, steps + 1):
                nx = sx + (x - sx) * i / steps
                ny = sy + (y - sy) * i / steps
                if self._down:
                    _op('line', self._id, self._x, self._y, nx, ny, self._pen, self._width)
                self._x, self._y = nx, ny
                self._pose()
                _pause(1000.0 * dist / steps / pxps)
        else:
            if self._down and dist > 0:
                _op('line', self._id, sx, sy, x, y, self._pen, self._width)
            self._x, self._y = float(x), float(y)
            if self.screen._tracer:
                self._pose()
        if self._poly is not None:
            self._poly.append((self._x, self._y))

    def _rotate(self, angle):
        self._h = (self._h + angle) % 360
        if self._animate() and angle:
            self._pose()
            _pause(abs(angle) / (self._speed * 180.0) * 1000)
        elif self.screen._tracer:
            self._pose()

    # -- moving
    def forward(self, distance):
        r = _math.radians(self._h)
        self._goto(self._x + distance * _math.cos(r), self._y + distance * _math.sin(r))
    fd = forward
    def back(self, distance):
        self.forward(-distance)
    bk = backward = back
    def left(self, angle):
        self._rotate(angle)
    lt = left
    def right(self, angle):
        self._rotate(-angle)
    rt = right
    def goto(self, x, y=None):
        if y is None:
            x, y = x
        self._goto(float(x), float(y))
    setpos = setposition = goto
    def setx(self, x):
        self._goto(float(x), self._y)
    def sety(self, y):
        self._goto(self._x, float(y))
    def setheading(self, to_angle):
        self._rotate((to_angle - self._h + 180) % 360 - 180)
    seth = setheading
    def home(self):
        self._goto(0.0, 0.0)
        self.setheading(0)
    def teleport(self, x=None, y=None, fill_gap=False):
        down = self._down
        self._down = False
        self._goto(self._x if x is None else x, self._y if y is None else y)
        self._down = down
    def circle(self, radius, extent=None, steps=None):
        if extent is None:
            extent = 360
        frac = abs(extent) / 360.0
        if steps is None:
            steps = 1 + int(min(11 + abs(radius) / 6.0, 59.0) * frac)
        w = 1.0 * extent / steps
        w2 = 0.5 * w
        l = 2.0 * radius * _math.sin(_math.radians(w2))
        if radius < 0:
            l, w, w2 = -l, -w, -w2
        speed = self._speed
        if speed:
            self._speed = min(10, speed * 2)
        self._h = (self._h + w2) % 360
        for _ in range(steps):
            self.forward(l)
            self._h = (self._h + w) % 360
        self._h = (self._h - w2) % 360
        self._speed = speed
        self._pose()
    def dot(self, size=None, *color):
        if size is None:
            size = max(self._width + 4, self._width * 2)
        c = self.screen._color(color) if color else self._pen
        _op('dot', self._id, self._x, self._y, size, c)
    def stamp(self):
        _op('stamp', self._id, self._x, self._y, self._h, self._shape, self._pen, self._fill, self._scale)
        return 0
    def write(self, arg, move=False, align='left', font=('Arial', 8, 'normal')):
        name, size, style = (list(font) + ['Arial', 8, 'normal'][len(font):])[:3]
        css = '%s %dpx %s' % ('bold' if 'bold' in str(style) else 'italic' if 'italic' in str(style) else 'normal', int(size) * 4 // 3, name)
        _op('text', self._id, self._x, self._y, str(arg), self._pen, css, align)
    def undo(self):
        pass
    def clear(self):
        _op('clear', self._id)
        self._pose()
    def speed(self, speed=None):
        if speed is None:
            return self._speed
        if isinstance(speed, str):
            speed = _SPEEDS.get(speed, 6)
        speed = round(speed)
        self._speed = speed if 0 < speed <= 10 else 0
    # -- where it is
    def position(self):
        return Vec2D(round(self._x, 10), round(self._y, 10))
    pos = position
    def xcor(self):
        return round(self._x, 10)
    def ycor(self):
        return round(self._y, 10)
    def heading(self):
        return round(self._h, 10)
    def distance(self, x, y=None):
        if y is None:
            x, y = x.pos() if isinstance(x, Turtle) else x
        return _math.hypot(x - self._x, y - self._y)
    def towards(self, x, y=None):
        if y is None:
            x, y = x.pos() if isinstance(x, Turtle) else x
        return _math.degrees(_math.atan2(y - self._y, x - self._x)) % 360
    # -- pen
    def penup(self):
        self._down = False
    pu = up = penup
    def pendown(self):
        self._down = True
    pd = down = pendown
    def isdown(self):
        return self._down
    def pensize(self, width=None):
        if width is None:
            return self._width
        self._width = width
    width = pensize
    def pencolor(self, *args):
        if not args:
            return self._pen
        self._pen = self.screen._color(args)
        self._pose()
    def fillcolor(self, *args):
        if not args:
            return self._fill
        self._fill = self.screen._color(args)
        self._pose()
    def color(self, *args):
        if not args:
            return (self._pen, self._fill)
        if len(args) == 2 and not all(isinstance(a, (int, float)) for a in args):
            self.pencolor(args[0])
            self.fillcolor(args[1])
        else:
            c = self.screen._color(args)
            self._pen = self._fill = c
            self._pose()
    def pen(self, pen=None, **kw):
        d = dict(pen or {}, **kw)
        if 'pendown' in d:
            self._down = bool(d['pendown'])
        if 'pencolor' in d:
            self.pencolor(d['pencolor'])
        if 'fillcolor' in d:
            self.fillcolor(d['fillcolor'])
        if 'pensize' in d:
            self._width = d['pensize']
        if 'speed' in d:
            self.speed(d['speed'])
        return {'shown': self._visible, 'pendown': self._down, 'pencolor': self._pen, 'fillcolor': self._fill, 'pensize': self._width, 'speed': self._speed}
    def begin_fill(self):
        self._poly = [(self._x, self._y)]
    def end_fill(self):
        if self._poly and len(self._poly) > 2:
            _op('fill', self._id, self._poly, self._fill, self._pen if self._down else None, self._width)
        self._poly = None
    def filling(self):
        return self._poly is not None
    # -- how it looks
    def hideturtle(self):
        self._visible = False
        self._pose()
    ht = hideturtle
    def showturtle(self):
        self._visible = True
        self._pose()
    st = showturtle
    def isvisible(self):
        return self._visible
    def shape(self, name=None):
        if name is None:
            return self._shape
        self._shape = name
        self._pose()
    def shapesize(self, stretch_wid=None, stretch_len=None, outline=None):
        if stretch_wid is None:
            return (self._scale, self._scale, 1)
        self._scale = stretch_wid
        self._pose()
    turtlesize = shapesize
    def getscreen(self):
        return self.screen
    def getturtle(self):
        return self
    getpen = getturtle
    def clone(self):
        t = Turtle(self._shape, visible=self._visible)
        t._x, t._y, t._h, t._down, t._pen, t._fill, t._width, t._speed = self._x, self._y, self._h, self._down, self._pen, self._fill, self._width, self._speed
        t._pose()
        return t
    def onclick(self, *a, **k):
        pass
    onrelease = ondrag = onclick
    def degrees(self, fullcircle=360.0):
        pass
    def radians(self):
        raise TurtleGraphicsError('radians() is not available here; use degrees')
    def tilt(self, angle):
        pass
    def settiltangle(self, angle):
        pass

Pen = RawTurtle = RawPen = Turtle

_pen = None
def getpen():
    global _pen
    if _pen is None:
        _pen = Turtle()
    return _pen
getturtle = getpen

def _make(name):
    def f(*args, **kw):
        return getattr(getpen(), name)(*args, **kw)
    f.__name__ = name
    return f

for _n in ['forward', 'fd', 'back', 'bk', 'backward', 'left', 'lt', 'right', 'rt', 'goto', 'setpos', 'setposition', 'setx', 'sety',
           'setheading', 'seth', 'home', 'teleport', 'circle', 'dot', 'stamp', 'write', 'undo', 'speed', 'position', 'pos', 'xcor', 'ycor',
           'heading', 'distance', 'towards', 'penup', 'pu', 'up', 'pendown', 'pd', 'down', 'isdown', 'pensize', 'width', 'pencolor',
           'fillcolor', 'color', 'pen', 'begin_fill', 'end_fill', 'filling', 'hideturtle', 'ht', 'showturtle', 'st', 'isvisible',
           'shape', 'shapesize', 'turtlesize', 'clone', 'tilt', 'settiltangle', 'degrees', 'onclick', 'onrelease', 'ondrag']:
    globals()[_n] = _make(_n)

def _screen_fn(name):
    def f(*args, **kw):
        return getattr(Screen(), name)(*args, **kw)
    f.__name__ = name
    return f

for _n in ['bgcolor', 'colormode', 'setup', 'screensize', 'window_width', 'window_height', 'title', 'tracer', 'update', 'delay',
           'turtles', 'clearscreen', 'resetscreen', 'mainloop', 'done', 'exitonclick', 'bye', 'listen', 'onkey', 'onkeypress',
           'onkeyrelease', 'onscreenclick', 'ontimer', 'textinput', 'numinput', 'register_shape', 'addshape', 'getshapes', 'getcanvas']:
    globals()[_n] = _screen_fn(_n)

def clear():
    getpen().clear()

def reset():
    getpen().reset()

Screen()
`;
