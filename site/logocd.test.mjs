// Tests of LogOCD's log reader: node --test site/logocd.test.mjs
// Every log here is made up. Never put a player's log in this repo, not even a piece of one.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import './web/logocd/reader.js';

const {LogReader, about, compare, summary} = globalThis.LogOCD;
const kinds = {
  'Load Stopper': {severity: 'critical', means: 'A name is there twice.'},
  'Missing Member': {severity: 'medium', means: 'Something is missing.'},
};

// Writes log lines the way the game does. A level of '' gives a line without a date.
let second = 0;
const at = (level, text, body = []) => {
  const time = new Date(Date.UTC(2030, 0, 1, 10, 0, second)).toISOString().slice(0, 19);
  return [level ? `${time} ${second}.123 ${level} ${text}` : text, ...body, ...(body.length ? [''] : [])];
};
const start = (mods = [['RuntimeOCD', '9.0.0'], ['AlphaMod', '1.0.0'], ['BetaMod', '1.0.0']]) => [
  ...at('INF', 'Version: V 9.9 (b1) Compatibility Version: V 9.9, Build: WindowsPlayer 64 Bit'),
  ...mods.flatMap(([name, version]) => [
    ...at('INF', `[MODS]   Trying to load from folder: '${name}'`),
    ...at('INF', `[MODS]     Loaded assembly ${name}Code (in ${name}Code.dll)`),
    ...at('INF', `[MODS]     Loaded Mod: ${name} (${version})`),
  ]),
  ...at('INF', 'StartGame'),
];
const read = (lines, piece = 1 << 20) => {
  const reader = new LogReader(kinds), text = lines.join('\r\n') + '\r\n';
  for (let i = 0; i < text.length; i += piece) reader.feed(text.slice(i, i + piece));
  return reader.finish();
};
const fail = (file, message) => at('EXC', `XML loader: Loading and parsing '${file}.xml' failed`, [message, '  at SomeLoader.Load (System.String name) [0x00000] in <0>:0 ']);

test.beforeEach(() => { second = 0; });

test('reads the game, the mods and how the log ends', () => {
  const r = read([...start(), ...at('INF', 'Preparing quit')]);
  assert.equal(r.game, true);
  assert.equal(r.ending, 'quit');
  assert.equal(r.setup.version, 'V 9.9 (b1)');
  assert.deepEqual(r.mods.map(m => `${m.name} ${m.version} ${m.dll}`), ['RuntimeOCD 9.0.0 true', 'AlphaMod 1.0.0 true', 'BetaMod 1.0.0 true']);
  assert.equal(r.ocd.version, '9.0.0');
  assert.deepEqual(r.findings, []);
});

test('gives the same result however the file is cut', () => {
  const lines = [...start(), ...fail('entityclasses', 'Something is there twice'), ...at('INF', 'Preparing quit')];
  assert.deepEqual(read(lines, 7), read(lines));
});

test('a file that is not a log is not one', () => {
  assert.equal(read(['Shopping list', 'Milk']).game, false);
});

test('puts files that failed later under the one they need', () => {
  const r = read([...start(), ...fail('entityclasses', 'Twice'), ...fail('entitygroups', 'Not found'), ...fail('spawning', 'Not found'), ...fail('buffs', 'Unrelated')]);
  assert.deepEqual(r.findings.map(f => f.file), ['entityclasses', 'buffs']);
  assert.deepEqual(r.findings[0].then.map(t => t.title), ['entitygroups.xml stopped loading', 'spawning.xml stopped loading']);
});

test('shows RuntimeOCD\'s entries for a file with it, and those between the same mods as one', () => {
  const entry = name => at('ERR', `[RuntimeOCD] Load Stopper by [BetaMod]: /entity_classes/entity_class[@name='${name}'] repeats name="${name}" of an earlier <entity_class> from [AlphaMod]. The game stops loading entityclasses.xml there.`);
  const [file] = read([...start(), ...entry('one'), ...entry('two'), ...entry('three'), ...fail('entityclasses', 'Twice')]).findings;
  assert.deepEqual(file.mods, ['BetaMod', 'AlphaMod']);
  assert.equal(file.parts.length, 1);
  assert.equal(file.parts[0].more.length, 2);
  assert.equal(file.parts[0].means, 'A name is there twice.');
});

test('one error thousands of times is one finding, with the error right before it', () => {
  const lines = start();
  second = 60;
  lines.push(...at('EXC', 'Something else went wrong', ['NullReferenceException: Not set', '  at FirstWindow.Open () [0x00000] in <0>:0 ']));
  for (let i = 0; i < 5000; i++) {
    second = 61 + Math.floor(i / 50);
    lines.push(...at('EXC', 'Error while updating', ['NullReferenceException: Not set', '  at OtherWindow.Update () [0x00000] in <0>:0 ']));
  }
  const r = read(lines);
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].count, 5000);
  assert.equal(r.findings[0].severity, 'high');
  assert.match(r.findings[0].title, /OtherWindow\.Update/);
  assert.match(r.findings[0].before[0].title, /FirstWindow\.Open/);
  assert.match(r.small, /logged 4,999 more times/);
  assert.equal(r.small.split('OtherWindow.Update').length, 2);
  assert.ok(r.small.length < 5000);
});

test('ties RuntimeOCD\'s line to the exception that Unity writes after it', () => {
  const r = read([...start(),
    ...at('WRN', '[RuntimeOCD] Exception group 1: NullReferenceException was logged without a stack trace. Message: Not set Repeats are counted, not logged; ocd exceptions lists every group.'),
    ...at('', 'NullReferenceException: Not set', ['  at AlphaModCode.Thing.Update () [0x00000] in <0>:0 '])]);
  assert.equal(r.findings.length, 1);
  assert.equal(r.findings[0].title, 'NullReferenceException in AlphaModCode.Thing.Update');
  assert.deepEqual(r.findings[0].mods, ['AlphaMod']);
  assert.doesNotMatch(r.findings[0].text, /without a stack trace/);
});

test('reads display names, and tells them from the method an older RuntimeOCD wrote there', () => {
  const group = (where, message = 'Not set') => [...at('WRN', `[RuntimeOCD] Exception group 1: NullReferenceException thrown in the code of ${where} Message: ${message} Repeats are counted, not logged; ocd exceptions lists every group.`),
    ...at('', `NullReferenceException: ${message}`, ['  at AlphaModCode.Thing.Update () [0x00000] in <0>:0 '])];
  const entry = at('WRN', '[RuntimeOCD] Load Stopper by [BetaMod] (Better Things (Hard)): `x` repeats a name of an earlier one from [AlphaMod] (Alpha: Reborn). The game stops loading there, and [BetaMod] loses it.');
  const r = read([...start(), ...entry, ...group('[AlphaMod] (Alpha: Reborn) or [BetaMod] (Better Things (Hard)), in Some.Thing.Update.', '[GammaMod] (not a name) failed')]);
  assert.deepEqual(r.display, {BetaMod: 'Better Things (Hard)', AlphaMod: 'Alpha: Reborn'});
  assert.equal(r.mods[2].display, 'Better Things (Hard)');
  assert.equal(r.findings[0].title, 'Load Stopper by [BetaMod]');
  assert.deepEqual(r.findings[0].mods, ['BetaMod', 'AlphaMod']);
  assert.match(r.findings[1].text, /in the code of \[AlphaMod\] or \[BetaMod\], in Some\.Thing\.Update\./);
  assert.match(r.findings[1].text, /\[GammaMod\] \(not a name\) failed/);
  assert.match(summary(r), /Mods involved: \[BetaMod\] \(Better Things \(Hard\)\), \[AlphaMod\] \(Alpha: Reborn\)/);

  const old = read([...start(), ...group('[AlphaMod] (Alpha.Thing.Update).')]);
  assert.deepEqual(old.display, {});
  assert.deepEqual(old.findings[0].mods, ['AlphaMod']);
  assert.match(old.findings[0].text, /the code of \[AlphaMod\], in Alpha\.Thing\.Update\./);
});

test('gives a mod\'s folder when it is not the mod\'s name again', () => {
  const load = (folder, name) => [...at('INF', `[MODS]   Trying to load from folder: '${folder}'`), ...at('INF', `[MODS]     Loaded Mod: ${name} (1.0.0)`)];
  const r = read([...load('0_Someone_Things_Pack', 'Someone_7'), ...load('Alpha Mod', 'Alpha_Mod')]);
  assert.deepEqual(about(r, 'Someone_7'), {display: '', folder: '0_Someone_Things_Pack'});
  assert.deepEqual(about(r, 'Alpha_Mod'), {display: '', folder: ''});
  assert.deepEqual(about(r, 'constructor'), {display: '', folder: ''});
});

test('takes the number of repeats from RuntimeOCD when it leaves copies out', () => {
  const lines = [...start(), ...at('WRN', '[RuntimeOCD] Exception group 1: NullReferenceException thrown in AWindow.Update; no mod code is on the stack. Message: Not set Repeats are counted, not logged; ocd exceptions lists every group.')];
  for (let i = 0; i < 10; i++) lines.push(...at('', 'NullReferenceException: Not set', ['  at AWindow.Update () [0x00000] in <0>:0 ']));
  for (let i = 0; i < 10; i++) lines.push(...at('ERR', 'Cannot find thing 7'));
  for (const name of ['Exception group 1', 'The error "Cannot find thing 7"']) {
    second = 5;
    lines.push(...at('WRN', `[RuntimeOCD] ${name} keeps repeating. From here on its repeats are counted, not written to this log, with a line about every minute while it goes on.`));
    second = 65;
    lines.push(...at('WRN', `[RuntimeOCD] ${name} repeated 1940 times in the last 60 seconds (1950 in total).`));
    second = 66;
    lines.push(...at('WRN', `[RuntimeOCD] ${name} repeated once in the last second (1951 in total).`));
  }
  lines.push(...at('WRN', '[RuntimeOCD] To see what broke first, open this log in LogOCD: https://7bytestodie.github.io/mods/logocd/'));
  const r = read(lines);
  assert.deepEqual(r.findings.map(f => [f.severity, f.count, f.lastTime.slice(11)]), [['high', 1951, '10:01:06']]);
  assert.deepEqual(r.errors.map(e => e.count), [1951]);
  assert.deepEqual(r.ocd.other, []);
  assert.match(r.small, /1951 in total/);
});

const JUMP = '  at (wrapper dynamic-method) MonoMod.Utils.DynamicMethodDefinition.';
const broken = {
  'a trampoline': `${JUMP}Trampoline<System.Void (AThing)>(AThing)\n${JUMP}SyncProxy<System.Void AThing:Update()>(AThing)`,
  'a proxy': `${JUMP}SyncProxy<System.Void AThing:Update()>(AThing)`,
  'a proxy of the engine\'s own code': `${JUMP}NativeDetourAltEntry<AnEngine.Thing:set_mode>(AnEngine.Mode)`,
  'the first instruction': '  at AThing.Update () <0x1234abcd + 0x00000> in <0>:0 ',
};
for (const [name, top] of Object.entries(broken))
  test(`names the Windows setting when an error happens at ${name}`, () => {
    const r = read([...start(), ...at('', 'NullReferenceException: Object reference not set to an instance of an object', [...top.split('\n'), '  at AManager.Update () [0x00000] in <0>:0 '])]);
    assert.deepEqual(r.findings.map(f => f.kind), ['windows']);
    assert.match(r.findings[0].todo, /Bottom-up ASLR/);
    assert.match(r.findings[0].errors.join(), /^(AThing\.Update|AnEngine\.Thing\.set_mode), once$/);
  });

test('does not name the Windows setting for ordinary errors in patched methods', () => {
  const proxy = `${JUMP}SyncProxy<System.Void AThing:Update()>(AThing)`;
  for (const [text, ...body] of [
    ['NullReferenceException: Not set', '  at (wrapper dynamic-method) AThing.DMD<System.Void AThing:Update()>(AThing)', proxy],
    ['NullReferenceException: Not set', '  at AThing.Update () [0x00000] in <0>:0 ', proxy],
    ['InvalidProgramException: Bad', '  at AThing.Update () <0x1234abcd + 0x00000> in <0>:0 '],
    ['NullReferenceException: Not set', '  at AThing.Update () <0x1234abcd + 0x0001c> in <0>:0 '],
  ]) assert.deepEqual(read([...start(), ...at('', text, body)]).findings.map(f => f.kind), ['error'], text + body[0]);
});

test('names the Windows setting when the game crashes at the jump into a patch', () => {
  const r = read([...start(), 'Crash!!!', '========== OUTPUTTING STACK TRACE ==================', '',
    '0x0000000100000001 (Mono JIT Code) (wrapper dynamic-method) MonoMod.Utils.DynamicMethodDefinition:SyncProxy<AType AThing:Find(AType)> (AThing,AType)',
    '0x00007FFA00000002 (UnityPlayer) UnityMain', '', '========== END OF STACKTRACE ===========']);
  assert.deepEqual(r.findings.map(f => f.kind), ['windows', 'crash']);
});

const bepinex = (...lines) => ['[Message:   BepInEx] BepInEx 5.0.0.0 - 7DaysToDie (1/1/2030 1:00:00 AM)', '[Info   :   BepInEx] Loaded 1 patcher method from [BepInEx.Preloader 5.0.0.0]', ...lines, '[Message:   BepInEx] Chainloader startup complete'];
test('finds a BepInEx that nothing uses', () => {
  const r = read([...bepinex('[Info   :   BepInEx] 0 plugins to load'), ...start()]);
  assert.deepEqual(r.findings.map(f => [f.kind, f.severity]), [['bepinex', 'high']]);
  assert.match(r.findings[0].text, /^BepInEx 5\.0\.0\.0,/);
});

test('only mentions a BepInEx that loads plugins', () => {
  const r = read([...bepinex('[Info   :   BepInEx] 1 plugin to load', '[Info   :   BepInEx] Loading [AnOverhaul 1.0.0]'), ...start()]);
  assert.deepEqual(r.findings.map(f => [f.kind, f.severity]), [['bepinex', 'info']]);
  assert.match(r.findings[0].text, /AnOverhaul 1\.0\.0/);
});

const missing = "Could not resolve type with token 01 from typeref (expected class 'MonoMod.Utils.AThing' in assembly 'MonoMod.Utils, Version=9.0.0.0, Culture=neutral, PublicKeyToken=null')";
const stuck = why => ["ReflectionTypeLoadException: Exception of type 'System.Reflection.ReflectionTypeLoadException' was thrown.", why, '  at System.Reflection.Assembly.GetTypes () [0x00000] in <0>:0 ', '  at Pathfinding.AstarData.FindGraphTypes () [0x00015] in <0>:0 ', '',
  'NullReferenceException: Object reference not set to an instance of an object', '  at Pathfinding.AstarData.AddGraph (System.Type type) [0x00030] in <0>:0 ', ''];
const mixed = [...at('ERR', "[MODS]     Failed initializing ModAPI instance on mod 'AlphaMod' in assembly AlphaModCode (in AlphaModCode.dll)"),
  ...at('EXC', 'IL Compile Error (unknown location)', ['  at HarmonyLib.AThing.Patch () [0x00000] in <0>:0 ']), ...stuck(missing)];
test('blames BepInEx when its Harmony gets in the way, with or without plugins', () => {
  for (const [plugins, needed] of [['0 plugins to load', false], ['1 plugin to load', true]]) {
    second = 0;
    const r = read([...bepinex(`[Info   :   BepInEx] ${plugins}`), ...start(), ...mixed]);
    assert.deepEqual(r.findings.map(f => [f.kind, f.severity]), [['harmony', 'critical']]);
    assert.match(r.findings[0].text, /^BepInEx 5\.0\.0\.0,.*pathfinding did not start/);
    assert.doesNotMatch(r.findings[0].text, /zombies/);
    assert.deepEqual(r.findings[0].errors, ['[AlphaMod]']);
    assert.equal(/If you do not play an overhaul/.test(r.findings[0].todo), needed);
  }
});

test('finds two versions of Harmony without BepInEx', () => {
  const r = read([...at('INF', "[MODS]   Trying to load from folder: 'GammaMod'"), ...at('INF', '[MODS]     Loaded assembly 0Harmony (in GammaMod/0Harmony.dll)'), ...at('INF', '[MODS]     Loaded Mod: GammaMod (1.0.0)'), ...start(), ...mixed]);
  assert.deepEqual(r.findings.map(f => f.kind), ['harmony']);
  assert.match(r.findings[0].text, /\[GammaMod\]/);
});

const warned = (from, loaded, rest) => at('WRN', `[RuntimeOCD] Two versions of Harmony are mixed up. Mods use Harmony to change the game's code. The game comes with version 9.0.0.0, but another version was loaded too${from}: ${loaded}. ${rest}`);
const stands = "Mods and parts of the game can break in all sorts of ways, and the game's pathfinding cannot start. BepInEx is another mod loader.";
test('shows RuntimeOCD\'s warning about BepInEx as the one Harmony finding', () => {
  for (const errors of [[], mixed]) {
    second = 0;
    const r = read([...bepinex('[Info   :   BepInEx] 0 plugins to load'), ...start(), ...warned(', from BepInEx', '0Harmony 2.0.0.0, MonoMod.Utils 3.0.0.1', stands), ...errors]);
    assert.deepEqual(r.findings.map(f => [f.kind, f.severity, f.title]), [['harmony', 'critical', 'BepInEx is breaking your mods']]);
    assert.match(r.findings[0].text, /version 9\.0\.0\.0\. RuntimeOCD also found other versions of Harmony's files: 0Harmony 2\.0\.0\.0, MonoMod\.Utils 3\.0\.0\.1\./);
    assert.equal(/pathfinding did not start/.test(r.findings[0].text), errors.length > 0);
    assert.deepEqual([r.ocd.other, r.warnings], [[], []]);
  }
});

test('shows RuntimeOCD\'s warning about a mod, a file or an unknown source', () => {
  const rest = "Mods get version 2.0.0.0 instead, so those that need the game's version can fail. Update or remove [GammaMod].";
  for (const [from, mods, todo] of [[', from [GammaMod] (My: Great, Mod)', ['GammaMod'], /^Update or remove \[GammaMod\]\./], [', from [GammaMod] (Great), [DeltaMod]', ['GammaMod', 'DeltaMod'], /^Update or remove \[GammaMod\] and \[DeltaMod\]\./],
    [', from C:\\Games\\Old\\0Harmony.dll', [], /^Remove the files/], ['', [], /^Look for a 0Harmony\.dll/]]) {
    second = 0;
    const r = read([...start(), ...warned(from, '0Harmony 2.0.0.0', rest)]);
    assert.deepEqual(r.findings.map(f => [f.kind, f.severity]), [['harmony', 'high']], from);
    assert.deepEqual(r.findings[0].mods, mods);
    assert.match(r.findings[0].todo, todo);
    assert.match(r.findings[0].text, /0Harmony 2\.0\.0\.0\./);
    if (from.includes('Old')) assert.match(r.findings[0].text, /came from C:\\Games\\Old\\0Harmony\.dll\./);
  }
});

test('keeps an unused BepInEx apart from a mod that brings the other Harmony', () => {
  const r = read([...bepinex('[Info   :   BepInEx] 0 plugins to load'), ...start(), ...warned(', from [GammaMod]', '0Harmony 2.0.0.0', 'Update or remove [GammaMod].')]);
  assert.deepEqual(r.findings.map(f => f.kind).sort(), ['bepinex', 'harmony']);
});

test('explains zombies that stand still because of a broken DLL', () => {
  const r = read([...start(), ...stuck("Could not load file or assembly 'ALibrary, Version=1.0.0.0' or one of its dependencies.")]);
  assert.deepEqual(r.findings.map(f => f.kind), ['pathfinding']);
  assert.match(r.findings[0].text, /ALibrary\.dll/);
});

test('leaves an ordinary failed Harmony patch alone', () => {
  const r = read([...start(), ...at('EXC', 'IL Compile Error (unknown location)', ['  at HarmonyLib.AThing.Patch () [0x00000] in <0>:0 '])]);
  assert.deepEqual(r.findings.map(f => f.kind), ['error']);
});

test('names no mod when none shows in the trace', () => {
  const [error] = read([...start(), ...at('EXC', 'Oops', ['Exception: No', '  at GameThing.Run () [0x00000] in <0>:0 '])]).findings;
  assert.deepEqual(error.mods, []);
  assert.equal(error.todo, '');
});

test('a crash names the files that are not the game or Windows', () => {
  const r = read([...start(), 'Crash!!!', 'SymInit: something', '========== OUTPUTTING STACK TRACE ==================', '',
    '0x00007FFA00000001 (MadeUpOverlay) Draw', '0x00007FFA00000002 (UnityPlayer) UnityMain', '0x00007FFA00000003 (ntdll) RtlUserThreadStart', '', '========== END OF STACKTRACE ===========']);
  assert.equal(r.ending, 'crash');
  assert.equal(r.findings[0].kind, 'crash');
  assert.match(r.findings[0].text, /MadeUpOverlay\./);
  assert.doesNotMatch(r.findings[0].text, /UnityPlayer|ntdll/);
});

test('hides names, addresses and ids, and keeps versions', () => {
  const r = read([...start([['AlphaMod', '1.2.3.4']]),
    ...at('INF', 'Reading C:\\Users\\Quillon\\AppData\\Roaming\\thing.txt'),
    ...at('', 'GamePref.PlayerName = Zorblax'), ...at('', 'GamePref.ServerPassword = hunter2'),
    ...at('INF', 'Zorblax joined from 203.0.113.77:26900 as Steam_76561190000000000 and EOS_0002aaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
    ...at('WRN', 'Quillon has no such file'), ...at('ERR', 'Zorblax could not connect to 203.0.113.77')]);
  const all = JSON.stringify(r) + summary(r);
  for (const secret of ['Quillon', 'Zorblax', 'hunter2', '203.0.113', '7656119', '0002aaaa']) assert.ok(!all.includes(secret), `${secret} is still there`);
  assert.equal(r.mods[0].version, '1.2.3.4');
  assert.match(r.small, /AlphaMod \(1\.2\.3\.4\)/);
});

test('compares with an older log', () => {
  const older = read([...start([['AlphaMod', '1.0.0'], ['GammaMod', '1.0.0']]), ...fail('buffs', 'Old problem')]);
  const newer = read([...start([['AlphaMod', '1.1.0'], ['BetaMod', '1.0.0']]), ...fail('buffs', 'Old problem'), ...fail('items', 'New problem')]);
  const change = compare(older, newer);
  assert.deepEqual(change.added.map(m => m.name), ['BetaMod']);
  assert.deepEqual(change.removed.map(m => m.name), ['GammaMod']);
  assert.deepEqual(change.updated, [{name: 'AlphaMod', display: '', from: '1.0.0', to: '1.1.0'}]);
  assert.equal(change.game, null);
  assert.deepEqual(newer.findings.filter(f => change.fresh.includes(f.key)).map(f => f.file), ['items']);
});

test('the summary fits a Discord message', () => {
  const lines = start();
  for (let i = 0; i < 80; i++) lines.push(...at('EXC', 'Oops', ['Exception: No', `  at AlphaModCode.Window${'abcdefghij'[i % 10]}${'abcdefgh'[i / 10 | 0]}.Update () [0x00000] in <0>:0 `]));
  const r = read(lines);
  assert.equal(r.findings.length, 80);
  assert.ok(summary(r).length <= 1900);
});

// The page explains entries with the README's table, and the build prints a warning when it finds none.
test('RuntimeOCD\'s README has the table of entries', () => {
  const readme = readFileSync(new URL('../RuntimeOCD/README.md', import.meta.url), 'utf8');
  const names = [...readme.matchAll(/^\| ([A-Z][A-Za-z ]+) \| (critical|high|medium|low|info) \| (.+) \|$/gm)].map(m => m[1]);
  for (const name of ['Derailment', 'Load Stopper', 'Failed Patch', 'Missing Member']) assert.ok(names.includes(name), `${name} is missing`);
});
