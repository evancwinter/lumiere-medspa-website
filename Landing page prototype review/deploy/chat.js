/*
 * Lumière's website chat: Claire, answering for the demo practice.
 *
 * Winter Growth Systems' own chat (2026-11-29), in place of the Voiceflow widget. It talks to
 * the same `receptionist` function as the wintergrowthsystems.com demo, persona `lumiere`,
 * which holds the model key, the monthly cap and the per-visitor limit. Nothing is fetched
 * until a visitor sends a message, and the page keeps the conversation only until she leaves.
 *
 * Replies are written as text: only a bare https URL or an email address becomes a link. When
 * the chat cannot answer (over its cap, the model down, the request lost) it still says what
 * to do: call, or use the Book your appointment button.
 *
 * The nudge the Voiceflow version had is kept: a few seconds in, once per browser session, a
 * soft chime, a red "1" on the launcher and one bubble. Sound waits for the visitor's first
 * interaction, as browsers require.
 */
(function () {
  var ENDPOINT = 'https://vsueuqtzhbhrtrzjygzz.supabase.co/functions/v1/receptionist';
  var PERSONA = 'lumiere';
  var GREETING = "Hi, I'm Claire at Lumière. Ask me about a treatment, or what it costs.";
  var OFFLINE = 'I could not reach the chat just now. Call us at (843) 555-0142 and the front desk will help.';
  var NUDGE = 'Question about treatments or pricing? Happy to help.';
  var MAX_TURNS = 20;
  var LINK = /(https:\/\/[^\s<>"')]+[^\s<>"').,?!]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) n.setAttribute(k, attrs[k]);
    (kids || []).forEach(function (c) { n.append(c); });
    return n;
  }

  function write(p, text) {
    var at = 0;
    text.replace(LINK, function (found, _g, i) {
      if (i > at) p.append(text.slice(at, i));
      var a = el('a', { href: found.indexOf('https://') === 0 ? found : 'mailto:' + found });
      if (found.indexOf('https://') === 0) { a.target = '_blank'; a.rel = 'noopener'; }
      a.textContent = found;
      p.append(a);
      at = i + found.length;
      return found;
    });
    if (at < text.length) p.append(text.slice(at));
  }

  var avatar = function () { return el('img', { src: '/claire.svg', alt: '', width: '40', height: '40' }); };
  var closeIcon = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

  var root = el('div', { id: 'lum-chat' });
  var launch = el('button', { type: 'button', class: 'lum-launch', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' }, [avatar(), 'Ask Claire']);
  var bubble = el('p', { class: 'lum-bubble', hidden: '' }, [NUDGE]);
  var log = el('div', { class: 'lum-log', role: 'log', 'aria-live': 'polite', 'aria-label': 'Conversation with Claire' });
  var box = el('textarea', { id: 'lum-chat-message', rows: '1', maxlength: '600', placeholder: 'Type your question', autocomplete: 'off' });
  var send = el('button', { type: 'button', class: 'lum-send' }, ['Send']);
  var close = el('button', { type: 'button', class: 'lum-close', 'aria-label': 'Close the chat' });
  close.innerHTML = closeIcon; // a fixed icon, never text from the chat
  var title = el('p', { id: 'lum-chat-title' }, ['Claire', el('span', {}, ['Lumière front desk'])]);
  var panel = el('div', { class: 'lum-panel', role: 'dialog', 'aria-labelledby': 'lum-chat-title', hidden: '' }, [
    el('div', { class: 'lum-head' }, [avatar(), title, close]),
    log,
    el('div', { class: 'lum-compose', role: 'group', 'aria-label': 'Send a message' }, [
      el('label', { class: 'lum-sr', for: 'lum-chat-message' }, ['Your message']),
      box,
      send,
    ]),
    el('p', { class: 'lum-note' }, ['A demo assistant. Please keep health details for your provider.']),
  ]);
  root.append(launch, bubble, panel);

  var turns = [];
  var busy = false;

  function add(who, text, extra) {
    var p = el('p', { class: 'lum-msg lum-' + who + (extra ? ' ' + extra : '') });
    if (who === 'them') write(p, text); else p.textContent = text;
    log.append(p);
    log.scrollTop = log.scrollHeight;
    return p;
  }
  add('them', GREETING);

  function open() {
    panel.hidden = false;
    bubble.hidden = true;
    launch.classList.remove('lum-unread');
    launch.setAttribute('aria-expanded', 'true');
    box.focus();
  }
  function shut() {
    panel.hidden = true;
    launch.setAttribute('aria-expanded', 'false');
    launch.focus();
  }
  launch.addEventListener('click', open);
  bubble.addEventListener('click', open);
  close.addEventListener('click', shut);
  panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') shut(); });

  function grow() {
    if (!box.value) { box.style.height = ''; return; }
    box.style.height = 'auto';
    box.style.height = Math.min(box.scrollHeight, 128) + 'px';
  }
  box.addEventListener('input', function () { box.removeAttribute('aria-invalid'); grow(); });
  box.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
  });
  send.addEventListener('click', submit);

  function submit() {
    if (busy) return;
    var text = box.value.trim();
    if (!text) { box.setAttribute('aria-invalid', 'true'); box.focus(); return; }
    busy = true;
    send.disabled = true;
    add('me', text);
    turns.push({ role: 'user', content: text });
    box.value = '';
    grow();
    var typing = add('them', 'Claire is typing', 'lum-typing');

    var recent = turns.slice(-MAX_TURNS);
    while (recent.length && recent[0].role !== 'user') recent = recent.slice(1);

    var done = function (reply, answered) {
      typing.remove();
      add('them', reply);
      if (answered) turns.push({ role: 'assistant', content: reply }); else turns.pop();
      busy = false;
      send.disabled = false;
      box.focus();
    };
    var timer = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined;
    fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ persona: PERSONA, messages: recent }),
      signal: timer,
    })
      .then(function (r) { return r.json(); })
      .then(function (out) {
        if (out && typeof out.reply === 'string' && out.reply) done(out.reply, out.state === 'ok');
        else done(OFFLINE, false);
      })
      .catch(function () { done(OFFLINE, false); });
  }

  function nudge() {
    var KEY = 'lumiere-nudged';
    try { if (sessionStorage.getItem(KEY)) return; } catch (e) {}
    setTimeout(function () {
      if (!panel.hidden) return;
      try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
      launch.classList.add('lum-unread');
      bubble.hidden = false;
      var chime = new Audio(window.location.origin + '/chime.wav');
      chime.volume = 0.35;
      var p = chime.play();
      if (p && p.catch) {
        p.catch(function () {
          var events = ['pointerdown', 'keydown', 'scroll'];
          var fire = function () {
            chime.play().catch(function () {});
            events.forEach(function (ev) { window.removeEventListener(ev, fire); });
          };
          events.forEach(function (ev) { window.addEventListener(ev, fire, { passive: true }); });
        });
      }
    }, 4000);
  }

  function mount() { document.body.append(root); nudge(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
