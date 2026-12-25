(() => {
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches && !reduce;
const wide = matchMedia('(min-width: 900px)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = t => 1 - Math.pow(1 - t, 3);
const de = root.lang === 'de', T = (en, ger) => de ? ger : en; // site.js serves both languages
const num = (x, d = 0) => x.toLocaleString(de ? 'de-DE' : 'en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
root.classList.add('js'); if (fine) root.classList.add('fine');
const F = {}; // which sections are near the screen; off-screen ones do no work

// Spring in Apple's terms: response (s) + damping ratio. Always moves from the live value.
const spring = (response = .4, damping = 1) => {
  const k = (2 * Math.PI / response) ** 2, c = 2 * damping * Math.sqrt(k);
  return { x: 0, v: 0, t: 0,
    step(dt) { this.v += (-k * (this.x - this.t) - c * this.v) * dt; this.x += this.v * dt; return this.x; },
    get rest() { return Math.abs(this.x - this.t) < .01 && Math.abs(this.v) < .01; } };
};

// ---------- grain: drawn once, then it is just a tiled bitmap ----------
{ const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), d = x.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255 | 0; d.data[i + 3] = 16; }
  x.putImageData(d, 0, 0); $('#grain').style.backgroundImage = `url(${c.toDataURL()})`; }

// ---------- project demos ----------
const demos = {
  vault: { html: `<label class="d-label" for="vk-in">${T('Enter confidential text', 'Vertraulichen Text eingeben')}</label><input class="d-input" id="vk-in" value="correct horse battery staple" autocomplete="off" spellcheck="false">
      <div class="d-out"><span class="d-label">Nonce</span><code id="vk-iv"></code><span class="d-label">${T('Ciphertext and tag', 'Chiffretext und Tag')}</span><code id="vk-ct"></code></div>
      <p class="d-note">${T('AES-256-GCM encryption, performed in your browser. The key is generated in this tab and never leaves it.', 'AES-256-GCM-Verschlüsselung direkt in Ihrem Browser. Der Schlüssel wird in diesem Tab erzeugt und verlässt ihn nicht.')}</p>`,
    init(el) { const inp = $('#vk-in', el), iv = $('#vk-iv', el), ct = $('#vk-ct', el), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(' ');
      if (!(window.crypto && crypto.subtle)) { ct.textContent = T('Encryption is not available in this view.', 'Die Verschlüsselung ist in dieser Ansicht nicht verfügbar.'); return; }
      const key = crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt']);
      const run = async () => { try { const n = crypto.getRandomValues(new Uint8Array(12));
        const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: n }, await key, new TextEncoder().encode(inp.value)); iv.textContent = hex(n); ct.textContent = hex(c); }
        catch (e) { ct.textContent = T('Encryption is not available in this view.', 'Die Verschlüsselung ist in dieser Ansicht nicht verfügbar.'); } };
      inp.addEventListener('input', run); run(); } },
  slot: { html: `<div class="d-tabs" role="group" aria-label="${T('Storage strategy', 'Lagerplatzstrategie')}"><button data-m="0" class="on">${T('Random allocation', 'Zufällige Belegung')}</button><button data-m="1">${T('By demand', 'Nach Nachfrage')}</button></div>
      <div class="bins" id="bins"></div>
      <div class="d-stat"><span class="d-label">${T('Average distance per pick', 'Durchschnittliche Strecke pro Pick')}</span><b id="walk"></b><i id="save"></i></div>
      <p class="d-note">${T('Simplified model with 60 storage locations and the depot at the bottom left. Brighter fields indicate higher demand.', 'Vereinfachtes Modell mit 60 Lagerplätzen und dem Depot unten links. Hellere Felder stehen für höhere Nachfrage.')}</p>`,
    init(el) { const C = 12, R = 5, N = 60, bins = $('#bins', el), walk = $('#walk', el), save = $('#save', el);
      const pop = [...Array(N)].map((_, i) => 1 / (i + 1)), tot = pop.reduce((a, b) => a + b);
      const dist = c => (c % C) + (R - 1 - (c / C | 0)) + 1, ids = () => [...Array(N).keys()];
      let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
      const rand = ids(); for (let i = N - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [rand[i], rand[j]] = [rand[j], rand[i]]; }
      const lay = [rand, ids().sort((a, b) => dist(a) - dist(b))]; // lay[mode][item] = bin
      const avg = m => pop.reduce((t, p, i) => t + p * 2 * dist(lay[m][i]), 0) / tot;
      bins.innerHTML = '<i></i>'.repeat(N) + '<b class="picker"></b>'; const cells = $$('i', bins), pk = $('.picker', bins); let mode = 0;
      const draw = () => { lay[mode].forEach((cell, item) => cells[cell].style.setProperty('--o', (.1 + .9 * Math.sqrt(pop[item])).toFixed(2)));
        walk.textContent = num(avg(mode), 1) + T(' steps', ' Schritte'); save.textContent = mode ? Math.round((1 - avg(1) / avg(0)) * 100) + T('% shorter than random allocation', ' % kürzer als bei zufälliger Belegung') : T('High-demand items are distributed at random', 'Stark nachgefragte Artikel sind zufällig verteilt'); };
      $$('.d-tabs button', el).forEach(b => b.addEventListener('click', () => { mode = +b.dataset.m; $$('.d-tabs button', el).forEach(x => x.classList.toggle('on', x === b)); draw(); }));
      draw(); pk.style.transform = `translate(0px,${R * 30}px)`;
      let out = false; if (!reduce) setInterval(() => { if (!F.work || document.hidden) return; out = !out;
        if (!out) { pk.style.transform = `translate(0px,${bins.offsetHeight}px)`; return; }
        let r = Math.random() * tot, i = 0; while ((r -= pop[i]) > 0 && i < N - 1) i++;
        const c = cells[lay[mode][i]]; pk.style.transform = `translate(${c.offsetLeft + c.offsetWidth / 2}px,${c.offsetTop + c.offsetHeight / 2}px)`; }, 1000); } },
  shift: { html: `<div class="d-row"><label><span class="d-label">${T('End of late shift', 'Ende der Spätschicht')}</span><input class="d-input" type="time" id="sh-a" value="22:00"></label>
      <label><span class="d-label">${T('Start of next shift', 'Beginn der nächsten Schicht')}</span><input class="d-input" type="time" id="sh-b" value="06:00"></label></div>
      <p class="verdict" id="sh-v" aria-live="polite"></p><p class="d-note" id="sh-n"></p>`,
    init(el) { const a = $('#sh-a', el), b = $('#sh-b', el), v = $('#sh-v', el), n = $('#sh-n', el), m = t => { const [h, mi] = t.split(':').map(Number); return h * 60 + mi; };
      const run = () => { let gap = m(b.value) - m(a.value); if (gap <= 0) gap += 1440; const h = Math.floor(gap / 60), mm = String(gap % 60).padStart(2, '0'), ok = gap >= 660;
        v.textContent = T(`${h}:${mm} hours of rest`, `${h}:${mm} Stunden Ruhezeit`); v.className = 'verdict ' + (ok ? 'good' : 'bad');
        n.textContent = ok ? T('Complies with the 11-hour rest period required by § 5 ArbZG.', 'Die Ruhezeit von 11 Stunden nach § 5 ArbZG ist eingehalten.') : T(`§ 5 Abs. 1 ArbZG: the rest period is ${Math.floor((660 - gap) / 60)}:${String((660 - gap) % 60).padStart(2, '0')} hours too short. The complete tool also checks breaks, daily working hours, Sundays and night work.`, `§ 5 Abs. 1 ArbZG: Die Ruhezeit ist um ${Math.floor((660 - gap) / 60)}:${String((660 - gap) % 60).padStart(2, '0')} Stunden zu kurz. Das vollständige Werkzeug prüft auch Pausen, tägliche Arbeitszeiten, Sonntage und Nachtarbeit.`); };
      a.addEventListener('input', run); b.addEventListener('input', run); run(); } },
  cap: { html: `<div class="d-row"><label><span class="d-label">${T('Requisition total in EUR', 'Gesamtbetrag der Anforderung in EUR')}</span><input class="d-input" type="number" min="0" step="50" id="cp-t" value="4800"></label></div>
      <div class="d-tabs" role="group" aria-label="${T('Approving user', 'Genehmigende Person')}"><button data-u="bob" class="on">${T('Bob, Approver', 'Bob, Approver')}</button><button data-u="carol">${T('Carol, Director', 'Carol, Director')}</button><button data-u="alice">${T('Alice, Requester', 'Alice, Requester')}</button></div>
      <ul class="finds cap-out" id="cp-out" aria-live="polite"></ul>
      <p class="d-note">${T('Same approval matrix as the service: amounts below EUR 1,000 are approved automatically, amounts from EUR 25,000 require a Director. Alice submitted this requisition and therefore cannot approve it.', 'Gleiche Genehmigungsmatrix wie im Dienst: Beträge unter 1.000 EUR werden automatisch genehmigt, ab 25.000 EUR ist die Rolle Director erforderlich. Alice hat die Anforderung gestellt und kann sie daher nicht genehmigen.')}</p>`,
    init(el) { const t = $('#cp-t', el), out = $('#cp-out', el); let u = 'bob';
      const roles = { bob: ['Approver'], carol: ['Approver', 'Director'], alice: ['Requester'] };
      const draw = () => { const v = Math.max(0, +t.value || 0), need = v < 1000 ? null : v < 25000 ? 'Approver' : 'Director';
        const rows = [['l', 'SUBMIT', need ? T(`Total of EUR ${num(v)}, routed to role ${need}`, `Betrag von ${num(v)} EUR, weitergeleitet an die Rolle ${need}`) : T(`Total of EUR ${num(v)}, no approval required`, `Betrag von ${num(v)} EUR, keine Genehmigung erforderlich`)]];
        if (!need) rows.push(['l', 'DONE', T('Approved automatically and recorded in the audit trail', 'Automatisch genehmigt und im Prüfprotokoll erfasst')]);
        else if (u === 'alice') rows.push(['h', '403', T('Requesters cannot approve their own requisitions', 'Eigene Anforderungen können nicht genehmigt werden')]);
        else if (!roles[u].includes(need)) rows.push(['h', '403', T(`This requisition requires the ${need} role`, `Diese Anforderung erfordert die Rolle ${need}`)]);
        else rows.push(['l', 'DONE', T(`Approved by ${u[0].toUpperCase() + u.slice(1)}. A second approval is refused (409)`, `Genehmigt durch ${u[0].toUpperCase() + u.slice(1)}. Eine zweite Genehmigung wird abgelehnt (409)`)]);
        out.innerHTML = rows.map(([c, k, x]) => `<li><span class="sev ${c}">${k}</span>${x}</li>`).join(''); };
      $$('.d-tabs button', el).forEach(b => b.addEventListener('click', () => { u = b.dataset.u; $$('.d-tabs button', el).forEach(x => x.classList.toggle('on', x === b)); draw(); }));
      t.addEventListener('input', draw); draw(); } },
  o2c: { html: `<div class="d-tabs" role="group" aria-label="${T('Key figure', 'Kennzahl')}"><button data-k="0" class="on">${T('On-time delivery', 'Liefertreue')}</button><button data-k="1">${T('Order to cash', 'Auftrag bis Rechnung')}</button></div>
      <div class="bars" id="oc-bars"></div><div class="bars-x" id="oc-x"></div>
      <div class="d-stat"><span class="d-label" id="oc-l"></span><b id="oc-v"></b><i id="oc-n"></i></div>
      <p class="d-note">${T('Results from the repository, based on 12 months of synthetic data in S/4HANA format. The three weakest months are highlighted in orange.', 'Ergebnisse aus dem Repository auf Basis von 12 Monaten synthetischer Daten im S/4HANA-Format. Die drei schwächsten Monate sind orange markiert.')}</p>`,
    init(el) { const D = [['N', 65.3, 16.5], ['D', 73.8, 14.9], ['J', 80.4, 15.8], ['F', 74.1, 15.5], ['M', 70.0, 15.2], ['A', 68.9, 15.2], ['M', 69.5, 15.8], ['J', 78.5, 16.1], ['J', 69.0, 16.1], ['A', 61.5, 15.2], ['S', 64.4, 16.8], ['O', 66.7, 17.8]];
      const bars = $('#oc-bars', el), lab = $('#oc-l', el), val = $('#oc-v', el), note = $('#oc-n', el); let k = 0;
      bars.innerHTML = D.map(() => '<i></i>').join(''); $('#oc-x', el).innerHTML = D.map(d => `<span>${d[0]}</span>`).join('');
      const draw = () => { const v = D.map(d => d[k + 1]), mx = Math.max(...v), avg = v.reduce((a, b) => a + b) / v.length;
        const order = v.map((x, i) => [x, i]).sort((a, b) => k ? b[0] - a[0] : a[0] - b[0]).slice(0, 3).map(p => p[1]);
        $$('i', bars).forEach((b, i) => { b.style.setProperty('--h', (v[i] / mx * 100).toFixed(1)); b.classList.toggle('lo', order.includes(i)); });
        lab.textContent = k ? T('Average number of days from order to final invoice', 'Durchschnittliche Tage vom Auftrag bis zur letzten Rechnung') : T('Orders delivered in full by the requested date', 'Vollständig und termingerecht gelieferte Aufträge');
        val.textContent = num(avg, 1) + (k ? T(' days', ' Tage') : T('%', ' %')); note.textContent = k ? T('lower values are better', 'niedrigere Werte sind besser') : T('more than half of late orders included a partial delivery', 'mehr als die Hälfte der verspäteten Aufträge enthielt eine Teillieferung'); };
      $$('.d-tabs button', el).forEach(b => b.addEventListener('click', () => { k = +b.dataset.k; $$('.d-tabs button', el).forEach(x => x.classList.toggle('on', x === b)); draw(); }));
      draw(); } },
  sync: { html: `<span class="d-label">${T('Delta load, simulated in your browser', 'Delta-Ladevorgang, simuliert in Ihrem Browser')}</span><ul class="finds sync-log" id="sy-log" aria-live="polite"></ul><button class="d-btn" id="sy-r">${T('Run synchronisation', 'Synchronisation starten')}</button><p class="d-note">${T('The simulation follows the same steps as the deployed code, which runs on AWS every six hours against the SAP sandbox.', 'Die Simulation folgt denselben Schritten wie der bereitgestellte Code, der alle sechs Stunden auf AWS mit der SAP-Sandbox ausgeführt wird.')}</p>`,
    init(el) { const log = $('#sy-log', el), btn = $('#sy-r', el); let run = 0;
      const steps = [['GET', T('A_BusinessPartner: records created or changed since the last watermark, minus one day', 'A_BusinessPartner: seit der letzten Zeitmarke abzüglich eines Tages angelegte oder geänderte Datensätze')], ['429', T('Rate limit reached. Waiting for the Retry-After period, then retrying', 'Ratenbegrenzung erreicht. Wartezeit gemäß Retry-After, danach erneuter Versuch')], ['OK', T('Page 1: 100 partners. Continuing with the next page', 'Seite 1: 100 Partner. Weiter mit der nächsten Seite')], ['OK', T('Page 2: 37 partners', 'Seite 2: 37 Partner')], ['CHECK', T('2 partners rejected by the data-quality rules and retained for review', '2 Partner durch die Datenqualitätsregeln abgewiesen und zur Prüfung aufbewahrt')], ['WRITE', T('128 written to DynamoDB, 7 skipped because the stored version is newer', '128 in DynamoDB geschrieben, 7 übersprungen, da die gespeicherte Version neuer ist')], ['DONE', T('Raw data archived in S3. The watermark is updated only at this point', 'Rohdaten in S3 archiviert. Erst jetzt wird die Zeitmarke aktualisiert')]];
      const go = () => { const id = ++run; log.innerHTML = steps.map(([k, t]) => `<li style="visibility:hidden"><span class="sev ${k === '429' ? 'm' : 'l'}">${k}</span>${t}</li>`).join('');
        $$('li', log).forEach((li, i) => setTimeout(() => { if (id === run) li.style.visibility = ''; }, reduce ? 0 : i * 420)); };
      btn.addEventListener('click', go); go(); } },
  dawn: { html: `<div class="dawn" id="dawn"><i class="lit"></i><div class="arm"><i></i></div><i class="hill"></i><span>${T('Move the pointer across to raise the sun', 'Bewegen Sie den Zeiger, um die Sonne aufgehen zu lassen')}</span></div>`,
    init(el) { const d = $('#dawn', el); d.addEventListener('pointermove', e => { const r = d.getBoundingClientRect(), t = clamp((e.clientX - r.left) / r.width);
      d.style.setProperty('--t', t.toFixed(3)); d.style.setProperty('--g', (1 - Math.abs(t - .5) * 2).toFixed(3)); }); } }
};
const projs = $$('.proj'), projIn = $$('.proj-in'), projDim = $$('.proj-dim'), projP = projs.map(() => -1);
const build = el => { const d = demos[el.dataset.demo]; el.innerHTML = d.html; d.init(el);
  $$('.d-tabs button', el).forEach((b, i, all) => { const mark = () => all.forEach(x => x.setAttribute('aria-pressed', x.classList.contains('on'))); mark(); b.addEventListener('click', mark); }); };
$$('.proj .demo').forEach(build);
$$('.row').forEach(r => r.addEventListener('toggle', () => { const el = $('.demo', r);
  if (r.open && !el.firstChild) build(el); measure(); }));
if (fine) $$('.proj-core').forEach(c => c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); }));

// ---------- text splitting ----------
$$('.name>span').forEach((s, j) => s.innerHTML = [...s.textContent].map((c, i) => `<i style="--i:${i + j * 6}">${c}</i>`).join(''));
const st = $('#scrubtext'), keys = T(['accurate', 'data.'], ['korrekten', 'Daten']);
st.innerHTML = st.textContent.trim().split(/\s+/).map(w => `<span${keys.includes(w) ? ' class="k"' : ''}>${w}</span>`).join(' ');
const words = $$('span', st);

// ---------- layout cache: all reads happen here, never in the frame loop ----------
const nav = $('#nav'), hero = $('.hero'), heroIn = $('#heroIn'), heroDim = $('#heroDim'), heroCopy = $('#heroCopy'), nameEl = $('#name'), n1 = $('.n1'), n2 = $('.n2'),
  fig = $('#fig'), g1 = $('#g1'), stops = $('#stops'), stopEls = $$('.stop'), routeFill = $('#routeFill'), book = $('#book'), books = $$('.book-wrap .book'), big = $('#big'), writing = $('#writing'), contact = $('#contact');
let vw, vh, stackOn = false, M = {};
const top = el => el.getBoundingClientRect().top + scrollY;
function measure() {
  vw = root.clientWidth; vh = innerHeight;
  // fit the name: on wide screens leave a head-sized gap and stand the portrait in it
  nameEl.style.fontSize = '100px';
  const avail = nameEl.clientWidth, w1 = n1.offsetWidth, w2 = n2.offsetWidth, fh = fig.offsetHeight;
  if (wide.matches) { const fs = Math.min(100 * (avail - fh * .4) / (w1 + w2), vh * .36); nameEl.style.fontSize = fs + 'px';
    heroIn.style.setProperty('--fx', (nameEl.offsetLeft + w1 * fs / 100 + (avail - (w1 + w2) * fs / 100) / 2) + 'px'); }
  else { nameEl.style.fontSize = (98 * avail / Math.max(w1, w2)) + 'px'; heroIn.style.removeProperty('--fx'); }
  stackOn = wide.matches && vh >= 600 && !reduce; root.classList.toggle('stackon', stackOn);
  if (!stackOn) projIn.forEach((p, i) => { p.style.transform = ''; projDim[i].style.opacity = ''; projP[i] = -1; });
  const H = projs[0].offsetHeight, base = top(stack), gap = parseFloat(getComputedStyle(stack).rowGap) || 0;
  M = { st: [top(st), st.offsetHeight], stops: [top(stops), stops.offsetHeight], stopAt: stopEls.map(e => e.offsetTop / stops.offsetHeight),
    H, start: projs.map((p, i) => base + i * (H + gap) - (parseFloat(getComputedStyle(p).top) || 0)),
    wr: top(writing), ct: top(contact), doc: root.scrollHeight - vh };
  first = true;
}

// ---------- pointer ----------
let mx = innerWidth / 2, my = innerHeight / 2;
const cur = $('#cur'), curDot = $('i', cur), curLab = $('#curLab'), curTxt = $('b', curLab);
const cx = spring(.16, 1), cy = spring(.16, 1), cs = spring(.32, .7), hx = spring(.7, 1), hy = spring(.7, 1);
cx.x = cx.t = mx; cy.x = cy.t = my; cs.x = cs.t = 1;
const mags = [];
if (fine) {
  addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; cur.classList.add('live'); curLab.classList.add('live'); }, { passive: true });
  document.addEventListener('pointerover', e => {
    const t = e.target.closest('[data-cur],a,button,input'), lab = t && t.dataset.cur;
    curLab.classList.toggle('lab', !!lab); curTxt.textContent = lab || ''; cs.t = lab ? 4.2 : t ? .45 : 1;
  });
  $$('.magnet').forEach(el => {
    const m = { el, x: spring(.4, .55), y: spring(.4, .55) }; mags.push(m);
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect();
      m.x.t = (e.clientX - (r.left + r.width / 2 - m.x.x)) * .28; m.y.t = (e.clientY - (r.top + r.height / 2 - m.y.x)) * .28; });
    el.addEventListener('pointerleave', () => { m.x.t = m.y.t = 0; });
  });
}

// ---------- painters: transform and opacity only ----------
let sy = scrollY, heroOff = false, first = true, lastF = -1;
function heroPaint() {
  const p = clamp(sy / vh);
  if (p >= 1) { if (!heroOff) { hero.style.visibility = 'hidden'; heroOff = true; } return; }
  if (heroOff) { hero.style.visibility = ''; heroOff = false; }
  if (reduce) return;
  const px = hx.x, py = hy.x;
  heroIn.style.transform = `translate3d(0,${-p * vh * .1}px,0) scale(${1 - .06 * p})`;
  heroDim.style.opacity = p * .85; heroCopy.style.opacity = 1 - clamp(p * 2.2);
  n1.style.transform = `translate3d(${-p * vw * .06 - px * 18}px,${-p * vh * .06 - py * 10}px,0)`;
  n2.style.transform = `translate3d(${p * vw * .06 - px * 18}px,${-p * vh * .06 - py * 10}px,0)`;
  fig.style.transform = `translate3d(${px * 12}px,${py * 7 + p * vh * .05}px,0)`;
  g1.style.transform = `translate3d(${px * -34}px,${py * -22}px,0)`;
}
function bookPaint() {
  const p = clamp((sy + vh - M.wr) / (vh * .95));
  const t = `rotateY(${-70 + 44 * ease(p) + hx.x * 14}deg) rotateX(${6 - hy.x * 7}deg)`;
  books.forEach(b => { b.style.transform = t; });
}
function scrollPaint() {
  nav.style.setProperty('--p', clamp(sy / M.doc).toFixed(4));
  heroPaint();
  if (F.about && !reduce) { // words light up in reading order
    const f = clamp((sy + vh * .85 - M.st[0]) / (M.st[1] + vh * .3)) * (words.length + 6);
    if (f !== lastF) { lastF = f; for (let i = 0; i < words.length; i++) { const o = (.5 + .5 * clamp((f - i) / 6)).toFixed(2); if (words[i]._o !== o) words[i].style.opacity = words[i]._o = o; } }
  }
  if (stackOn && F.work) for (let i = 0; i < projs.length - 1; i++) { // each card sinks back as the next one lands on it
    const p = clamp((sy - (M.start[i + 1] - M.H)) / M.H);
    if (p !== projP[i]) { projP[i] = p; projIn[i].style.transform = `scale(${1 - .05 * p})`; projDim[i].style.opacity = p * .6; }
  }
  if (F.path) { const rp = clamp((sy + vh * .6 - M.stops[0]) / M.stops[1]); routeFill.style.transform = `scaleY(${rp})`; stopEls.forEach((s, i) => s.classList.toggle('on', rp >= M.stopAt[i] + .01)); }
  if (F.writing && !reduce) bookPaint();
  if (F.contact && !reduce) big.style.transform = `scale(${.76 + .24 * ease(clamp((sy + vh - M.ct) / (vh * .8)))})`;
}

// ---------- one clock. It only paints when scroll, pointer or a spring is actually moving ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(.033, (now - last) / 1000) || .016; last = now;
  const y = scrollY;
  let scr = first; const d = y - sy;
  if (Math.abs(d) > .25) { sy += d * (reduce ? 1 : Math.min(1, dt * 12)); scr = true; } else if (d) { sy = y; scr = true; }
  let ptr = false;
  if (fine) {
    cx.t = mx; cy.t = my; hx.t = (mx / vw - .5) * 2; hy.t = (my / vh - .5) * 2;
    if (!(cx.rest && cy.rest && cs.rest && hx.rest && hy.rest)) { ptr = true; hx.step(dt); hy.step(dt);
      const t = `translate3d(${cx.step(dt)}px,${cy.step(dt)}px,0)`; cur.style.transform = curLab.style.transform = t; curDot.style.transform = `scale(${cs.step(dt)})`; }
    for (const m of mags) if (!(m.x.rest && m.y.rest)) m.el.style.transform = `translate3d(${m.x.step(dt)}px,${m.y.step(dt)}px,0)`;
  }
  if (scr) scrollPaint(); else if (ptr) { heroPaint(); if (F.writing) bookPaint(); }
  first = false; requestAnimationFrame(frame);
}

// ---------- observers, menu, anchors, clock ----------
const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; e.target.classList.add('in');
  io.unobserve(e.target); }), { threshold: .15 });
$$('[data-r],.mask').forEach(e => io.observe(e));
const near = new IntersectionObserver(es => es.forEach(e => { F[e.target.dataset.f] = e.isIntersecting; first = true; }), { rootMargin: '20% 0px' });
$$('[data-f]').forEach(e => near.observe(e));

const burger = $('#burger');
const setMenu = on => { root.classList.toggle('menu-open', on); burger.setAttribute('aria-expanded', on); };
burger.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const t = $(a.getAttribute('href')); if (!t) return;
  e.preventDefault(); setMenu(false); scrollTo({ top: t.id === 'top' ? 0 : top(t), behavior: reduce ? 'auto' : 'smooth' });
});


// the language link keeps the reader in the same section
$('#lang').addEventListener('click', e => { const at = $$('section[id]').filter(x => top(x) <= scrollY + vh / 2).pop(); e.currentTarget.hash = at && at.id !== 'top' ? at.id : ''; });
addEventListener('load', () => { const t = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (t && t.id !== 'top') scrollTo({ top: top(t), behavior: 'instant' }); });

measure(); addEventListener('resize', measure); wide.addEventListener('change', measure);
if (document.fonts) document.fonts.ready.then(measure);
addEventListener('load', measure);
requestAnimationFrame(frame);
})();
