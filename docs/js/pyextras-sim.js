// Two small Python modules for the browser, written into Pyodide's /ccsim:
//
//   import sound   notes, tunes and tones played by the page (Web Audio), and say()
//   import ui      a simple app window next to the code: labels, buttons, text
//                  boxes, sliders, checkboxes and dropdowns; ui.run() waits for clicks
//
// Both send what they do to the page with ccRobot(json), like turtle does.
// ui reads clicks and typing back with ccUiNext(), which the page feeds.

export const SOUND_SIM = String.raw`
import json as _json
from js import ccRobot as _send, ccSimSleep as _sleep
from pyodide.ffi import run_sync as _run_sync, can_run_sync as _can_run_sync

_real = _can_run_sync()
_state = {'tempo': 120, 'volume': 0.5, 'octave': 4, 'beats': 1, 'wave': 'square'}
_NAMES = {'C': -9, 'D': -7, 'E': -5, 'F': -4, 'G': -2, 'A': 0, 'B': 2}
WAVES = ('sine', 'square', 'triangle', 'sawtooth')

def _wait(secs):
    if _real and secs > 0:
        _run_sync(_sleep(int(secs * 1000)))

def _note_freq(name):
    """'A4' -> 440.0, 'C#5', 'Eb3'. Returns (frequency or None for a rest, octave)."""
    n = name.strip().upper()
    if not n or n[0] == 'R':
        return None, _state['octave']
    if n[0] not in _NAMES:
        raise ValueError(f"'{name}' is not a note. Use A to G, like 'C4', 'F#5' or 'R' for a rest")
    semis = _NAMES[n[0]]
    rest = n[1:]
    if rest.startswith('#'):
        semis += 1
        rest = rest[1:]
    elif rest.startswith('B') and len(rest) > 0 and (len(rest) == 1 or rest[1:].isdigit()):
        semis -= 1
        rest = rest[1:]
    octave = int(rest) if rest.isdigit() else _state['octave']
    return 440.0 * 2 ** ((semis + 12 * (octave - 4)) / 12), octave

def set_tempo(bpm):
    """Beats per minute for note() and play(). 120 is the start."""
    _state['tempo'] = max(20, min(400, int(bpm)))

def set_volume(level):
    """0 (silent) to 1 (loud)."""
    _state['volume'] = max(0.0, min(1.0, float(level)))

def set_wave(wave):
    """The sound of the notes: 'sine', 'square', 'triangle' or 'sawtooth'."""
    if wave not in WAVES:
        raise ValueError("wave must be 'sine', 'square', 'triangle' or 'sawtooth'")
    _state['wave'] = wave

def tone(frequency, seconds=0.5, wave=None, wait=True):
    """Play a frequency in Hz (440 is the note A) for some seconds."""
    seconds = max(0.0, min(10.0, float(seconds)))
    _send(_json.dumps({'t': 'sound', 'op': 'tone', 'f': float(frequency), 's': seconds, 'w': wave or _state['wave'], 'v': _state['volume']}))
    if wait:
        _wait(seconds)

def note(name, beats=1, wait=True):
    """Play one note, like note('C4') or note('F#5', 2). 'R' is a rest."""
    f, _ = _note_freq(name)
    secs = 60.0 / _state['tempo'] * float(beats)
    if f is None:
        if wait:
            _wait(secs)
        return
    tone(f, secs * 0.95, wait=False)
    if wait:
        _wait(secs)

def play(tune, wait=True):
    """Play a tune: notes with spaces, like 'C4 D E F G:2' (:2 makes a note 2 beats long; R is a rest).
    A list of notes works too. The octave and length carry on to the next note."""
    notes = tune.split() if isinstance(tune, str) else list(tune)
    for item in notes:
        name, _, beats = str(item).partition(':')
        if beats:
            _state['beats'] = float(beats)
        f, octave = _note_freq(name)
        _state['octave'] = octave
        note(name if f is None else name, _state['beats'], wait=wait)
    _state['octave'] = 4
    _state['beats'] = 1

def beep():
    """A short beep."""
    tone(880, 0.15)

def say(text, wait=False):
    """Say some text out loud with the computer's voice."""
    _send(_json.dumps({'t': 'sound', 'op': 'say', 'text': str(text)[:500]}))
    if wait:
        _wait(0.08 * len(str(text)) + 0.3)

def stop():
    """Stop every sound now."""
    _send(_json.dumps({'t': 'sound', 'op': 'stop'}))

# a few tunes to try: sound.play(sound.BIRTHDAY)
BIRTHDAY = 'C4:1 C D:2 C F E:4 C:1 C D:2 C G F:4'
TWINKLE = 'C4:1 C G G A A G:2 F:1 F E E D D C:2'
SCALE = 'C4:1 D E F G A B C5:2'
POWER_UP = 'C5:0.25 E G C6:1'
`;

export const UI_SIM = String.raw`
import json as _json
from js import ccRobot as _send, ccUiNext as _next
from pyodide.ffi import run_sync as _run_sync, can_run_sync as _can_run_sync

_widgets = {}
_ops = []
_running = [False]
_count = [0]

def _op(*args):
    _ops.append(list(args))

def _flush():
    if _ops:
        _send(_json.dumps({'t': 'ui', 'ops': _ops}))
        _ops.clear()

_op('reset')  # a new program starts with an empty window

class Widget:
    kind = 'widget'
    def __init__(self, **props):
        _count[0] += 1
        if _count[0] > 300:
            raise RuntimeError('An app can have at most 300 parts')
        self.id = _count[0]
        self._props = props
        _widgets[self.id] = self
        _op('add', self.id, self.kind, props)
    def _set(self, **props):
        self._props.update(props)
        _op('set', self.id, props)
        if _running[0]:
            _flush()
    def hide(self):
        self._set(hidden=True)
    def show(self):
        self._set(hidden=False)
    def remove(self):
        _widgets.pop(self.id, None)
        _op('remove', self.id)

class Label(Widget):
    kind = 'label'
    def __init__(self, text='', size=16, color='', bold=False):
        super().__init__(text=str(text), size=int(size), color=str(color), bold=bool(bold))
    @property
    def text(self):
        return self._props['text']
    @text.setter
    def text(self, value):
        self._set(text=str(value))
    @property
    def color(self):
        return self._props['color']
    @color.setter
    def color(self, value):
        self._set(color=str(value))

class Button(Widget):
    kind = 'button'
    def __init__(self, text, on_click=None):
        self.on_click = on_click
        super().__init__(text=str(text))
    @property
    def text(self):
        return self._props['text']
    @text.setter
    def text(self, value):
        self._set(text=str(value))
    def _event(self, value):
        if self.on_click:
            self.on_click()

class _Valued(Widget):
    def __init__(self, on_change=None, **props):
        self.on_change = on_change
        super().__init__(**props)
    @property
    def value(self):
        return self._props['value']
    @value.setter
    def value(self, v):
        self._set(value=self._clean(v))
    def _clean(self, v):
        return v
    def _event(self, value):
        self._props['value'] = self._clean(value)
        if self.on_change:
            self.on_change(self._props['value'])

class TextBox(_Valued):
    kind = 'input'
    def __init__(self, placeholder='', value='', on_change=None):
        super().__init__(on_change, placeholder=str(placeholder), value=str(value))
    def _clean(self, v):
        return str(v)

class Slider(_Valued):
    kind = 'slider'
    def __init__(self, min=0, max=100, value=None, on_change=None):
        super().__init__(on_change, min=min, max=max, value=min if value is None else value)
    def _clean(self, v):
        v = float(v)
        return int(v) if v == int(v) else v

class CheckBox(_Valued):
    kind = 'checkbox'
    def __init__(self, text='', checked=False, on_change=None):
        super().__init__(on_change, text=str(text), value=bool(checked))
    def _clean(self, v):
        return bool(v)
    @property
    def checked(self):
        return self.value

class Dropdown(_Valued):
    kind = 'dropdown'
    def __init__(self, options, value=None, on_change=None):
        options = [str(o) for o in options]
        super().__init__(on_change, options=options, value=value if value is not None else (options[0] if options else ''))
    def _clean(self, v):
        return str(v)

def title(text):
    """The app's title, at the top of the window."""
    _op('title', str(text))

def background(color):
    """The window's background colour, like 'lightyellow' or '#e0f2fe'."""
    _op('bg', str(color))

def label(text='', size=16, color='', bold=False):
    """Some text. Change it later with my_label.text = '...'."""
    return Label(text, size, color, bold)

def button(text, on_click=None):
    """A button. on_click is a function (with no brackets) to run when it's clicked."""
    return Button(text, on_click)

def textbox(placeholder='', value='', on_change=None):
    """A box to type in. Read what was typed with my_box.value."""
    return TextBox(placeholder, value, on_change)

def slider(min=0, max=100, value=None, on_change=None):
    """A slider between min and max. Read it with my_slider.value."""
    return Slider(min, max, value, on_change)

def checkbox(text='', checked=False, on_change=None):
    """A tick box. my_box.checked is True or False."""
    return CheckBox(text, checked, on_change)

def dropdown(options, value=None, on_change=None):
    """A list to pick from. my_list.value is the one picked."""
    return Dropdown(options, value, on_change)

def clear():
    """Remove everything from the window."""
    _widgets.clear()
    _op('clear')

def run():
    """Show the app and wait for clicks and typing, until the window is closed or ■ Stop is pressed."""
    if not _can_run_sync():
        raise RuntimeError('ui.run() needs a recent Chrome or Edge.')
    _running[0] = True
    _op('running', True)
    _flush()
    try:
        while _running[0]:
            ev = _json.loads(_run_sync(_next()))
            if ev.get('kind') == 'close':
                break
            w = _widgets.get(ev.get('id'))
            if w is not None and hasattr(w, '_event'):
                w._event(ev.get('value'))
            _flush()
    finally:
        _running[0] = False
        _op('running', False)
        _flush()

def stop():
    """Stop ui.run() (the app stays on screen)."""
    _running[0] = False
`;
