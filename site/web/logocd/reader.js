// LogOCD's log reader. It turns a 7 Days to Die log into findings, and it runs in three places: as the page's
// worker, in the page itself when workers are not available, and in site/logocd.test.mjs.
//
// The log is read line by line, and repeats are only counted, so a log of several hundred MB takes little memory.
(scope => {
const HEADER = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d) ([\d.]+) (INF|WRN|ERR|EXC|ASS) (.*)$/;
// Unity writes the exceptions it catches itself without a date or a level.
const RAW = /^((?:[\w+`]+\.)*[A-Z][\w`]*Exception)(?:: (.*))?$/;
const OCD = '[RuntimeOCD] ';
const GROUP = /^Exception group (\d+): (.*)$/;
const COUNT = /^Exception group (\d+), (.*): (?:once|(\d+) times)\.$/;
const ENTRY = /^([A-Z][a-z]+(?: [A-Z][a-z]+)?) by (\[.+?\]|an unidentified mod): (.*)$/;
const TAIL = / Repeats are counted, not logged; ocd exceptions lists every group\.$/;
// RuntimeOCD counts an error that keeps coming back instead of letting the game write every copy.
const REPEAT = /^(?:Exception group (\d+)|The (exception|error|warning) "(.*)") (?:keeps repeating\. .*|repeated .+ in the last (?:second|\d+ seconds) \((\d+) in total\)\.)$/;
// RuntimeOCD writes a mod's display name in parentheses after the first [RealName] of an entry. Older versions wrote the
// method there when they named the code an exception was thrown in.
const LABEL = /\[([\w-]+)\] \(/g, OLD_METHOD = /(the code of \[[^\[\]]+\](?:(?:,| or) \[[^\[\]]+\])*) \(([^()]*)\)\./;
const QUOTED = / (?:Message|Logged with the note): /;
const FRAME = /^ {2}at (?:\(wrapper [\w-]+\) )?(.+?) ?(?:\(|$)/;
// The jump from a patched method into its patch, as the place where an error happened. Normally the patched method's own
// frame (DMD) is above it. When it is at the top, the jump itself failed: Windows gave MonoMod memory too far away.
const JUMP = /MonoMod\.Utils\.DynamicMethodDefinition[.:](?:Trampoline|SyncProxy|NativeDetourAltEntry|NativeDetourProxy)</;
// The same in a method that shows no patch: it failed at its very first instruction.
const FIRST = /^ *at .+ <0x[0-9a-f]+ \+ 0x0+> in </;
// A part of the game's Harmony that the copy in memory does not have, so that copy is of another version.
const CLASH = /expected class '(?:HarmonyLib|MonoMod)\.[^']*' in assembly '(?:0Harmony|MonoMod\.\w+),/;
// RuntimeOCD's own warning about it: the game's version, where the other one came from, what was loaded and what it does.
const MIXED = /^Two versions of Harmony are mixed up\.(?: .*?The game comes with version ([\d.]+), but another version was loaded too(?:, from (.+?))?: ((?:[\w.]+ [\d.]+\d(?:, )?)+)\.(.*))?/;
const PATHS = /^\s*at Pathfinding\.AstarData\.(?:FindGraphTypes|AddGraph) /;
const REMOVE_BEPINEX = 'Close the game, then delete the BepInEx folder and winhttp.dll from the folder the game is installed in. If the problem stays, the overhaul may have left more behind: uninstall the game in Steam, move any mods you want to keep out of the game\'s folder, delete what is left in it and install the game again.';
const BEPINEX = /^\[\w+ *: *(?:BepInEx|MultiFolderLoader)\] (.*)$/;
// An error with more repeats than this gets a finding of its own, with what happened just before it.
const FLOOD = 100;
const KEPT_LINES = 400, KEPT_PLAIN = 20, KEPT_INFO = 200, MAX_KINDS = 5000, SHOWN_TRACE = 60;

// The files each file looks names up in, from the table in RuntimeOCD's README. When one of them did not load, the
// file that needs it fails too, or loses entries.
const NEEDS = {
  blocks: ['materials'], items: ['materials', 'blocks'], item_modifiers: ['items', 'blocks', 'materials'],
  recipes: ['items', 'item_modifiers', 'blocks'], loot: ['items', 'item_modifiers', 'blocks'],
  quests: ['items', 'item_modifiers', 'blocks'], traders: ['items', 'item_modifiers', 'blocks', 'quests'],
  entitygroups: ['entityclasses'], gamestages: ['entitygroups'], spawning: ['entitygroups'], biomes: ['blocks'],
};
const needs = (file, other) => (NEEDS[file] || []).some(x => x === other || needs(x, other));

// What to do about the kinds of entries RuntimeOCD writes to the log. What a kind means comes from its README.
const TODO = {
  'Derailment': 'Tell the mod\'s author, and send them this entry. It names the change where the game stopped.',
  'Load Stopper': 'Remove one of the two mods, or ask the author of the mod whose copy should not be there.',
  'Dangling Reference': 'The entry says why the name is missing. If it was lost with another file, fixing that file fixes this too.',
  'Stray Element': 'Tell the mod\'s author. The entry usually belongs inside another one, or has a typo in its name.',
  'Failed Patch': 'Check for an update of the mod. If it is up to date, send its author this entry.',
  'Missing Member': 'If part of the mod does not work, check for an update. If it is up to date, send its author this entry.',
  'Missing Type': 'Nothing, unless the mod says it needs another mod.',
  'Skipped Patch': 'Nothing, unless a feature of the mod does not work.',
};
const RANK = {critical: 0, high: 1, medium: 2, low: 3, info: 4};

const plain = n => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${plain(n)} times`;
const normal = text => text.replace(/0x[0-9a-f]+/gi, '#').replace(/\d+/g, '#');
const unique = list => [...new Set(list)];
const joined = list => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
// Names that differ only in spaces, punctuation or capitals read as the same.
const letters = text => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const bracketed = text => unique([...text.matchAll(/\[([^\[\]]+)\]/g)].map(m => m[1]).filter(name => !/[@='"]|^\d*$/.test(name)));

// Hides what identifies the player. Names the log itself gives (the Windows user, the player) are hidden everywhere.
function masker(names) {
  const listed = [...names].filter(([name]) => name.length > 2 && !/^(user|users|admin|administrator|player|public|default|owner|steam|game|gamer|home|root|pc)$/i.test(name))
    .sort((a, b) => b[0].length - a[0].length);
  const words = listed.map(([name, label]) =>
    [new RegExp(`(?<![\\p{L}\\p{N}_])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'gu'), label]);
  return text => {
    text = text
      .replace(/([\\/](?:Users|home)[\\/])(?!<)[^\\/\r\n'"<>|:*?]+/gi, '$1<user>')
      .replace(/(https?:\/\/[^\s?'"<>]+)\?[^\s'"<>]+/g, '$1?<hidden>')
      .replace(/\b(GamePref\.\w*(?:Password|Secret|Token)\w* = )\S.*/g, '$1<hidden>')
      .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '<email>')
      .replace(/\b(EOS|Steam|XBL|PSN|EGS)_[0-9a-f]{8,}\b/gi, '$1_<id>')
      .replace(/\b0002[0-9a-f]{28}\b/gi, '<id>')
      .replace(/(?<![\d.-])\d{17,19}(?![\d.])/g, '<id>')
      .replace(/(?<![\w:])(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}(?![\w:])|(?<![\w:])(?:[0-9a-f]{1,4}:){2,6}:(?:[0-9a-f]{1,4}:?){1,5}(?![\w:])/gi, '<ip>');
    if (/\d\.\d+\.\d+\.\d/.test(text)) text = text.split('\n').map(address).join('\n');
    for (const [word, label] of words) text = text.replace(word, label);
    return text;
  };
}
// Four numbers with dots are an address or a version. Only lines that speak of a version keep them.
function address(line) {
  const version = /version|driver|bepinex|loaded mod|assembly|SymType|\bv ?\d|_v?\d+\.\d/i.test(line);
  return line.replace(/(?<![\w.])(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(:\d+)?(?![\w.])/g, (all, a, b, c, d, port) =>
    [a, b, c, d].some(n => n > 255) || a === '0' || a === '127' || (version && !port) ? all : '<ip>' + (port || ''));
}

class LogReader {
  constructor(kinds = {}) {
    this.kinds = kinds;
    this.lines = this.size = 0;
    this.rest = '';
    this.record = null;
    this.previous = null;      // the last complete record
    this.groups = new Map();   // one per kind of message
    this.clean = [];           // the lines of the small log; a group's first record leaves room for its repeat count
    this.setup = {system: {}, prefs: {}};
    this.names = new Map();
    this.mods = new Map();
    this.dlls = new Map();
    this.display = new Map();  // display names by real name, as RuntimeOCD gave them
    this.notLoaded = [];
    this.folder = '';
    this.entries = [];
    this.ocd = {version: '', groups: new Map(), report: null, unchanged: false, other: [], repeats: new Map()};
    this.waiting = null;       // a RuntimeOCD group whose exception comes in the next lines
    this.loads = 0;
    this.time = this.first = this.last = '';
    this.uptime = 0;
    this.crash = null;
    this.quit = false;
    this.bepinex = null;
    this.mixed = null;         // RuntimeOCD's warning about two versions of Harmony
    this.harmonies = [];       // mods that bring a Harmony of their own
  }

  // Any piece of the log, cut anywhere.
  feed(text) {
    this.size += text.length;
    const lines = (this.rest + text).split('\n');
    this.rest = lines.pop();
    for (const line of lines) this.line(line.endsWith('\r') ? line.slice(0, -1) : line);
  }

  line(text) {
    this.lines++;
    if (text.length > 20000) text = text.slice(0, 20000) + ' (cut)';
    const now = this.record;
    // A crash writes every loaded module between its marks.
    if (this.crash && !this.crash.closed) return this.crashLine(text);
    if (/^Crash!!!|^Caught fatal signal - signo:/.test(text)) {
      this.close();
      this.crash = {line: this.lines, time: this.time, uptime: this.uptime, head: text, frames: [], tail: [], closed: false};
      this.clean.push(text);
      return;
    }
    const header = HEADER.exec(text);
    if (header) {
      this.close();
      this.time = header[1];
      this.uptime = +header[2];
      this.first ||= this.time;
      this.record = {level: header[3] === 'ASS' ? 'ERR' : header[3], text: header[4], line: this.lines, time: this.time, uptime: this.uptime, body: [], raw: [text]};
      return;
    }
    // An error's stack trace follows it and ends with an empty line. Everything else without a header stands alone.
    const failure = now && (now.level === 'EXC' || now.level === 'RAW');
    if (failure && text !== '') return this.keep(now, text);
    if (now && now.level === 'ERR' && (/^\s+\S/.test(text) || /^[\w.<>+`]+[.:][\w<>`.]+ ?\(.*\)/.test(text) || (RAW.test(text) && !now.body.length && !now.text.startsWith(OCD)))) return this.keep(now, text);
    this.close();
    if (text === '') { if (this.clean.at(-1) !== '') this.clean.push(''); return; }
    const raw = RAW.exec(text);
    this.record = {level: raw ? 'RAW' : 'LOG', type: raw?.[1], text, line: this.lines, time: this.time, uptime: this.uptime, body: [], raw: [text]};
    if (!raw) this.close();
  }

  keep(record, text) {
    if (record.body.length >= KEPT_LINES) return;
    record.body.push(text);
    record.raw.push(text);
  }

  crashLine(text) {
    const {crash} = this;
    if (/^={5,} END OF STACKTRACE/.test(text)) crash.ended = true;
    const frame = /^0x[0-9A-F]+ \((.+?)\) (.*)$/i.exec(text) || /^#?\d+ +0x[0-9a-f]+ in (?:\((.+?)\) )?(.*)$/i.exec(text);
    if (frame && crash.frames.length < 300) crash.frames.push(`${frame[1] ? frame[1] + ': ' : ''}${frame[2]}`);
    if (frame || crash.ended) this.clean.push(text);
    if (HEADER.test(text)) { crash.closed = true; this.lines--; this.line(text); }
  }

  close() {
    const record = this.record;
    this.record = null;
    if (!record) return;
    this.last = record.time || this.last;
    const kept = this.count(record);
    if (record.level === 'INF' || record.level === 'WRN' || record.level === 'ERR' || record.level === 'LOG') this.read(record);
    if (record.level === 'EXC') this.failure(record);
    if (record.level === 'RAW') this.link(record, this.waiting);
    if (record.level === 'RAW' || record.level === 'EXC') this.waiting = null;
    if (kept) this.clean.push(...record.raw);
    this.previous = record;
  }

  // Finds the record's kind and says whether the small log keeps it.
  count(record) {
    const trace = record.level === 'EXC' || record.level === 'RAW' || record.level === 'ERR' ? record.body.slice(0, 6).join('\n') : '';
    const key = record.level + '\n' + normal(record.text.slice(0, 600) + '\n' + trace);
    let group = this.groups.get(key);
    if (!group) {
      group = {key, level: record.level, type: record.type, text: record.text, body: record.body, count: 0, line: record.line, time: record.time, uptime: record.uptime, load: this.loads};
      if (this.groups.size < MAX_KINDS || record.level === 'EXC' || record.level === 'RAW') this.groups.set(key, group);
      group.slot = this.clean.length + record.raw.length;
    }
    group.count++;
    group.last = record.time;
    group.lastLine = record.line;
    record.group = group;
    const limit = {INF: KEPT_INFO, LOG: KEPT_PLAIN, WRN: KEPT_PLAIN}[record.level] || 1;
    if (group.count > limit) return false;
    group.kept = group.count;
    // The note about the repeats goes right after the last one that was kept.
    group.slot = this.clean.length + record.raw.length;
    this.clean.push(...record.raw);
    record.raw = [];
    return false;
  }

  // Ties a RuntimeOCD group to the exception in the log that it explains.
  link(record, group) {
    if (!group || record.group.ocd) return false;
    const message = /Message: (.*)$/.exec(group.text)?.[1].split('\n')[0].slice(0, 40).trim();
    if (message && ![record.text, ...record.body].some(line => line.includes(message))) return false;
    record.group.ocd = group;
    group.linked = true;
    return true;
  }

  read(record) {
    const {text} = record;
    let m;
    if (text.startsWith(OCD)) return this.runtimeOcd(record, text.slice(OCD.length));
    if (text.startsWith('[MODS]')) return this.modLine(record, text.slice(6).trim());
    if (record.level === 'WRN') {
      if (/^Type:.+ is missing the UnityEngine\.Scripting\.Preserve attribute/.test(text)) record.group.harmless = 'A check that only matters on consoles. It is harmless on PC and dedicated servers.';
      else if ((m = /^XML patch for "(.+?)" from mod "(.+?)" did not apply/.exec(text))) record.group.missed = {file: m[1], mod: m[2]};
      return;
    }
    if (record.level === 'ERR') {
      if (text.startsWith('Platform does not support save roaming.')) record.group.harmless = 'The game then uses its normal save folder.';
      return;
    }
    if (record.level === 'LOG') {
      if ((m = /^GamePref\.(\w+) = (.*)$/.exec(text))) {
        this.setup.prefs[m[1]] = m[2];
        if (m[1] === 'PlayerName') this.name(m[2], '<player>');
      } else if ((m = BEPINEX.exec(text))) this.loader(record, m[1]);
      return;
    }
    if ((m = /^Version: (.+?) Compatibility Version: .*?, Build: (.+)$/.exec(text))) [, this.setup.version, this.setup.build] = m;
    else if ((m = /^ {3}(OS|CPU|RAM|GPU|Graphics API): (.+)$/.exec(text))) this.setup.system[m[1]] ??= m[2].replace(/ +/g, ' ').trim();
    else if ((m = /^(?:StartAsServer|StartAsClient)$/.exec(text))) this.setup.client = m[0] === 'StartAsClient';
    else if (text === 'StartGame') this.loads++;
    else if ((m = /^createWorld: (.+?), /.exec(text))) this.setup.world = m[1];
    else if (text.startsWith('PlayerSpawnedInWorld (')) {
      this.setup.spawned = true;
      if ((m = /PlayerName='([^']+)'/.exec(text))) this.name(m[1], '<player>');
    } else if (text === 'Preparing quit' || text === 'OnApplicationQuit') this.quit = true;
    if ((m = /[\\/](?:Users|home)[\\/]([^\\/\r\n'"<>|:*?]+)[\\/]/i.exec(text))) this.name(m[1], '<user>');
  }

  // BepInEx, another mod loader, writes these before the game's own lines.
  loader(record, text) {
    this.bepinex ||= {line: record.line, version: '', plugins: null, uses: []};
    let m;
    if ((m = /^BepInEx (\d[\d.]*)/.exec(text))) this.bepinex.version = m[1];
    else if ((m = /^(\d+) plugins? to load$/.exec(text))) this.bepinex.plugins = +m[1];
    else if ((m = /^Loading \[(.+)\]$/.exec(text)) || (m = /^Loaded \d+ patcher methods? from \[((?!BepInEx\.).+)\]$/.exec(text))) this.bepinex.uses.push(m[1]);
  }

  name(name, label) {
    if (!this.names.has(name) && this.names.size < 200) this.names.set(name, label);
  }

  modLine(record, text) {
    let m;
    const failed = reason => this.notLoaded.push({folder: this.folder, reason});
    if ((m = /^Trying to load from folder: '(.*)'$/.exec(text))) { this.folder = m[1]; this.pending = []; }
    else if ((m = /^Loaded assembly (.+?) \(in (.+)\)$/.exec(text))) (this.pending ||= []).push(m[1]);
    else if ((m = /^Loaded Mod: (.+) \(([^()]*)\)$/.exec(text))) {
      this.mods.set(m[1], {name: m[1], version: m[2], folder: this.folder, dll: !!this.pending?.length});
      for (const dll of this.pending || []) if (!this.dlls.has(dll)) this.dlls.set(dll, m[1]);
      if (m[1] !== 'TFP_Harmony' && this.pending?.some(dll => /^(?:0Harmony|MonoMod\.)/.test(dll))) this.harmonies.push(m[1]);
      this.pending = [];
      if (m[1] === 'RuntimeOCD') this.ocd.version = m[2];
    } else if (/^Folder .* does not contain a ModInfo\.xml, ignoring$/.test(text)) failed('has no ModInfo.xml, so it is not a mod, or the mod is one folder further down');
    else if (/^AntiCheat enabled, mod skipped/.test(text)) failed('was skipped because anti-cheat is on');
    else if (/^Mod contains custom code, AntiCheat needs to be disabled/.test(text)) failed('has code of its own, which the game only loads with anti-cheat off');
    else if (/^Mod with same name \((.+)\) already loaded, ignoring$/.test(text)) failed('has the same name as a mod that was already loaded. The mod may be installed twice');
    else if (record.level === 'ERR' && /ModInfo\.xml/.test(text)) failed(`has a broken ModInfo.xml: ${text.replace(/^.*?ModInfo\.xml['"]? ?/, '').replace(/, ignoring$/, '')}`);
    else return;
    if (record.level !== 'INF') record.group.told = true;
  }

  // Takes the display names out of a RuntimeOCD line and remembers them. What an exception's own message says is left alone.
  unlabel(text) {
    text = text.replace(OLD_METHOD, '$1, in $2.');
    const end = QUOTED.exec(text)?.index ?? text.length;
    let out = '', at = 0;
    for (const m of text.slice(0, end).matchAll(LABEL)) {
      if (m.index < at) continue;
      const start = m.index + m[0].length;
      let close = start;
      for (let open = 1; close < end; close++) if (text[close] === '(') open++; else if (text[close] === ')' && !--open) break;
      if (close >= end) continue;
      this.display.set(m[1], text.slice(start, close));
      out += text.slice(at, start - 2);
      at = close + 1;
    }
    return out + text.slice(at);
  }

  runtimeOcd(record, line) {
    const text = this.unlabel(line);
    let m;
    record.group.told = true;
    if ((m = GROUP.exec(text))) {
      const group = {number: +m[1], text: m[2].replace(TAIL, ''), line: record.line, time: record.time, game: this.loads};
      this.ocd.groups.set(group.number, group);
      // The game writes an exception it catches itself before RuntimeOCD explains it. Unity writes its own right after.
      const before = this.previous;
      if (!(before?.level === 'EXC' && this.link(before, group))) this.waiting = group;
    } else if ((m = COUNT.exec(text))) {
      const group = this.ocd.groups.get(+m[1]);
      if (group) [group.summary, group.count] = [m[2], +(m[3] || 1)];
    } else if ((m = REPEAT.exec(text))) {
      const name = m[1] || `${m[2]} ${m[3]}`;
      if (!this.ocd.repeats.has(name)) this.ocd.repeats.set(name, {number: +m[1], kind: m[2], quote: m[3], total: 0});
      if (m[4]) Object.assign(this.ocd.repeats.get(name), {total: +m[4], time: record.time});
    } else if ((m = MIXED.exec(text))) {
      this.mixed ||= {line: record.line, time: record.time, key: record.group.key, own: m[1], from: m[2]?.split(', ') || [], loaded: m[3], stuck: /pathfinding cannot start/.test(m[4])};
    } else if (text.includes('/mods/logocd/')) return;
    else if (/^(Exceptions since the game started, by group:|Other exceptions, after the first )/.test(text)) return;
    else if ((m = ENTRY.exec(text))) {
      // The warning right above a failed lookup is the one the entry explains.
      if (this.previous?.level === 'WRN' && /AccessTools|Skipping optional patch/.test(this.previous.text)) this.previous.group.told = true;
      this.entries.push({label: m[1], mod: m[2] === 'an unidentified mod' ? '' : m[2].slice(1, -1), text: m[3], line: record.line, time: record.time, load: this.loads});
    } else if ((m = /^Conflict report written to (.+?): (.*)$/.exec(text))) {
      const counts = m[2].split(', ').map(part => /^(.+?): (\d+)/.exec(part)).filter(Boolean).map(x => [x[1], +x[2]]).filter(x => x[1]);
      this.ocd.report = {folder: m[1], counts};
    } else if (text.startsWith('Mods and their config files are unchanged since the last conflict report')) this.ocd.unchanged = true;
    else if (/^The warning above about .* is harmless on PC/.test(text)) return;
    else if (!text.startsWith('[debug]') && this.ocd.other.length < 200) this.ocd.other.push({text: line, line: record.line, time: record.time});
  }

  // An exception the game caught, with what it was doing in the first line.
  failure(record) {
    const {text, body, group} = record;
    let m;
    group.what = text.replace(/^\[[\w.]+\] \w+: (?:\[XUi\] )?/, '');
    if ((m = /XML loader: (Loading and parsing|Executing post load step on|Loading base XML) '(.+?)(?:\.xml)?' failed/.exec(text))) group.file = m[2];
    else if ((m = /XML loader: Patching '(.+?)' from mod '(.+?)' failed/.exec(text))) [group.patched, group.mod] = [m[1], m[2]];
    else if ((m = /XML loader: Loading XML patch file '(.+?)' from mod '(.+?)' failed/.exec(text))) [group.patchFile, group.mod] = [m[1], m[2]];
    else if ((m = /Failed loading DLL (.+)$/.exec(text))) { group.dll = m[1]; this.notLoaded.push({folder: this.folder, reason: 'has a DLL that could not be loaded'}); }
    else if ((m = /\[MODS\] Error while executing ModEvent "(.+?)" on mod "(.+?)"/.exec(text))) group.mod = m[2];
    group.message = body[0] && !FRAME.test(body[0]) ? body[0] : '';
  }

  // The mods whose own DLLs the trace names. Without RuntimeOCD this is all the log can tell.
  named(body) {
    const found = [];
    for (const line of body) {
      const frame = FRAME.exec(line)?.[1];
      if (!frame) continue;
      for (const [dll, mod] of this.dlls)
        if (mod !== 'TFP_Harmony' && (frame === dll || frame.startsWith(dll + '.'))) found.push(mod);
    }
    return unique(found);
  }

  finish() {
    if (this.rest) this.line(this.rest.replace(/\r$/, ''));
    this.rest = '';
    this.close();
    const groups = [...this.groups.values()];
    this.repeats(groups);
    const findings = [...this.windows(groups), ...this.crashed(), ...this.harmony(groups), ...this.files(groups), ...this.patches(groups), ...this.loadProblems(), ...this.entryFindings(), ...this.exceptions(groups)];
    findings.sort((a, b) => RANK[a.severity] - RANK[b.severity] || a.line - b.line);
    const row = g => ({text: g.what && g.message ? `${g.what} ${g.message}` : g.text, count: g.total, line: g.line, time: g.time, trace: this.trace(g.body)});
    const left = groups.filter(g => !g.told && !g.used);
    const result = {
      lines: this.lines, size: this.size, first: this.first, last: this.last, uptime: this.uptime,
      ending: this.crash ? 'crash' : this.quit ? 'quit' : 'open', game: !!this.first,
      setup: this.setup, mods: [...this.mods.values()].map(m => ({...m, display: this.display.get(m.name) || ''})), display: Object.fromEntries(this.display), notLoaded: this.notLoaded, findings,
      errors: left.filter(g => g.level === 'ERR' && !g.harmless).map(row),
      warnings: left.filter(g => g.level === 'WRN' && !g.harmless).sort((a, b) => b.total - a.total).map(row),
      harmless: left.filter(g => g.harmless).map(g => ({...row(g), why: g.harmless})),
      ocd: {version: this.ocd.version, report: this.ocd.report, unchanged: this.ocd.unchanged, other: this.ocd.other},
      hidden: this.names.size,
      keys: groups.filter(g => g.level === 'EXC' || g.level === 'RAW' || g.level === 'ERR').map(g => g.key),
    };
    const mask = masker(this.names);
    const small = this.small(groups);
    const walk = value => typeof value === 'string' ? mask(value) : Array.isArray(value) ? value.map(walk)
      : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)])) : value;
    // Versions look like addresses, and nothing in these lists can be one.
    const {mods, setup, ...others} = result;
    return {...walk(others), mods, setup: {version: setup.version, build: setup.build, client: setup.client, spawned: setup.spawned, world: setup.world && mask(setup.world), system: setup.system, eac: setup.prefs.EACEnabled}, small: mask(small)};
  }

  // How often each kind of entry happened: as often as the log has it, or as often as RuntimeOCD counted it.
  repeats(groups) {
    for (const g of groups) g.total = g.count;
    for (const {number, kind, quote, total, time} of this.ocd.repeats.values()) {
      const levels = {error: ['ERR'], warning: ['WRN']}[kind] || ['EXC', 'RAW'], start = quote?.replace(/\.{3}$/, '');
      const g = groups.find(x => number ? x.ocd?.number === number : levels.includes(x.level) && [x.text, x.body[0] || ''].some(line => line.includes(start)));
      if (!g || total <= g.total) continue;
      g.total = total;
      g.last = time;
    }
  }

  // The log without its repeats.
  small(groups) {
    const notes = new Map();
    for (const g of groups) {
      if (g.count <= g.kept) continue;
      const note = `[LogOCD] The entry above was logged ${plain(g.count - g.kept)} more ${g.count - g.kept === 1 ? 'time' : 'times'}, up to line ${g.lastLine} of the full log${g.last ? `, ${g.last}` : ''}.`;
      notes.set(g.slot, note);
    }
    const out = [`[LogOCD] Made from a log of ${plain(this.lines)} lines. Repeated entries are counted instead of listed, and names, addresses and ids are hidden where they were recognized.`];
    this.clean.forEach((line, i) => { if (notes.has(i)) out.push(notes.get(i)); out.push(line); });
    if (notes.has(this.clean.length)) out.push(notes.get(this.clean.length));
    return out.join('\n') + '\n';
  }

  trace(body) {
    return body.length > SHOWN_TRACE ? [...body.slice(0, SHOWN_TRACE), `and ${body.length - SHOWN_TRACE} more lines`] : body;
  }

  // Errors that point to a Windows setting instead of a mod.
  windows(groups) {
    if (this.setup.system.OS && !/windows/i.test(this.setup.system.OS)) return [];
    const failed = groups.filter(g => {
      if (g.level !== 'EXC' && g.level !== 'RAW') return false;
      const top = g.body.find(l => FRAME.test(l)) || '';
      return (JUMP.test(top) || FIRST.test(top)) && [g.text, ...g.body.slice(0, 3)].some(l => /NullReferenceException|Object reference not set/.test(l));
    }).sort((a, b) => a.line - b.line);
    const crash = this.crash && JUMP.test(this.crash.frames[0] || '') ? this.crash : null;
    if (!failed.length && !crash) return [];
    if (crash) crash.windows = true;
    for (const g of failed) if (!g.file && !g.patched && !g.patchFile) g.used = true;
    const first = failed[0] || crash;
    // The method that was called: the proxies name it, a trampoline only names its types.
    const method = body => {
      const frames = body.filter(l => FRAME.test(l)).slice(0, 2);
      const proxied = frames.map(l => /<(?:[^<>()]+ )?([\w.+`]+):(\.?\w+)\(?/.exec(l)).find(Boolean);
      return proxied ? `${proxied[1]}.${proxied[2].replace(/^\./, '')}` : FRAME.exec(frames[0])[1];
    };
    return [{
      kind: 'windows', severity: 'critical', title: 'A Windows setting is probably breaking your mods\' code', line: first.line, time: first.time, count: 1, mods: [], key: failed[0]?.key,
      text: `${crash && !failed.length ? 'The game crashed' : 'Errors happened'} right at the jump from a game method into a mod's patch, before any code of the game or the mod could run. This is known to happen when Bottom-up ASLR, a protection of Windows, is turned off. It is on in a normal Windows, and often off in modified versions of it. If that is the cause, no mod is at fault.`,
      todo: 'Open Windows Security, App & browser control, Exploit protection settings. Under System settings, set "Randomize memory allocations (Bottom-up ASLR)" to "Use default (On)", then restart the computer. If it was on already, set everything on that page back to its default. If your Windows has no Windows Security, run this in PowerShell as administrator and restart: Set-ProcessMitigation -System -Enable BottomUp',
      errors: failed.map(g => `${method(g.body)}, ${times(g.total)}`), parts: [], trace: failed[0] ? this.trace(failed[0].body) : [],
    }];
  }

  // Two versions of Harmony in one game, the pathfinding that fails with it or for another reason, and BepInEx.
  harmony(groups) {
    const thrown = groups.filter(g => g.level === 'EXC' || g.level === 'RAW').sort((a, b) => a.line - b.line);
    const has = (g, what) => what.test(g.text) || g.body.some(l => what.test(l));
    const clash = groups.filter(g => has(g, CLASH)).sort((a, b) => a.line - b.line);
    const paths = thrown.filter(g => !g.used && has(g, PATHS));
    const lost = 'The game\'s pathfinding did not start either, so zombies stand still instead of coming for you.';
    const {mixed} = this;
    if (!clash.length && !mixed) return [...this.pathfinding(paths), ...this.bepInEx()];

    const failed = thrown.filter(g => !g.used && !g.file && (has(g, CLASH) || /^\s*at HarmonyLib\./.test(g.body.find(l => FRAME.test(l)) || '')));
    const mods = unique([...groups.filter(g => g.level === 'ERR').map(g => /^\[MODS\]\s+Failed initializing ModAPI instance on mod '([^']+)'/.exec(g.text)?.[1]).filter(Boolean),
      ...failed.flatMap(g => [...(g.mod ? [g.mod] : []), ...this.named(g.body)])]);
    for (const g of [...failed, ...paths, ...clash]) if (!g.file && !g.patched && !g.patchFile) g.used = true;
    for (const g of groups) if (g.level === 'ERR' && /(?:loading types|creating ModAPI instance) from assembly (?:0Harmony|MonoMod\.)/.test(g.text)) g.used = true;
    // RuntimeOCD knows where the other version came from. Without it, BepInEx or a mod with a Harmony of its own is the likely source.
    const [bep] = this.bepInEx(), known = !!mixed?.from.length, blamed = known ? mixed.from.includes('BepInEx') : !!bep;
    const others = known ? mixed.from.filter(x => x !== 'BepInEx') : blamed ? [] : this.harmonies.slice(0, 8).map(m => `[${m}]`);
    const from = bracketed(others.join(' ')), unused = blamed && bep?.severity === 'high', stuck = paths.length > 0 || !!mixed?.stuck;
    const first = [mixed, ...clash].filter(Boolean).sort((a, b) => a.line - b.line)[0], source = paths[0] || clash[0];
    const text = [], todo = [];
    if (blamed) text.push(`BepInEx${this.bepinex?.version ? ` ${this.bepinex.version}` : ''}, another mod loader, starts before the game and brings its own version of Harmony, the tool that mods use to change the game's code. The version that comes with the game no longer works properly next to it, so mods fail in many places.`);
    else text.push(`Mods use Harmony to change the game's code. ${clash.length ? 'Parts of the version that comes with the game are missing, because another version was loaded before it. Mods then fail in many places.' : 'Another version was loaded than the one that comes with the game, so mods that need the game\'s version can fail.'}`);
    if (mixed?.loaded) text.push(`The game comes with version ${mixed.own}. RuntimeOCD also found ${mixed.loaded}.`);
    if (others.length) text.push(known ? `${blamed ? 'Another version also' : 'The other version'} came from ${joined(others)}.` : `These mods bring a Harmony of their own: ${joined(others)}.`);
    if (stuck) text.push(lost);
    if (unused) text.push('BepInEx found no plugins to load, so nothing here seems to need it. It is often left over from an overhaul such as Undead Legacy.');
    if (from.length) todo.push(`Update or remove ${joined(from.map(m => `[${m}]`))}.`);
    else if (others.length) todo.push('Remove the files named here.');
    else if (!blamed) todo.push('Look for a 0Harmony.dll outside the 0_TFP_Harmony folder.');
    if (blamed) todo.push(`${unused ? '' : 'If you do not play an overhaul that needs BepInEx, remove it. '}${REMOVE_BEPINEX}`);
    else todo.push('If that does not help, let Steam verify the game\'s files.');
    return [{
      kind: 'harmony', severity: clash.length || stuck ? 'critical' : 'high', title: blamed ? 'BepInEx is breaking your mods' : 'Two versions of Harmony are mixed up', line: first.line, time: first.time, count: 1, mods: known ? from : [], key: first.key,
      text: text.join(' '), todo: todo.join(' '), errors: mods.map(m => `[${m}]`), errorsTitle: `${mods.length === 1 ? '1 mod' : `${mods.length} mods`} with errors that probably come from this`, parts: [], trace: source ? this.trace(source.body) : [],
    }, ...(blamed || !bep ? [] : [bep])];
  }

  pathfinding(paths) {
    if (!paths.length) return [];
    for (const g of paths) g.used = true;
    const first = paths[0], lines = [first.text, ...first.body];
    const missing = lines.map(l => /expected class '([^']+)' in assembly '([^,']+)/.exec(l)).find(Boolean), dll = lines.map(l => /Could not load file or assembly '([^,']+)/.exec(l)?.[1]).find(Boolean);
    const what = missing ? `${missing[1]} from ${missing[2]}.dll` : dll ? `${dll}.dll` : '';
    return [{
      kind: 'pathfinding', severity: 'critical', title: 'Zombies cannot find their way', line: first.line, time: first.time, count: 1, mods: [], key: first.key,
      text: `The game's pathfinding did not start, so zombies stand still instead of coming for you. ${what ? `It reads the code of every mod when it starts, and one of them needs something that is missing: ${what}.` : 'It reads the code of every mod when it starts, so a broken DLL of any mod can stop it.'}`,
      todo: 'Update or remove the mod that has the broken or missing file.', parts: [], trace: this.trace(first.body),
    }];
  }

  bepInEx() {
    const b = this.bepinex;
    if (!b) return [];
    const used = b.plugins > 0 || b.uses.length > 0, name = `BepInEx${b.version ? ` ${b.version}` : ''}`;
    const finding = {kind: 'bepinex', line: b.line, time: '', count: 1, mods: [], parts: [], trace: []};
    if (used || b.plugins === null) return [{
      ...finding, severity: 'info', title: 'BepInEx is installed',
      text: `${name}, another mod loader, started with the game${b.uses.length ? ` and loaded ${joined(b.uses.slice(0, 8))}${b.uses.length > 8 ? ' and more' : ''}` : ''}. Some overhauls need it. If you no longer play one of those, it is a leftover, and leftovers of an overhaul can break other mods.`, todo: '',
    }];
    return [{
      ...finding, severity: 'high', title: 'BepInEx is installed, but nothing uses it',
      text: `${name}, another mod loader, started with the game and found no plugins to load. It is often left over from an overhaul such as Undead Legacy. Leftovers like this can break other mods: zombies that stand still but can still hit you are one known result.`,
      todo: REMOVE_BEPINEX,
    }];
  }

  crashed() {
    const {crash} = this;
    if (!crash) return [];
    const system = /^(ntdll|kernel\w*|unityplayer|7daystodie\w*|user32|win32u|mono-2\.0-bdwgc|combase|ucrtbase|msvc\w*|mono|d3d\w*|dxgi)$/i;
    const modules = unique(crash.frames.map(f => f.split(': ')[0]).filter(f => /^[\w.+-]+$/.test(f)));
    const others = modules.filter(name => !system.test(name));
    return [{
      kind: 'crash', severity: 'critical', title: 'The game crashed', line: crash.line, time: crash.time, count: 1, mods: [],
      text: others.length ? `This was a crash of the program itself, not an error in the game's scripts. Besides the game and Windows, these files were part of what was running: ${joined(others.slice(0, 6))}.`
        : 'This was a crash of the program itself, not an error in the game\'s scripts.',
      todo: crash.windows ? 'Change the Windows setting first.' : others.length ? 'Find out what those files belong to: a mod, a graphics tool, an overlay or a driver. Then try the game without it.' : 'Look at the last lines of the log before the crash.',
      before: [], parts: [], then: [], trace: crash.frames.slice(0, SHOWN_TRACE),
    }];
  }

  // Config files that stopped loading. A file that failed after one it depends on goes under that one.
  files(groups) {
    const failed = groups.filter(g => g.file).sort((a, b) => a.line - b.line);
    const made = [];
    for (const g of failed) {
      g.used = true;
      const entries = this.entries.filter(e => !e.used && e.text.includes(`${g.file}.xml`) && this.severity(e.label) === 'critical');
      const finding = {
        kind: 'file', severity: 'critical', file: g.file, title: `${g.file}.xml stopped loading`, line: g.line, time: g.time, count: g.total, load: g.load,
        text: `The game gave up on this file, so everything after the problem is missing.${g.message ? ` Its reason: ${g.message}` : ''}`,
        mods: unique([...this.named(g.body), ...entries.flatMap(e => [e.mod, ...bracketed(e.text)])].filter(Boolean)),
        parts: this.entryGroups(entries), trace: this.trace(g.body), then: [], key: g.key,
        todo: entries.length ? '' : this.ocd.version ? 'RuntimeOCD named no conflict between mods for this file, so look at the mod you added or changed last that edits it.'
          : 'RuntimeOCD writes which mod is behind this kind of problem into the log. Install it and load the game again.',
      };
      const cause = made.find(f => f.load === g.load && needs(g.file, f.file));
      if (cause) cause.then.push({title: finding.title, text: g.message, line: g.line, time: g.time, parts: finding.parts});
      else made.push(finding);
    }
    return made;
  }

  patches(groups) {
    return groups.filter(g => g.patched || g.patchFile || g.dll).map(g => {
      g.used = true;
      const file = g.patched || g.patchFile;
      const entries = g.patched ? this.entries.filter(e => !e.used && e.label === 'Derailment' && e.mod === g.mod && Math.abs(e.line - g.line) < 100) : [];
      return {
        kind: 'patch', severity: 'critical', title: g.dll ? 'A mod\'s DLL could not be loaded' : `Part of [${g.mod}] was not applied`, line: g.line, time: g.time, count: g.total, mods: g.mod ? [g.mod] : [], key: g.key,
        text: g.dll ? `The game could not load ${g.dll.split(/[\\/]/).pop()}, so the mod it belongs to did not load. ${g.message}`
          : g.patched ? `One of its changes to ${file} failed, and the game skipped the rest of them. The reason: ${g.message}`
          : `The game could not read its changes to ${file}, so it skipped all of them. The reason: ${g.message}`,
        parts: this.entryGroups(entries), todo: entries.length ? '' : 'Check for an update of the mod. If it is up to date, send its author this entry.', trace: this.trace(g.body),
      };
    });
  }

  loadProblems() {
    const blocked = this.notLoaded.filter(x => /anti-cheat/.test(x.reason));
    if (!blocked.length) return [];
    return [{
      kind: 'eac', severity: 'high', title: blocked.length === 1 ? 'Anti-cheat kept a mod from loading' : `Anti-cheat kept ${blocked.length} mods from loading`, line: 1, time: this.first, count: 1, mods: [],
      text: `These did not load: ${joined(blocked.slice(0, 12).map(x => x.folder))}${blocked.length > 12 ? ' and more' : ''}.`,
      todo: 'Turn off EAC in the game\'s launcher to use mods that have code of their own.', parts: [], trace: [],
    }];
  }

  severity(label) { return (this.kinds[label]?.severity || 'medium').toLowerCase(); }

  // Entries of one kind between the same mods read as one, with the rest of them in a list.
  entryGroups(entries) {
    const found = new Map();
    for (const e of entries) {
      e.used = true;
      const file = /(\w+\.xml)/.exec(e.text)?.[1] || '';
      const key = [e.label, e.mod, file, ...bracketed(e.text)].join('|');
      if (!found.has(key)) found.set(key, {label: e.label, severity: this.severity(e.label), means: this.kinds[e.label]?.means || '', mod: e.mod, text: e.text, line: e.line, time: e.time, more: [], todo: TODO[e.label] || '', seen: new Set([e.text])});
      const group = found.get(key);
      if (!group.seen.has(e.text)) { group.seen.add(e.text); group.more.push(e.text); }
    }
    return [...found.values()].map(({seen, ...group}) => group);
  }

  entryFindings() {
    return this.entryGroups(this.entries.filter(e => !e.used)).map(part => ({
      kind: 'entry', severity: part.severity, title: `${part.label} by ${part.mod ? `[${part.mod}]` : 'an unidentified mod'}`, line: part.line, time: part.time,
      count: 1 + part.more.length, mods: unique([part.mod, ...bracketed(part.text)].filter(Boolean)), text: part.text, means: part.means, more: part.more, todo: part.todo, parts: [], trace: [],
    }));
  }

  exceptions(groups) {
    const list = groups.filter(g => (g.level === 'EXC' || g.level === 'RAW') && !g.used).sort((a, b) => a.line - b.line);
    const describe = g => {
      const type = g.type || '', where = FRAME.exec(g.body.find(l => FRAME.test(l)) || '')?.[1] || '';
      const frame = where.replace(/^\S*DMD<.*? ([\w.+`<>]+):(\w+)\(.*$/, '$1.$2').replace(/^.*\.DMD<[^ ]+ (.+?):(.+)$/, '$1.$2');
      const ocd = g.ocd?.text.replace(/ (?:Message|Logged with the note): .*$/, '') || '';
      const lost = /logged without a stack trace/.test(ocd);
      const mods = unique([...bracketed(ocd), ...(ocd && !lost ? [] : this.named(g.body)), ...(g.mod ? [g.mod] : [])]);
      const patched = unique(g.body.map(l => /DMD<\S+ ([\w.+`]+):(\w+)\(/.exec(l)).filter(m => m && m[1] !== 'Log').map(m => `${m[1]}.${m[2]}`));
      const message = g.level === 'RAW' ? g.text.replace(/^[^:]+(: |$)/, '') : g.message || '';
      const says = [];
      if (g.what) says.push(`While: ${g.what.replace(/:$/, '')}.`);
      if (message) says.push(`Message: ${message.replace(/\.?$/, '.')}`);
      if (ocd && !lost) says.push(`RuntimeOCD: ${ocd}`);
      else if (mods.length) says.push(`Code that seems to belong to ${joined(mods.map(m => `[${m}]`))} was running.`);
      else if (where) says.push('No mod\'s own code shows in the stack trace.');
      return {type: type.split('.').pop(), frame, mods, patched, says};
    };
    const finding = g => {
      g.used = true;
      const d = describe(g);
      return {
        kind: 'error', severity: g.total >= FLOOD ? 'high' : 'medium', count: g.total, line: g.line, time: g.time, lastTime: g.last, mods: d.mods, key: g.key,
        title: `${d.type || 'Error'}${d.frame ? ` in ${d.frame}` : ''}`, text: d.says.join(' '), patched: d.patched, trace: this.trace(g.body), parts: [],
        todo: d.mods.length ? 'This says where the error happened, not whose fault it is. Start with the mods named here.' : '',
      };
    };
    const made = [];
    for (const g of list.filter(x => x.total >= FLOOD)) {
      if (g.used) continue;
      const before = list.filter(x => !x.used && x !== g && x.line < g.line && g.uptime - x.uptime <= 2 && x.total < FLOOD);
      made.push({...finding(g), before: before.map(finding)});
    }
    return [...made, ...list.filter(g => !g.used).map(finding)];
  }
}

// What changed between an older log and this one.
function compare(older, newer) {
  const then = new Map(older.mods.map(m => [m.name, m])), now = new Map(newer.mods.map(m => [m.name, m]));
  const known = new Set(older.keys);
  return {
    game: older.setup.version !== newer.setup.version ? [older.setup.version || 'unknown', newer.setup.version || 'unknown'] : null,
    added: newer.mods.filter(m => !then.has(m.name)), removed: older.mods.filter(m => !now.has(m.name)),
    updated: newer.mods.filter(m => then.has(m.name) && then.get(m.name).version !== m.version).map(m => ({name: m.name, display: m.display, from: then.get(m.name).version, to: m.version})),
    fresh: newer.findings.filter(f => f.key && !known.has(f.key)).map(f => f.key),
  };
}

// What else a mod is known by: its display name, and its folder when that is not the real name again.
function about(r, name) {
  const mod = r.mods.find(m => m.name === name), folder = mod?.folder || '';
  return {display: mod?.display || (Object.hasOwn(r.display, name) ? r.display[name] : ''), folder: letters(folder) === letters(name) ? '' : folder};
}
const label = (r, name) => { const {display} = about(r, name); return `[${name}]${display ? ` (${display})` : ''}`; };

// A short text for a chat message, at most 1,900 characters since Discord takes 2,000.
function summary(r) {
  const out = [`**${r.setup.version ? `7 Days to Die ${r.setup.version}` : '7 Days to Die'}**, ${r.mods.length === 1 ? '1 mod' : `${plain(r.mods.length)} mods`}, ${r.ocd.version ? `RuntimeOCD ${r.ocd.version}` : 'no RuntimeOCD'}`];
  const clock = f => f.time ? ` (${f.time.slice(11)})` : '';
  if (!r.findings.length) out.push('LogOCD found no serious problem in this log.');
  for (const f of r.findings) {
    const count = f.kind === 'error' && f.count > 1 ? `, ${times(f.count)}` : '';
    const lines = [`- **${f.title}**${count}${clock(f)}`];
    const names = f.mods.map(m => label(r, m));
    if (names.length) lines.push(`  Mods involved: ${names.slice(0, 6).join(', ')}`);
    for (const b of f.before || []) lines.push(`  Just before it: ${b.title}`);
    if (f.then?.length) lines.push(`  Then: ${f.then.map(t => t.title).join(', ')}`);
    if ([...out, ...lines].join('\n').length > 1780) { out.push('- and more'); break; }
    out.push(...lines);
  }
  out.push('Made with LogOCD, <https://7bytestodie.github.io/mods/logocd/>');
  return out.join('\n');
}

scope.LogOCD = {LogReader, about, compare, summary, times, plain};

// In the worker: {file, kinds} comes in, progress and one result go out.
if (typeof WorkerGlobalScope !== 'undefined' && scope instanceof WorkerGlobalScope) {
  scope.onmessage = async ({data}) => {
    try { scope.postMessage({result: await read(data.file, data.kinds, done => scope.postMessage({done}))}); }
    catch (error) { scope.postMessage({error: String(error?.message || error)}); }
  };
}
async function read(file, kinds, progress) {
  const reader = new LogReader(kinds), decoder = new TextDecoder(), step = 4 << 20;
  for (let at = 0; at < file.size; at += step) {
    reader.feed(decoder.decode(await file.slice(at, at + step).arrayBuffer(), {stream: true}));
    progress(Math.min(1, (at + step) / file.size));
  }
  reader.feed(decoder.decode());
  return reader.finish();
}
scope.LogOCD.read = read;
})(globalThis);
