// LogOCD's page: takes a file, lets reader.js read it in a worker, and shows the result.
(() => {
const $ = id => document.getElementById(id);
const {about, compare, summary, times, plain} = LogOCD;
const kinds = JSON.parse($('kinds').textContent);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const count = (n, one, many = one + 's') => `${plain(n)} ${n === 1 ? one : many}`;
// RuntimeOCD's entries go on after "by [mod]:", so most start with a small letter.
const sentence = text => text.replace(/^[a-z]+ /, word => word[0].toUpperCase() + word.slice(1));
const clock = time => time ? time.slice(11) : '';
const folder = new URL('.', document.currentScript.src).href;
let result = null, busy = false;

function read(file, done) {
  if (!file || busy) return;
  busy = true;
  $('problem').hidden = true;
  $('busy').hidden = false;
  $('bar').style.width = '0';
  $('busy-text').textContent = `Reading ${file.name}`;
  const progress = part => { $('bar').style.width = part * 100 + '%'; };
  const finish = (value, error) => {
    busy = false;
    $('busy').hidden = true;
    if (error) return problem(`This log could not be read. ${error}`);
    if (!value.game) return problem(`${file.name} does not look like a 7 Days to Die log. The right file is in the game's logs folder, and its name usually starts with output_log.`);
    done(value);
  };
  const here = () => LogOCD.read(file, kinds, progress).then(finish, e => finish(null, e.message));
  let worker;
  try { worker = new Worker(folder + 'reader.js'); } catch { here(); return; }
  worker.onmessage = ({data}) => {
    if (data.done) return progress(data.done);
    worker.terminate();
    finish(data.result, data.error);
  };
  // The worker did not start, so the page reads the log itself.
  worker.onerror = e => { e.preventDefault(); worker.terminate(); here(); };
  worker.postMessage({file, kinds});
}
function problem(text) {
  $('problem').textContent = text;
  $('problem').hidden = false;
}

/* ---------- What the result says ---------- */
function verdict(r) {
  const top = r.findings[0];
  if (!top || top.severity === 'info' || top.severity === 'low') return 'No serious problem stands out in this log.';
  if (top.kind === 'crash') return 'The game crashed.';
  if (top.kind === 'file') return top.then.length ? `${top.title}, and ${count(top.then.length, 'more file')} failed after it.` : `${top.title}.`;
  if (top.kind === 'error' && top.severity === 'high') return `One error was logged ${times(top.count)}.${top.before.length ? ' It began right after another one.' : ''}`;
  if (top.severity === 'medium') return 'No serious problem, but there is something to look at.';
  return `${top.title}.`;
}
function ending(r) {
  if (r.ending === 'crash') return `The log ends with the crash, ${length(r)} after the game started.`;
  if (r.ending === 'quit') return `The game was closed normally after ${length(r)}.`;
  return `The log stops after ${length(r)} without the game being closed. Either it was copied while the game was running, or the game froze or was forced to close.`;
}
function length(r) {
  const minutes = Math.round(r.uptime / 60);
  return minutes < 1 ? 'less than a minute' : minutes < 60 ? count(minutes, 'minute') : `${count(Math.floor(minutes / 60), 'hour')}${minutes % 60 ? ` and ${count(minutes % 60, 'minute')}` : ''}`;
}
function span(from, to) {
  const s = (Date.parse(to) - Date.parse(from)) / 1000;
  return s >= 120 ? ` over ${count(Math.round(s / 60), 'minute')}` : s >= 1 ? ` in ${count(s, 'second')}` : '';
}
const called = ({display, folder}) => (display ? ` (${esc(display)})` : '') + (folder ? ` <small>folder ${esc(folder)}</small>` : '');
const names = mods => mods.length ? `<div class="names"><b>Mods involved</b>${mods.map(m => `<span>[${esc(m)}]${called(about(result, m))}</span>`).join('')}</div>` : '';
const modName = m => `[${esc(m.name)}]${m.display ? ` (${esc(m.display)})` : ''}`;
const trace = (lines, title = 'Stack trace') => lines?.length ? `<details class="fold"><summary>${title}</summary><pre tabindex="0">${esc(lines.join('\n'))}</pre></details>` : '';
const more = list => list?.length ? `<details class="fold"><summary>${count(list.length, 'more entry', 'more entries')} like this</summary><ul>${list.map(t => `<li>${esc(sentence(t))}</li>`).join('')}</ul></details>` : '';
const todo = text => text ? `<p class="todo"><b>What to do:</b> ${esc(text)}</p>` : '';
const part = p => `<div class="sub-find"><b>RuntimeOCD: ${esc(p.label)}${p.mod ? ` by [${esc(p.mod)}]` : ''}</b>${p.means ? `<p class="soft">${esc(p.means)}</p>` : ''}<p>${esc(sentence(p.text))}</p>${more(p.more)}${todo(p.todo)}</div>`;

function finding(f, fresh) {
  const repeats = f.kind === 'error' && f.count > 1;
  return `<article class="find ${f.severity}">
  <div class="meta"><span class="sev">${esc(f.severity[0].toUpperCase() + f.severity.slice(1))}</span>${f.time ? `<span>${clock(f.time)}</span>` : ''}<span>Line ${plain(f.line)}</span>${fresh?.has(f.key) ? '<span class="fresh">Not in the older log</span>' : ''}</div>
  <h3>${esc(f.title)}</h3>
  ${repeats ? `<p class="big">Logged ${times(f.count)}${span(f.time, f.lastTime)}.</p>` : ''}
  ${f.means ? `<p class="soft">${esc(f.means)}</p>` : ''}
  <p>${esc(sentence(f.text))}</p>
  ${names(f.mods)}
  ${(f.before || []).map(b => `<div class="sub-find"><b>Just before it, at line ${plain(b.line)}: ${esc(b.title)}</b><p>${esc(b.text)}</p>${names(b.mods)}<p class="soft">This came first, so it is the better clue.</p>${trace(b.trace)}${patched(b.patched)}</div>`).join('')}
  ${(f.parts || []).map(part).join('')}
  ${f.then?.length ? `<div class="sub-find"><b>These failed after it, and need what it holds</b><ul>${f.then.map(t => `<li>${esc(t.title)}${t.text ? `: ${esc(t.text)}` : ''}</li>`).join('')}</ul><p class="soft">Fix ${esc(f.file)}.xml first, and these will probably load again.</p></div>` : ''}
  ${more(f.more)}
  ${f.errors?.length ? `<details class="fold"><summary>${esc(f.errorsTitle || `${count(f.errors.length, 'method')} where it happened`)}</summary><ul>${f.errors.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>` : ''}
  ${todo(f.todo)}
  ${trace(f.trace, f.kind === 'crash' ? 'What was running' : undefined)}
  ${f.before?.length ? '' : patched(f.patched)}
 </article>`;
}
const patched = list => list?.length ? `<details class="fold"><summary>${count(list.length, 'game method')} in this trace changed by mods</summary><p class="soft">Mods change these with Harmony patches. The log does not say which mods.</p><ul>${list.map(t => `<li><code>${esc(t)}</code></li>`).join('')}</ul></details>` : '';
const section = (title, note, body, open) => body ? `<details class="section" ${open ? 'open' : ''}><summary><h2>${title}</h2><span>${note}</span></summary><div>${body}</div></details>` : '';
const rows = list => `<ol class="rows">${list.map(e => `<li><b>${e.count > 1 ? `${plain(e.count)} times` : `Line ${plain(e.line)}`}</b><span>${esc(e.text)}</span>${e.why ? `<small>${esc(e.why)}</small>` : ''}${trace(e.trace)}</li>`).join('')}</ol>`;

function ocd(r) {
  const {version, report, unchanged, other} = r.ocd;
  if (!version) return `<p>RuntimeOCD is not in this log. With it, the log would also say which mods clash, which mod stops a file from loading and where each error comes from.</p><p><a href="${folder}../runtimeocd/">What RuntimeOCD does</a></p>`;
  const where = report ? `<p>Its full report is <code>full_report.html</code> in <code>${esc(report.folder)}</code>. It covers every clash between mods. The log only has the critical ones.</p>`
    : unchanged ? '<p>The mods had not changed since its last report, so it wrote no new one. The last one is still in the <code>RuntimeOCD_reports</code> folder, next to the logs.</p>' : '<p>The log ends before RuntimeOCD wrote its report.</p>';
  const table = report?.counts.length ? `<ol class="rows">${report.counts.map(([label, n]) => `<li><b>${plain(n)}</b><span>${esc(label)}${kinds[label] ? `<br><small class="soft">${esc(kinds[label].means)}</small>` : ''}</span></li>`).join('')}</ol>` : '';
  return where + table + (other.length ? `<p>Other lines it wrote:</p>${rows(other.map(o => ({...o, count: 1})))}` : '');
}
function setup(r) {
  const s = r.setup, list = [['Game', s.version], ['Played as', s.client === undefined ? '' : s.client ? 'Player on a server' : /Server/.test(s.build) ? 'Dedicated server' : 'Single player or host'], ['World', s.world],
    ['Mods', `${count(r.mods.length, 'mod')}, ${r.mods.filter(m => m.dll).length} with code`], ['RuntimeOCD', r.ocd.version || 'Not installed'], ['Anti-cheat', s.eac && (s.eac === 'True' ? 'On' : 'Off')],
    ...['OS', 'CPU', 'RAM', 'GPU', 'Graphics API'].map(k => [k === 'Graphics API' ? 'Graphics' : k, s.system[k]]), ['Log', `${count(r.lines, 'line')}, ${(r.size / 1e6).toFixed(1)} MB`]];
  return `<dl class="sheet">${list.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
}
function modList(r) {
  const groups = new Map();
  for (const {folder: name, reason} of r.notLoaded) groups.set(reason, [...(groups.get(reason) || []), name]);
  return [...groups].map(([reason, list]) => `<p><b>${list.map(esc).join(', ')}</b><br><span class="soft">Did not load. ${list.length > 1 ? 'Each' : 'It'} ${esc(reason)}.</span></p>`).join('')
    + `<input type="search" class="key-search" id="find-mod" placeholder="Find a mod" aria-label="Find a mod"><ol class="modlist" id="modlist">${r.mods.map(m => `<li>${modName(m)} <small>${esc(m.version)}${about(r, m.name).folder ? `, folder ${esc(m.folder)}` : ''}</small></li>`).join('')}</ol>`;
}

let change = null;
function changes() {
  if (!change) return '';
  const list = (title, items) => items.length ? `<h3>${title}</h3><ul>${items.map(t => `<li>${t}</li>`).join('')}</ul>` : '';
  const text = (change.game ? `<p>The game went from ${esc(change.game[0])} to ${esc(change.game[1])}.</p>` : '')
    + list('Added', change.added.map(m => `${modName(m)} <small class="soft">${esc(m.version)}</small>`)) + list('Removed', change.removed.map(modName))
    + list('Updated', change.updated.map(m => `${modName(m)} <small class="soft">${esc(m.from)} to ${esc(m.to)}</small>`));
  return (text || '<p>Both logs have the same mods in the same versions, and the same game version. A setting, a config file or the save itself may have changed.</p>')
    + (change.fresh.length ? `<p class="fresh">${count(change.fresh.length, 'problem')} above ${change.fresh.length === 1 ? 'is' : 'are'} not in the older log.</p>` : '');
}

function show() {
  const r = result, fresh = new Set(change?.fresh);
  const main = r.findings.filter(f => f.severity !== 'info' && f.severity !== 'low'), rest = r.findings.filter(f => !main.includes(f));
  $('start').hidden = true;
  $('result').hidden = false;
  $('result').innerHTML = `<p class="verdict" id="verdict" tabindex="-1">${esc(verdict(r))}</p><p class="ending">${esc(ending(r))}</p>
  <div class="acts"><button type="button" class="main" id="copy">Copy a summary</button><button type="button" id="save">Save a small log</button><button type="button" id="again">Read another log</button></div>
  <p class="ending">The summary is short enough for a Discord message. The small log ${r.small.length < r.size * .8 ? `is ${(r.small.length / 1e6).toFixed(1)} MB instead of ${(r.size / 1e6).toFixed(1)} MB, because it counts repeats instead of listing them` : 'counts repeats instead of listing them'}. Both hide your Windows user name, IP addresses and account ids. Read them before you post them, because mods can log names in ways LogOCD does not know.</p>
  ${main.length ? `<h2>What to look at first</h2>${main.map(f => finding(f, fresh)).join('')}` : ''}
  <div class="older"><h2>Did it work before?</h2><p>Add a log from when the game still worked, to see which mods were added, removed or updated since then.</p><label><input type="file" id="older" accept=".txt,.log,text/plain">${change ? 'Choose a different older log' : 'Choose the older log'}</label><div id="changes">${changes()}</div></div>
  <h2>The game and this computer</h2>${setup(r)}
  <h2>Everything else</h2>
  ${section('For reference', count(rest.length, 'entry', 'entries'), rest.map(f => finding(f, fresh)).join(''))}
  ${section('Other errors', count(r.errors.length, 'kind'), r.errors.length && '<p class="soft">The log marks these as errors. Many games run fine with some of them.</p>' + rows(r.errors))}
  ${section('Warnings', count(r.warnings.length, 'kind'), r.warnings.length && rows(r.warnings))}
  ${section('Harmless', count(r.harmless.length, 'kind'), r.harmless.length && rows(r.harmless))}
  ${section('RuntimeOCD', r.ocd.version || 'not installed', ocd(r))}
  ${section('Mods', `${r.mods.length} loaded${r.notLoaded.length ? `, ${count(r.notLoaded.length, 'folder')} did not` : ''}`, modList(r))}`;

  $('copy').onclick = async e => {
    const text = summary(r), button = e.currentTarget;
    try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; }
    catch {
      const box = document.createElement('textarea');
      box.value = text;
      button.after(box);
      box.select();
      button.textContent = document.execCommand('copy') ? 'Copied' : 'Could not copy';
      box.remove();
    }
    setTimeout(() => { button.textContent = 'Copy a summary'; }, 2500);
  };
  $('save').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([r.small], {type: 'text/plain'}));
    a.download = `small_log_${(r.first || 'log').replace(/[:T]/g, '-')}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  $('again').onclick = () => { result = change = null; $('result').hidden = true; $('result').textContent = ''; $('start').hidden = false; $('file').value = ''; $('file').focus(); };
  $('older').onchange = e => read(e.target.files[0], older => { change = compare(older, r); show(); $('older').focus(); $('changes').scrollIntoView({block: 'center'}); });
  $('find-mod').oninput = e => { const q = e.target.value.toLowerCase(); for (const li of $('modlist').children) li.hidden = !li.textContent.toLowerCase().includes(q); };
}
function open(file) {
  read(file, value => { result = value; change = null; show(); $('verdict').focus({preventScroll: true}); scrollTo(0, 0); });
}

$('file').onchange = e => open(e.target.files[0]);
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('over'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('over'); if (e.dataTransfer.files[0]) open(e.dataTransfer.files[0]); });
})();
