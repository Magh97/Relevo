/* Tablero · app.js — JS básico de la maqueta (sin dependencias, offline).
   Interacciones: menús/popovers, diálogos, mover/bloquear/desbloquear tarjetas,
   arrastrar como atajo, crear/editar/reasignar, confirmación destructiva,
   copiar enlace, tabs, solicitudes, polling textual y toasts. */
(function () {
  'use strict';

  var COL_NAMES = {
    'todo': 'To-do',
    'in-progress': 'In Progress',
    'blocked': 'Blocked',
    'completed': 'Completed'
  };

  var activeCard = null;
  var pendingConfirm = null;
  var dragCard = null;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- Iconos (sprite inline) ---------- */

  function injectSprite() {
    if (!window.TABLERO_ICONS) return;
    var holder = document.createElement('div');
    holder.innerHTML = window.TABLERO_ICONS;
    document.body.insertBefore(holder, document.body.firstChild);
  }

  /* ---------- Toast (vidrio) ---------- */

  function toast(msg) {
    if (!msg) return;
    var region = document.getElementById('toast-region');
    if (!region) {
      region = document.createElement('div');
      region.id = 'toast-region';
      region.className = 'toast-region';
      region.setAttribute('aria-live', 'polite');
      document.body.appendChild(region);
    }
    var t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    t.textContent = msg;
    region.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 4800);
  }
  window.tableroToast = toast;

  /* ---------- Menús y popovers ---------- */

  function closeAllMenus(except) {
    $all('[data-menu-btn]').forEach(function (btn) {
      var pop = document.getElementById(btn.getAttribute('aria-controls'));
      if (pop && pop !== except) {
        btn.setAttribute('aria-expanded', 'false');
        pop.hidden = true;
      }
    });
    $all('details.menu[open]').forEach(function (d) {
      if (!except || !d.contains(except)) d.open = false;
    });
  }

  function initMenus() {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-menu-btn]');
      if (btn) {
        var pop = document.getElementById(btn.getAttribute('aria-controls'));
        if (!pop) return;
        var wasOpen = btn.getAttribute('aria-expanded') === 'true';
        closeAllMenus();
        if (!wasOpen) {
          btn.setAttribute('aria-expanded', 'true');
          pop.hidden = false;
          var first = pop.querySelector('a, button');
          if (first) first.focus();
        }
        e.preventDefault();
        return;
      }
      if (!(e.target.closest && (e.target.closest('.popover') || e.target.closest('details.menu')))) {
        closeAllMenus();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      var openPop = $all('.popover').filter(function (p) { return !p.hidden; })[0];
      if (openPop) {
        var owner = document.querySelector('[aria-controls="' + openPop.id + '"]');
        openPop.hidden = true;
        if (owner) { owner.setAttribute('aria-expanded', 'false'); owner.focus(); }
      }
      $all('details.menu[open]').forEach(function (d) {
        var summary = d.querySelector('summary');
        var inside = d.contains(document.activeElement);
        d.open = false;
        if (inside && summary) summary.focus();
      });
    });
  }

  /* ---------- Diálogos ---------- */

  function dlRow(dl, term, value) {
    var dt = document.createElement('dt');
    dt.textContent = term;
    var dd = document.createElement('dd');
    if (typeof value === 'string') dd.textContent = value;
    else if (value) dd.appendChild(value);
    dl.appendChild(dt);
    dl.appendChild(dd);
  }

  function fillCardDialog(opener) {
    var card = opener.closest('.card');
    if (!card) return;
    activeCard = card;
    var title = $('#card-dialog-title');
    var desc = $('#card-dialog-desc');
    var dl = $('#card-dialog-dl');
    if (!title || !desc || !dl) return;

    title.textContent = card.dataset.title || 'Detalle de tarjeta';
    var descText = card.dataset.desc || '';
    desc.textContent = descText || 'Sin descripción.';
    dl.innerHTML = '';

    var col = card.closest('.column');
    dlRow(dl, 'ID', card.dataset.cardId || '—');
    dlRow(dl, 'Estado', col ? (COL_NAMES[col.dataset.col] || '—') : '—');
    dlRow(dl, 'Categoría', card.dataset.category || 'Sin categoría');
    dlRow(dl, 'Responsable', card.dataset.assignee || 'Sin responsable');

    if (card.classList.contains('card--blocked')) {
      var tag = document.createElement('span');
      tag.className = 'tag tag--blocked';
      tag.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-lock"></use></svg> Bloqueada';
      dlRow(dl, 'Bloqueo', tag);
      dlRow(dl, 'Motivo', card.dataset.blockedMotive || '—');
      dlRow(dl, 'Columna de origen', COL_NAMES[card.dataset.origin] || '—');
    }
  }

  function fillEditDialog(opener) {
    var card = opener.closest('.card');
    if (!card) return;
    activeCard = card;
    var f = $('#edit-form');
    if (!f) return;
    $('#edit-title').value = card.dataset.title || '';
    $('#edit-desc').value = card.dataset.desc || '';
    var sel = $('#edit-category');
    var cat = card.dataset.category || '';
    sel.value = cat;
    if (sel.value !== cat) sel.value = '';
    if (sel._combo) sel._combo.refresh();
  }

  function fillReassignDialog(opener) {
    var card = opener.closest('.card');
    if (!card) return;
    activeCard = card;
    var sel = $('#reassign-select');
    if (!sel) return;
    var who = card.dataset.assignee || '';
    sel.value = who;
    if (sel.value !== who) sel.value = '';
    if (sel._combo) sel._combo.refresh();
  }

  function prepareNewCard(dialog, opener) {
    var board = document.querySelector('[data-board-role]');
    var role = board ? board.getAttribute('data-board-role') : 'member';
    var field = $('#new-responsable-field');
    if (field) field.hidden = (role !== 'lead');
    var form = $('#new-card-form');
    if (form) form.reset();
  }

  function initDialogs() {
    document.addEventListener('click', function (e) {
      var opener = e.target.closest && e.target.closest('[data-dialog-open]');
      if (opener) {
        var dlg = document.getElementById(opener.getAttribute('data-dialog-open'));
        if (dlg && typeof dlg.showModal === 'function') {
          if (dlg.id === 'card-dialog') fillCardDialog(opener);
          else if (dlg.id === 'edit-dialog') fillEditDialog(opener);
          else if (dlg.id === 'reassign-dialog') fillReassignDialog(opener);
          else if (dlg.id === 'new-card-dialog') prepareNewCard(dlg, opener);
          dlg.showModal();
        }
        e.preventDefault();
        return;
      }
      var closer = e.target.closest && e.target.closest('[data-dialog-close]');
      if (closer) {
        var d = closer.closest('dialog');
        if (d) d.close();
      }
    });

    document.addEventListener('click', function (e) {
      if (e.target && e.target.tagName === 'DIALOG') {
        var r = e.target.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
          e.target.close();
        }
      }
    });
  }

  /* ---------- Tablero: contar, mover, bloquear, desbloquear ---------- */

  function recalcCounts() {
    $all('.column').forEach(function (col) {
      var n = col.querySelectorAll('.card').length;
      var c = col.querySelector('[data-count]');
      if (c) c.textContent = String(n);
      var empty = col.querySelector('.empty-column');
      if (empty) empty.hidden = n > 0;
    });
  }

  function showUpdated(card) {
    if (!card) return;
    card.classList.add('is-updated');
    setTimeout(function () { card.classList.remove('is-updated'); }, 1800);
  }

  function moveCard(card, targetCol) {
    var body = document.querySelector('#col-' + targetCol + ' .column__body');
    if (!body) return false;
    body.appendChild(card);
    return true;
  }

  function openBlockForm(card) {
    if (!card) return;
    var form = card.querySelector('[data-block-form]');
    if (!form) return;
    var menu = card.querySelector('details.menu');
    if (menu) menu.open = false;
    form.hidden = false;
    var ta = form.querySelector('textarea');
    if (ta) { ta.value = ''; ta.focus(); }
  }

  function updateBlockedUI(card, blocked) {
    card.classList.toggle('card--blocked', blocked);
    var tag = card.querySelector('.js-blocked-tag');
    var reason = card.querySelector('.js-blocked-reason');
    var unlock = card.querySelector('[data-unlock]');
    var menu = card.querySelector('details.menu');
    var blockBtn = card.querySelector('[data-block-btn]');
    if (tag) tag.hidden = !blocked;
    if (reason) {
      reason.hidden = !blocked;
      reason.textContent = blocked ? ('Motivo: ' + (card.dataset.blockedMotive || '')) : '';
    }
    if (unlock) unlock.hidden = !blocked;
    if (menu) menu.hidden = blocked;
    if (blockBtn) blockBtn.hidden = blocked;
  }

  function requestMove(card, targetCol) {
    if (!card || !targetCol) return;
    var col = card.closest('.column');
    var currentCol = col ? col.dataset.col : '';
    if (targetCol === currentCol) return;
    if (targetCol === 'blocked') {
      openBlockForm(card);
      return;
    }
    if (!moveCard(card, targetCol)) return;
    recalcCounts();
    showUpdated(card);
    toast('Tarjeta movida a ' + (COL_NAMES[targetCol] || targetCol) + '.');
  }

  function submitBlock(card, motivo) {
    var col = card.closest('.column');
    var currentCol = col ? col.dataset.col : 'todo';
    card.dataset.origin = currentCol;
    card.dataset.blockedMotive = motivo;
    var form = card.querySelector('[data-block-form]');
    if (form) { form.hidden = true; form.reset(); }
    moveCard(card, 'blocked');
    updateBlockedUI(card, true);
    recalcCounts();
    showUpdated(card);
    toast('Tarjeta bloqueada. Volverá a ' + (COL_NAMES[currentCol] || currentCol) + ' al desbloquearla.');
  }

  function unlockCard(card) {
    var origin = card.dataset.origin || 'todo';
    moveCard(card, origin);
    updateBlockedUI(card, false);
    recalcCounts();
    showUpdated(card);
    toast('Tarjeta desbloqueada. Volvió a ' + (COL_NAMES[origin] || origin) + '.');
  }

  function initBoard() {
    document.addEventListener('click', function (e) {
      var moveBtn = e.target.closest && e.target.closest('[data-move-to]');
      if (moveBtn) {
        var card = moveBtn.closest('.card');
        var menu = moveBtn.closest('details');
        if (menu) menu.open = false;
        requestMove(card, moveBtn.getAttribute('data-move-to'));
        e.preventDefault();
        return;
      }
      var blockBtn = e.target.closest && e.target.closest('[data-block-btn]');
      if (blockBtn) { openBlockForm(blockBtn.closest('.card')); return; }

      var cancelBtn = e.target.closest && e.target.closest('[data-block-cancel]');
      if (cancelBtn) {
        var c = cancelBtn.closest('.card');
        var f = c ? c.querySelector('[data-block-form]') : null;
        if (f) { f.hidden = true; f.reset(); }
        return;
      }
      var unlockBtn = e.target.closest && e.target.closest('[data-unlock]');
      if (unlockBtn) { unlockCard(unlockBtn.closest('.card')); return; }
    });

    /* Arrastrar como atajo (sólo tableros editables: las tarjetas son draggable) */
    document.addEventListener('dragstart', function (e) {
      var card = e.target.closest && e.target.closest('.card[draggable="true"]');
      if (!card || card.closest('[data-board-readonly]')) return;
      dragCard = card;
      card.classList.add('is-dragging');
      try {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', card.dataset.cardId || 'card');
      } catch (err) { /* sin dataTransfer */ }
    });
    document.addEventListener('dragend', function () {
      if (dragCard) dragCard.classList.remove('is-dragging');
      dragCard = null;
      $all('.column__body.is-dragover').forEach(function (b) { b.classList.remove('is-dragover'); });
    });
    document.addEventListener('dragover', function (e) {
      var body = e.target.closest && e.target.closest('.column__body');
      if (!body || !dragCard) return;
      if (dragCard.closest('[data-board-readonly]')) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch (err) { /* noop */ }
      body.classList.add('is-dragover');
    });
    document.addEventListener('dragleave', function (e) {
      var body = e.target.closest && e.target.closest('.column__body');
      if (body && !body.contains(e.relatedTarget)) body.classList.remove('is-dragover');
    });
    document.addEventListener('drop', function (e) {
      var body = e.target.closest && e.target.closest('.column__body');
      if (!body || !dragCard) return;
      e.preventDefault();
      body.classList.remove('is-dragover');
      var card = dragCard;
      dragCard = null;
      card.classList.remove('is-dragging');
      var col = body.closest('.column');
      if (col) requestMove(card, col.dataset.col);
    });
  }

  /* ---------- Formularios de tarjeta ---------- */

  function nextCardId() {
    var max = 1000;
    $all('.card[data-card-id]').forEach(function (c) {
      var m = /TAR-(\d+)/.exec(c.dataset.cardId || '');
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return 'TAR-' + (max + 1);
  }

  function createCardFromForm() {
    var tpl = document.getElementById('card-template');
    var form = $('#new-card-form');
    if (!tpl || !form) return null;
    var title = $('#new-title').value.trim();
    if (!title) return null;
    var desc = $('#new-desc').value.trim();
    var catSel = $('#new-category');
    var cat = catSel ? catSel.value : '';
    var board = document.querySelector('[data-board-role]');
    var role = board ? board.getAttribute('data-board-role') : 'member';
    var assignee = 'Valeria Méndez';
    if (role === 'lead') {
      var resp = $('#new-responsable');
      assignee = resp ? resp.value : '';
    }

    var card = tpl.content.firstElementChild.cloneNode(true);
    var id = nextCardId();
    card.dataset.cardId = id;
    card.dataset.title = title;
    card.dataset.desc = desc;
    card.dataset.category = cat;
    card.dataset.assignee = assignee;
    card.setAttribute('draggable', 'true');
    card.querySelector('.js-card-open').textContent = title;
    card.querySelector('.js-card-id').textContent = id;
    var catEl = card.querySelector('.js-card-cat');
    if (cat) { catEl.textContent = cat; catEl.hidden = false; } else { catEl.hidden = true; }
    var assigneeEl = card.querySelector('.js-card-assignee');
    assigneeEl.textContent = assignee ? ('Responsable: ' + assignee) : 'Sin responsable';

    var target = document.querySelector('#col-todo .column__body');
    if (!target) return null;
    target.appendChild(card);
    recalcCounts();
    showUpdated(card);
    return card;
  }

  function initForms() {
    document.addEventListener('submit', function (e) {
      var form = e.target;

      /* Bloqueo en línea */
      if (form.matches && form.matches('[data-block-form]')) {
        e.preventDefault();
        var ta = form.querySelector('textarea');
        var motivo = ta ? ta.value.trim() : '';
        if (!motivo) {
          if (ta) { ta.setCustomValidity('Se requiere un motivo para bloquear la tarjeta.'); ta.reportValidity(); ta.setCustomValidity(''); ta.focus(); }
          return;
        }
        submitBlock(form.closest('.card'), motivo);
        return;
      }

      /* Editar tarjeta */
      if (form.id === 'edit-form') {
        e.preventDefault();
        if (!activeCard) return;
        var title = $('#edit-title').value.trim();
        if (!title) return;
        var desc = $('#edit-desc').value.trim();
        var cat = $('#edit-category').value;
        activeCard.dataset.title = title;
        activeCard.dataset.desc = desc;
        activeCard.dataset.category = cat;
        activeCard.querySelector('.js-card-open').textContent = title;
        var catEl = activeCard.querySelector('.js-card-cat');
        if (cat) { catEl.textContent = cat; catEl.hidden = false; } else { catEl.hidden = true; }
        showUpdated(activeCard);
        var d1 = form.closest('dialog');
        if (d1) d1.close();
        toast('Cambios guardados.');
        return;
      }

      /* Reasignar responsable (lead) */
      if (form.id === 'reassign-form') {
        e.preventDefault();
        if (!activeCard) return;
        var sel = $('#reassign-select');
        var who = sel ? sel.value : '';
        activeCard.dataset.assignee = who;
        var aEl = activeCard.querySelector('.js-card-assignee');
        if (aEl) aEl.textContent = who ? ('Responsable: ' + who) : 'Sin responsable';
        showUpdated(activeCard);
        var d2 = form.closest('dialog');
        if (d2) d2.close();
        toast('Cambios guardados.');
        return;
      }

      /* Nueva tarjeta */
      if (form.id === 'new-card-form') {
        e.preventDefault();
        var created = createCardFromForm();
        if (!created) return;
        var d3 = form.closest('dialog');
        if (d3) d3.close();
        form.reset();
        toast('Cambios guardados.');
        var openBtn = created.querySelector('.js-card-open');
        if (openBtn) openBtn.focus();
        return;
      }

      /* Login: muestra carga y luego credenciales incorrectas */
      if (form.id === 'login-form') {
        e.preventDefault();
        var btn = $('#login-submit');
        var err = $('#login-error');
        var email = $('#login-email');
        var pass = $('#login-pass');
        if (btn && btn.disabled) return;
        if (err) err.hidden = true;
        if (btn) {
          btn.disabled = true;
          btn.setAttribute('aria-busy', 'true');
          btn.textContent = 'Ingresando…';
        }
        if (email) email.removeAttribute('aria-invalid');
        if (pass) pass.removeAttribute('aria-invalid');
        setTimeout(function () {
          if (btn) {
            btn.disabled = false;
            btn.removeAttribute('aria-busy');
            btn.textContent = 'Iniciar sesión';
          }
          if (err) err.hidden = false;
          if (email) email.setAttribute('aria-invalid', 'true');
          if (pass) pass.setAttribute('aria-invalid', 'true');
          if (err) err.focus();
        }, 700);
        return;
      }

      /* Formularios de demostración */
      if (form.hasAttribute('data-mock-form')) {
        e.preventDefault();
        var msg = form.getAttribute('data-toast') || 'Cambios guardados.';
        form.reset();
        var hostDialog = form.closest('dialog');
        if (hostDialog) hostDialog.close();
        toast(msg);
      }
    });
  }

  /* ---------- Confirmación destructiva (acento de seguridad) ---------- */

  function initConfirm() {
    var dlg = document.getElementById('confirm-dialog');
    if (!dlg) return;
    var okBtn = document.getElementById('confirm-ok');
    var cancelBtn = dlg.querySelector('[data-confirm-cancel]');

    document.addEventListener('click', function (e) {
      var trigger = e.target.closest && e.target.closest('[data-confirm]');
      if (!trigger) return;
      pendingConfirm = trigger;
      var title = document.getElementById('confirm-title');
      var text = document.getElementById('confirm-text');
      var label = document.getElementById('confirm-ok-label');
      if (title) title.textContent = trigger.getAttribute('data-title') || 'Confirmar acción';
      if (text) text.textContent = trigger.getAttribute('data-text') || '';
      if (label) label.textContent = trigger.getAttribute('data-label') || 'Confirmar';
      if (typeof dlg.showModal === 'function') dlg.showModal();
      if (cancelBtn) cancelBtn.focus();
    });

    if (okBtn) {
      okBtn.addEventListener('click', function () {
        var t = pendingConfirm;
        pendingConfirm = null;
        dlg.close();
        if (!t) return;
        if (t.hasAttribute('data-remove-row')) {
          var row = document.querySelector(t.getAttribute('data-remove-row'));
          if (row) row.remove();
        }
        if (t.hasAttribute('data-mark-selector')) {
          var mark = document.querySelector(t.getAttribute('data-mark-selector'));
          if (mark) {
            mark.textContent = t.getAttribute('data-mark-text') || '';
            if (t.getAttribute('data-mark-class')) mark.className = t.getAttribute('data-mark-class');
          }
        }
        if (t.hasAttribute('data-hide-trigger')) t.hidden = true;
        toast(t.getAttribute('data-toast') || 'Cambios guardados.');
      });
    }
    if (cancelBtn) {
      cancelBtn.addEventListener('click', function () { pendingConfirm = null; dlg.close(); });
    }
  }

  /* ---------- Acciones simples y toggles ---------- */

  function applyEffect(el) {
    if (el.hasAttribute('data-remove-row')) {
      var row = document.querySelector(el.getAttribute('data-remove-row'));
      if (row) row.remove();
    }
    if (el.hasAttribute('data-mark-selector')) {
      var mark = document.querySelector(el.getAttribute('data-mark-selector'));
      if (mark) {
        mark.textContent = el.getAttribute('data-mark-text') || '';
        if (el.getAttribute('data-mark-class')) mark.className = el.getAttribute('data-mark-class');
      }
    }
    if (el.hasAttribute('data-hide-trigger')) el.hidden = true;
    toast(el.getAttribute('data-toast') || 'Cambios guardados.');
  }

  function initSimpleActions() {
    document.addEventListener('click', function (e) {
      var el = e.target.closest && e.target.closest('[data-simple-action]');
      if (el) { applyEffect(el); return; }

      var reqBtn = e.target.closest && e.target.closest('[data-request-action]');
      if (reqBtn) {
        var row = reqBtn.closest('[data-request-row]');
        var action = reqBtn.getAttribute('data-request-action');
        if (row) {
          var status = row.querySelector('.js-request-status');
          if (status) {
            if (action === 'aprobar') { status.textContent = 'Aprobada'; status.className = 'tag tag--ok js-request-status'; }
            else { status.textContent = 'Rechazada'; status.className = 'tag tag--err js-request-status'; }
          }
          var actions = row.querySelector('[data-request-actions]');
          if (actions) actions.remove();
        }
        toast(action === 'aprobar' ? 'Solicitud aprobada. Se creó la categoría del equipo.' : 'Solicitud rechazada.');
        return;
      }

      var tog = e.target.closest && e.target.closest('[data-toggle]');
      if (tog) {
        var on = tog.getAttribute('data-state') === 'on';
        var next = !on;
        tog.setAttribute('data-state', next ? 'on' : 'off');
        tog.setAttribute('aria-pressed', next ? 'true' : 'false');
        tog.textContent = next ? tog.getAttribute('data-label-on') : tog.getAttribute('data-label-off');
        if (tog.hasAttribute('data-mark-selector')) {
          var mark = document.querySelector(tog.getAttribute('data-mark-selector'));
          if (mark) {
            mark.textContent = next ? (tog.getAttribute('data-mark-on') || '') : (tog.getAttribute('data-mark-off') || '');
            if (tog.getAttribute('data-mark-class-on') && next) mark.className = tog.getAttribute('data-mark-class-on');
            if (tog.getAttribute('data-mark-class-off') && !next) mark.className = tog.getAttribute('data-mark-class-off');
          }
        }
        toast(next ? (tog.getAttribute('data-toast-on') || 'Cambios guardados.') : (tog.getAttribute('data-toast-off') || 'Cambios guardados.'));
        return;
      }

      var copyBtn = e.target.closest && e.target.closest('[data-copy]');
      if (copyBtn) {
        var target = document.querySelector(copyBtn.getAttribute('data-copy-target'));
        if (!target) return;
        var text = ('value' in target && target.tagName === 'INPUT') ? target.value : target.textContent;
        var done = function () { toast(copyBtn.getAttribute('data-copy-toast') || 'Enlace copiado.'); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
        } else {
          fallbackCopy(text, done);
        }
      }
    });
  }

  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', 'readonly');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done();
    } catch (err) { toast('No fue posible copiar automáticamente. Seleccione el texto y cópielo.'); }
  }

  /* ---------- Tabs ---------- */

  function initTabs() {
    $all('[data-tabs]').forEach(function (root) {
      var tabs = $all('[role="tab"]', root);
      tabs.forEach(function (tab, i) {
        tab.addEventListener('click', function () { activateTab(root, tab); });
        tab.addEventListener('keydown', function (e) {
          if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
          e.preventDefault();
          var next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
          activateTab(root, next);
          next.focus();
        });
      });
    });
  }

  function activateTab(root, tab) {
    var tabs = $all('[role="tab"]', root);
    var panels = $all('[role="tabpanel"]', root);
    tabs.forEach(function (t) {
      var selected = t === tab;
      t.setAttribute('aria-selected', selected ? 'true' : 'false');
      t.setAttribute('tabindex', selected ? '0' : '-1');
      var panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !selected;
    });
    panels.forEach(function (p) { /* la visibilidad la fija su tab */ });
  }

  /* ---------- Polling textual («Actualizado hace N s») ---------- */

  function initPoll() {
    var els = $all('[data-poll-segundos]');
    if (!els.length) return;
    var s = 12;
    setInterval(function () {
      s = (s + 1) % 30;
      els.forEach(function (el) { el.textContent = String(s); });
    }, 1000);
  }

  /* ---------- Log de auditoría: desplegar detalle ---------- */

  function initAudit() {
    document.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-audit-open]');
      if (!btn) return;
      var row = document.getElementById(btn.getAttribute('data-audit-open'));
      if (!row) return;
      var isOpen = !row.hidden;
      row.hidden = isOpen;
      btn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
      btn.textContent = isOpen ? 'Ver detalle' : 'Ocultar detalle';
    });
  }

  /* ---------- Combobox accesible (D-34): mejora progresiva de <select> ---------- */

  var comboUid = 0;

  function normalizeText(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function createCombo(cfg) {
    var options = (cfg.options || []).slice();
    var value = cfg.value != null ? cfg.value : '';
    var disabled = !!cfg.disabled;
    var emptyOpt = options.filter(function (o) { return o.value === ''; })[0];
    var placeholder = cfg.placeholder != null ? cfg.placeholder : (emptyOpt ? emptyOpt.label : '');
    var baseId = cfg.id || ('combo-' + (++comboUid));
    var listId = baseId + '-list';

    function getVal() { return cfg.getValue ? cfg.getValue() : value; }
    function setVal(v) { if (cfg.setValue) cfg.setValue(v); else value = v; }
    function labelFor(v) {
      for (var i = 0; i < options.length; i++) {
        if (options[i].value === v) return options[i].value === '' ? '' : options[i].label;
      }
      return '';
    }

    var wrapper = document.createElement('div');
    wrapper.className = 'combo' + (cfg.wrapperClass ? ' ' + cfg.wrapperClass : '');
    var input = document.createElement('input');
    input.type = 'text';
    input.id = baseId + '-input';
    input.className = 'input combo__input' + (cfg.inputClass ? ' ' + cfg.inputClass : '');
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', listId);
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('spellcheck', 'false');
    if (cfg.ariaLabel) input.setAttribute('aria-label', cfg.ariaLabel);
    if (cfg.ariaLabelledby) input.setAttribute('aria-labelledby', cfg.ariaLabelledby);
    if (cfg.ariaDescribedby) input.setAttribute('aria-describedby', cfg.ariaDescribedby);
    if (cfg.required) { input.required = true; input.setAttribute('aria-required', 'true'); }
    if (cfg.invalid) input.setAttribute('aria-invalid', 'true');
    input.placeholder = placeholder || '';
    input.disabled = disabled;

    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'combo__toggle';
    toggle.tabIndex = -1;
    toggle.setAttribute('aria-hidden', 'true');
    toggle.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-chevron"></use></svg>';
    toggle.disabled = disabled;

    var list = document.createElement('div');
    list.className = 'combo__list';
    list.id = listId;
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', cfg.listLabel || cfg.ariaLabel || 'Opciones');
    list.hidden = true;

    wrapper.appendChild(input);
    wrapper.appendChild(toggle);
    wrapper.appendChild(list);

    var filtered = [];
    var activeIndex = -1;

    function optionEls() {
      return Array.prototype.slice.call(list.querySelectorAll('.combo__option'));
    }

    function updateActive() {
      var els = optionEls();
      els.forEach(function (el, i) { el.classList.toggle('is-active', i === activeIndex); });
      if (activeIndex >= 0 && els[activeIndex]) {
        input.setAttribute('aria-activedescendant', els[activeIndex].id);
        if (els[activeIndex].scrollIntoView) els[activeIndex].scrollIntoView({ block: 'nearest' });
      } else {
        input.removeAttribute('aria-activedescendant');
      }
    }

    function render() {
      list.innerHTML = '';
      filtered.forEach(function (opt, i) {
        var el = document.createElement('div');
        el.className = 'combo__option' + (opt.disabled ? ' is-disabled' : '');
        el.id = listId + '-opt-' + i;
        el.setAttribute('role', 'option');
        el.setAttribute('aria-selected', opt.value === getVal() ? 'true' : 'false');
        if (opt.disabled) el.setAttribute('aria-disabled', 'true');
        el.setAttribute('data-index', String(i));
        el.textContent = opt.label;
        list.appendChild(el);
      });
      if (!filtered.length) {
        var empty = document.createElement('div');
        empty.className = 'combo__empty';
        empty.setAttribute('role', 'status');
        empty.textContent = cfg.emptyText || 'Sin resultados';
        list.appendChild(empty);
      }
    }

    function close(revert) {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      activeIndex = -1;
      filtered = [];
      if (revert) input.value = labelFor(getVal());
    }

    function open(query) {
      if (disabled || input.disabled) return;
      var nq = normalizeText(query || '');
      filtered = nq === ''
        ? options.slice()
        : options.filter(function (o) { return !o.disabled && normalizeText(o.label).indexOf(nq) !== -1; });
      render();
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      activeIndex = -1;
      for (var i = 0; i < filtered.length; i++) {
        if (filtered[i].value === getVal()) { activeIndex = i; break; }
      }
      if (activeIndex === -1 && filtered.length) activeIndex = 0;
      updateActive();
    }

    function choose(index) {
      var opt = filtered[index];
      if (!opt || opt.disabled) return;
      setVal(opt.value);
      input.value = labelFor(getVal());
      close(false);
      if (cfg.onSelect) cfg.onSelect(opt.value, opt);
    }

    function move(delta) {
      if (!filtered.length) return;
      activeIndex = (activeIndex + delta + filtered.length) % filtered.length;
      updateActive();
    }

    input.addEventListener('focus', function () {
      open('');
      if (input.select) input.select();
    });
    input.addEventListener('click', function () {
      if (list.hidden) open('');
    });
    input.addEventListener('input', function () {
      open(input.value);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (list.hidden) open(''); else move(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (list.hidden) open(''); else move(-1);
      } else if (e.key === 'Home' && !list.hidden) {
        e.preventDefault(); activeIndex = 0; updateActive();
      } else if (e.key === 'End' && !list.hidden) {
        e.preventDefault(); activeIndex = filtered.length - 1; updateActive();
      } else if (e.key === 'Enter') {
        if (!list.hidden) {
          e.preventDefault();
          if (activeIndex >= 0) choose(activeIndex); else close(true);
        }
      } else if (e.key === 'Escape') {
        if (!list.hidden) { e.preventDefault(); close(true); }
      } else if (e.key === 'Tab') {
        close(true);
      }
    });
    input.addEventListener('blur', function () { close(true); });
    toggle.addEventListener('mousedown', function (e) { e.preventDefault(); });
    toggle.addEventListener('click', function (e) {
      e.preventDefault();
      if (disabled || input.disabled) return;
      if (list.hidden) input.focus(); else close(true);
    });
    list.addEventListener('mousedown', function (e) {
      e.preventDefault();
      var opt = e.target.closest ? e.target.closest('.combo__option') : null;
      if (!opt) return;
      choose(parseInt(opt.getAttribute('data-index'), 10));
    });

    input.value = labelFor(getVal());

    return {
      wrapper: wrapper,
      input: input,
      list: list,
      toggle: toggle,
      refresh: function () {
        if (document.activeElement !== input) input.value = labelFor(getVal());
      },
      setDisabled: function (d) {
        disabled = !!d;
        input.disabled = disabled;
        toggle.disabled = disabled;
        wrapper.classList.toggle('is-disabled', disabled);
        if (disabled) close(true);
      },
      close: close,
      open: open
    };
  }

  function enhanceSelect(sel) {
    if (sel.dataset.comboReady === '1') return null;
    sel.dataset.comboReady = '1';
    var options = $all('option', sel).map(function (o) {
      return { value: o.value, label: (o.textContent || '').trim(), disabled: o.disabled };
    });
    var labelEl = null;
    if (sel.id) labelEl = document.querySelector('label[for="' + sel.id + '"]');
    var ariaLabel = sel.getAttribute('aria-label') || '';
    var labelText = labelEl ? labelEl.textContent.trim() : '';
    var baseId = sel.id || ('select-' + (++comboUid));
    var combo = createCombo({
      id: baseId,
      options: options,
      getValue: function () { return sel.value; },
      setValue: function (v) {
        sel.value = v;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      },
      ariaLabel: !labelEl ? ariaLabel : '',
      ariaLabelledby: sel.getAttribute('aria-labelledby') || '',
      ariaDescribedby: sel.getAttribute('aria-describedby') || '',
      listLabel: labelText || ariaLabel || 'Opciones',
      required: sel.required,
      disabled: sel.disabled,
      invalid: sel.getAttribute('aria-invalid') === 'true'
    });
    if (sel.required) { sel.required = false; sel.removeAttribute('required'); }
    sel.parentNode.insertBefore(combo.wrapper, sel);
    combo.wrapper.appendChild(sel);
    sel.hidden = true;
    sel.tabIndex = -1;
    if (labelEl) labelEl.setAttribute('for', combo.input.id);
    sel._combo = combo;
    sel._comboSync = function () {
      combo.setDisabled(sel.disabled);
      if (sel.getAttribute('aria-invalid') === 'true') combo.input.setAttribute('aria-invalid', 'true');
      else combo.input.removeAttribute('aria-invalid');
      combo.refresh();
    };
    return combo;
  }

  function initComboboxes() {
    $all('select.select').forEach(function (sel) { enhanceSelect(sel); });

    /* Selector de equipo del header: misma mecánica de combobox, navega al elegir */
    $all('.team-switch').forEach(function (ts) {
      if (ts.dataset.comboReady === '1') return;
      var links = $all('a.popover__item', ts);
      if (!links.length) return;
      ts.dataset.comboReady = '1';
      var opts = links.map(function (a) {
        var small = a.querySelector('small');
        var role = small ? small.textContent.trim() : '';
        var name = a.textContent || '';
        if (role) name = name.replace(small.textContent, '');
        name = name.replace(/\s+/g, ' ').trim();
        return { value: a.getAttribute('href'), label: role ? (name + ' · ' + role) : name };
      });
      var current = links.filter(function (a) { return a.getAttribute('aria-current') === 'true'; })[0] || links[0];
      var teamValue = current.getAttribute('href');
      var combo = createCombo({
        id: 'team-switch-combo',
        options: opts,
        value: teamValue,
        getValue: function () { return teamValue; },
        setValue: function (v) { teamValue = v; },
        ariaLabel: 'Equipo',
        listLabel: 'Equipos',
        placeholder: 'Buscar equipo…',
        wrapperClass: 'combo--header',
        inputClass: 'combo__input--header',
        onSelect: function (v) { window.location.href = v; }
      });
      ts.innerHTML = '';
      ts.appendChild(combo.wrapper);
    });

    document.addEventListener('reset', function (e) {
      var form = e.target;
      setTimeout(function () {
        $all('select', form).forEach(function (sel) { if (sel._comboSync) sel._comboSync(); });
      }, 0);
    });
  }

  /* ---------- Arranque ---------- */

  function init() {
    injectSprite();
    initComboboxes();
    initMenus();
    initDialogs();
    initBoard();
    initForms();
    initConfirm();
    initSimpleActions();
    initTabs();
    initAudit();
    initPoll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
