// `import game`: a small grid-games library for Python in the browser. A board
// of squares, each empty, a colour or an emoji; arrow keys and letters; a game
// loop that calls your function a few times a second. It sends each frame to
// the page with ccRobot(json) (like turtle and ui) and reads key presses with
// ccUiPoll().
//
//   import game
//   game.board(20, 15)                 # columns, rows
//   game.put(3, 4, "🍎")               # an emoji, a colour ("red", "#22c55e") or None
//   game.get(3, 4)                      # what is there
//   game.text("Score: 0")              # the line above the board
//   def tick():
//       key = game.key()               # "up", "down", "left", "right", "space", "a"… or None
//   game.run(tick, speed=5)            # calls tick() 5 times a second until game.over() or ■ Stop
//   game.over("You win!")

export const GAME_SIM = String.raw`
import json as _json
import random as _random
from js import ccRobot as _send, ccSimSleep as _sleep, ccUiPoll as _poll
from pyodide.ffi import run_sync as _run_sync, can_run_sync as _can_run_sync

_state = {'w': 10, 'h': 10, 'text': '', 'over': None, 'running': False}
_cells = {}
_dirty = {}
_keys = []
_held = set()

def _cell(x, y):
    x, y = int(x), int(y)
    if not (0 <= x < _state['w'] and 0 <= y < _state['h']):
        raise IndexError(f"({x}, {y}) is off the board: x goes from 0 to {_state['w'] - 1} and y from 0 to {_state['h'] - 1}")
    return x, y

def board(columns=10, rows=10, background='#0f172a'):
    """Make a new, empty board of columns × rows squares (at most 60 × 40)."""
    columns, rows = int(columns), int(rows)
    if not (1 <= columns <= 60 and 1 <= rows <= 40):
        raise ValueError('The board can be 1 to 60 columns and 1 to 40 rows')
    _state.update(w=columns, h=rows, over=None)
    _cells.clear()
    _dirty.clear()
    _send(_json.dumps({'t': 'game', 'op': 'board', 'w': columns, 'h': rows, 'bg': str(background)}))

def put(x, y, thing):
    """Put an emoji, a colour name or "#rrggbb" on a square. None empties it."""
    x, y = _cell(x, y)
    thing = None if thing is None or thing == '' else str(thing)[:8]
    if _cells.get((x, y)) != thing:
        if thing is None:
            _cells.pop((x, y), None)
        else:
            _cells[(x, y)] = thing
        _dirty[f'{x},{y}'] = thing

def get(x, y):
    """What is on a square (None if it is empty or off the board)."""
    try:
        return _cells.get(_cell(x, y))
    except IndexError:
        return None

def inside(x, y):
    """True if (x, y) is on the board."""
    return 0 <= int(x) < _state['w'] and 0 <= int(y) < _state['h']

def clear():
    """Empty every square."""
    for (x, y) in list(_cells):
        _dirty[f'{x},{y}'] = None
    _cells.clear()

def empty_square():
    """A random (x, y) with nothing on it, or None if the board is full."""
    free = [(x, y) for x in range(_state['w']) for y in range(_state['h']) if (x, y) not in _cells]
    return _random.choice(free) if free else None

def text(message):
    """Show a line of text above the board, like the score."""
    _state['text'] = str(message)[:200]

def _read_keys():
    while True:
        ev = _poll()
        if not ev:
            break
        ev = _json.loads(ev)
        if ev.get('kind') == 'close':
            _state['running'] = False
        elif ev.get('kind') == 'key':
            _keys.append(ev.get('key'))
            _held.add(ev.get('key'))
        elif ev.get('kind') == 'keyup':
            _held.discard(ev.get('key'))

def key():
    """The next key pressed since the last call ("up", "down", "left", "right", "space", "enter", or a letter), or None."""
    _read_keys()
    return _keys.pop(0) if _keys else None

def is_down(name):
    """True while a key is held down, e.g. game.is_down("left")."""
    _read_keys()
    return name in _held

def show():
    """Send the board to the screen now (run() does this after every tick)."""
    _send(_json.dumps({'t': 'game', 'op': 'frame', 'cells': dict(_dirty), 'text': _state['text'], 'over': _state['over']}))
    _dirty.clear()

def over(message='Game over'):
    """End the game and show a message over the board."""
    _state['over'] = str(message)[:100]
    _state['running'] = False

def wait(seconds):
    """Pause for a number of seconds, showing the board first."""
    show()
    if _can_run_sync():
        _run_sync(_sleep(int(float(seconds) * 1000)))

def run(tick, speed=5):
    """Call tick() speed times a second (1 to 30) until game.over() is called or ■ Stop is pressed."""
    if not _can_run_sync():
        raise RuntimeError('game.run() needs a recent Chrome or Edge.')
    speed = max(1, min(30, float(speed)))
    _state['running'] = True
    _send(_json.dumps({'t': 'game', 'op': 'running', 'on': True}))
    show()
    try:
        while _state['running']:
            _read_keys()
            if not _state['running']:
                break
            tick()
            show()
            _run_sync(_sleep(int(1000 / speed)))
    finally:
        _state['running'] = False
        show()
        _send(_json.dumps({'t': 'game', 'op': 'running', 'on': False}))

def stop():
    """Stop game.run() without a message."""
    _state['running'] = False
`;
