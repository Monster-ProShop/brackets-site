(() => {
  const blocks = ['A', 'B', 'C'];
  const games = Array.from({length: 10}, (_, index) => index);
  const awards = ['buyIn', 'first', 'second'];
  const maxAmount = 1000000;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));

  function mount(root, saved, canManage, save) {
    const data = structuredClone(saved.data);
    const app = window.BowlingApp;
    const spanish = app.language() === 'es';
    const tr = (english, spanishText) => spanish ? spanishText : english;
    let revision = saved.revision;
    let dirty = false;
    let tab = canManage ? 'registration' : 'brackets';

    data.pricing ??= {currency:'MXN', blocks:Object.fromEntries(blocks.map(block =>
      [block, {buyIn:null, first:null, second:null}]))};

    const labels = {
      buyIn:tr('Buy-in per bracket', 'Inscripción por bracket'),
      first:tr('First-place payout', 'Premio de primer lugar'),
      second:tr('Second-place payout', 'Premio de segundo lugar')
    };
    const blockName = block => tr('Block ', 'Bloque ') + block;
    const blockGames = index => `${tr('Games','Juegos')} ${index * 3 + 1}–${index * 3 + 3}`;
    const money = cents => new Intl.NumberFormat(spanish ? 'es-MX' : 'en-US', {
      style:'currency', currency:data.pricing.currency, currencyDisplay:'code'
    }).format(cents / 100);
    const requestedTotal = bowler => {
      const selected = blocks.filter(block => bowler.entries[block] > 0);
      if (selected.some(block => data.pricing.blocks[block].buyIn === null)) return '—';
      return money(selected.reduce((total, block) =>
        total + bowler.entries[block] * data.pricing.blocks[block].buyIn, 0));
    };
    const headings = [tr('Bowler','Jugador'), tr('Handicap','Hándicap'), tr('Lane','Pista')];
    const rows = (columns, cells) => {
      const body = app.alphabetical(data.bowlers).map(bowler =>
        `<tr data-id="${esc(bowler.id)}"><th scope="row">${esc(bowler.name)}</th><td>${bowler.handicap}</td><td>${bowler.lane ?? '—'}</td>${cells(bowler)}</tr>`).join('');
      const headers = [...headings, ...columns];
      return `<div class="table-wrap" style="overflow:auto"><table><thead><tr>${headers.map(label =>
        `<th scope="col">${esc(label)}</th>`).join('')}</tr></thead><tbody>${body ||
          `<tr><td colspan="${headers.length}">${tr('No bowlers registered.','No hay jugadores registrados.')}</td></tr>`}</tbody></table></div>`;
    };
    const saveButton = label => canManage ? `<div class="actions"><button type="button" data-save>${label}</button></div>` : '';

    function registration() {
      const configs = blocks.map((block, index) => `<div class="card"><h3>${blockName(block)} · ${blockGames(index)}</h3>
        ${awards.map(field => {
          const amount = data.pricing.blocks[block][field];
          return `<label>${labels[field]}<input data-price-block="${block}" data-price="${field}" type="number"
            min="0" max="${maxAmount}" step="0.01" value="${amount === null ? '' : amount / 100}"></label>`;
        }).join('')}</div>`).join('');
      const roster = rows([...blocks.map(blockName), tr('Requested buy-ins','Inscripciones solicitadas')], bowler =>
        blocks.map(block => `<td><input aria-label="${esc(bowler.name)} · ${blockName(block)}"
          data-block="${block}" type="number" min="0" max="99" required value="${bowler.entries[block]}"></td>`).join('') +
        `<td data-total>${requestedTotal(bowler)}</td>`);
      return `<section class="card"><h2>${tr('Buy-ins and payouts','Inscripciones y premios')}</h2>
        <label>${tr('Currency','Moneda')}<select data-currency>${['MXN','USD'].map(currency =>
          `<option ${data.pricing.currency===currency ? 'selected' : ''}>${currency}</option>`).join('')}</select></label>
        <div class="summary-grid">${configs}</div>
        ${saveButton(tr('Save configuration','Guardar configuración'))}</section>
        <section class="card"><h2>${tr('Registration','Registro')}</h2>
        <p>${tr('Enter how many brackets each bowler wants in each block. Zero skips that block.',
                 'Indica cuántos brackets quiere cada jugador en cada bloque. Cero omite ese bloque.')}</p>
        ${roster}${saveButton(tr('Save registration','Guardar registro'))}</section>
        <form class="card" data-add><h2>${tr('Add bowler','Agregar jugador')}</h2>
          <label>${tr('Name','Nombre')}<input name="name" required maxlength="120"></label>
          <label>${headings[1]}<input name="handicap" type="number" min="0" max="300" required value="0"></label>
          <label>${headings[2]}<input name="lane" type="number" min="1" max="999"></label>
          <button>${tr('Add bowler','Agregar jugador')}</button>
        </form>`;
    }

    function scoring() {
      const roster = rows(games.map(game => `G${game + 1}`), bowler => games.map(game => {
        const block = blocks[Math.floor(game / 3)];
        const enabled = !block || bowler.entries[block] > 0;
        return `<td><input style="min-width:4rem" aria-label="${esc(bowler.name)} · G${game + 1}" data-score="${game}"
          type="number" min="0" max="300" value="${bowler.scores[game] ?? ''}" ${enabled ? '' : 'disabled'}></td>`;
      }).join(''));
      return `<section class="card"><h2>${tr('Marathon scoring','Puntuación Maratón')}</h2>
        <p>${blocks.map((block, index) => `${blockName(block)} · ${blockGames(index)}`).join(' | ')}.
        ${tr('Game 10 is outside the brackets.','El juego 10 queda fuera de los brackets.')}</p>
        ${roster}${saveButton(tr('Save scores','Guardar puntuaciones'))}</section>`;
    }

    function brackets() {
      return blocks.map((block, index) => {
        const bowlers = data.bowlers.map(bowler => ({
          ...bowler,
          scores:Object.fromEntries([1, 2, 3].map(game => ['g' + game, bowler.scores[index * 3 + game - 1]]))
        }));
        const pricing = data.pricing.blocks[block];
        return `<section class="card"><h2>${blockName(block)} · ${blockGames(index)}</h2>
          <p>${awards.map(field => `${labels[field]} · ${pricing[field] === null ? '—' : money(pricing[field])}`).join(' | ')}</p>
          ${canManage ? `<button type="button" data-draw="${block}">${data.draws[block].length ?
            tr('Regenerate brackets','Volver a generar brackets') : tr('Generate brackets','Generar brackets')}</button>` : ''}
          ${data.draws[block].map((ids, i) => `<div class="bracket-card">${app.bracketGraphic(ids,'hdcp',bowlers,i)}</div>`).join('') ||
            `<p>${tr('No brackets drawn.','No se han generado brackets.')}</p>`}</section>`;
      }).join('');
    }

    const tabs = {
      registration:[tr('Registration & configuration','Registro y configuración'), registration],
      scoring:[tr('Scoring','Puntuación'), scoring],
      brackets:['Brackets', brackets]
    };
    const status = message => { root.querySelector('[data-status]').textContent = message; };

    function render() {
      root.innerHTML = `${canManage ? `<nav class="tabs" aria-label="Marathon">
        ${Object.entries(tabs).map(([key,[label]]) =>
          `<button type="button" data-marathon-tab="${key}" class="${key===tab?'active':''}"
            aria-pressed="${key===tab}">${label}</button>`).join('')}</nav>` : ''}
        <p role="status" data-status>${dirty ? tr('Unsaved changes','Cambios sin guardar') : ''}</p>${tabs[tab][1]()}`;
    }

    root.onchange = canManage ? event => {
      const input = event.target;
      const row = input.closest('tr');
      const bowler = data.bowlers.find(item => item.id === row?.dataset.id);
      if (!input.reportValidity()) return;
      if (input.dataset.currency !== undefined) {
        data.pricing.currency = input.value;
      } else if (input.dataset.price) {
        data.pricing.blocks[input.dataset.priceBlock][input.dataset.price] =
          input.value === '' ? null : Math.round(Number(input.value) * 100);
      } else if (bowler && input.dataset.block) {
        bowler.entries[input.dataset.block] = Number(input.value);
      } else if (bowler && input.dataset.score !== undefined) {
        bowler.scores[Number(input.dataset.score)] = input.value === '' ? null : Number(input.value);
      } else return;
      dirty = true;
      if (tab === 'registration') {
        for (const rosterRow of root.querySelectorAll('[data-id]')) {
          const player = data.bowlers.find(item => item.id === rosterRow.dataset.id);
          rosterRow.querySelector('[data-total]').textContent = requestedTotal(player);
        }
      }
      status(tr('Unsaved changes','Cambios sin guardar'));
    } : null;

    root.onsubmit = canManage ? event => {
      event.preventDefault();
      const fields = new FormData(event.target);
      const name = fields.get('name').trim();
      if (!name || data.bowlers.some(bowler => bowler.name.localeCompare(name, undefined, {sensitivity:'base'}) === 0)) {
        status(tr('Enter a different bowler name.','Ingresa otro nombre de jugador.'));
        return;
      }
      const invalid = root.querySelector('table input:invalid, input[data-price]:invalid');
      if (invalid) return invalid.reportValidity();
      data.bowlers.push({id:crypto.randomUUID(), name, handicap:Number(fields.get('handicap')),
        lane:fields.get('lane') ? Number(fields.get('lane')) : null, scores:Array(10).fill(null),
        entries:{A:0, B:0, C:0}});
      dirty = true;
      render();
    } : null;

    root.onclick = canManage ? async event => {
      const button = event.target.closest('button[data-save],button[data-draw],button[data-marathon-tab]');
      if (!button || root.inert) return;
      const invalid = root.querySelector('table input:invalid, input[data-price]:invalid');
      if (invalid) return invalid.reportValidity();
      if (button.dataset.marathonTab) {
        tab = button.dataset.marathonTab;
        render();
        root.querySelector(`[data-marathon-tab="${tab}"]`).focus();
        return;
      }
      const block = button.dataset.draw;
      const next = structuredClone(data);
      if (block) {
        if (data.draws[block].length && !confirm(tr(`Replace the saved Block ${block} brackets?`,
                                                   `¿Reemplazar los brackets guardados del Bloque ${block}?`))) return;
        next.draws[block] = app.buildBrackets(data.bowlers.map(bowler => ({
          id:bowler.id, hdcpCount:bowler.entries[block]
        })), 'hdcp');
        if (!next.draws[block].length) return status(tr('At least eight distinct bowlers must enter this block.',
                                                        'Al menos ocho jugadores distintos deben registrarse en este bloque.'));
      }
      root.inert = true;
      status(tr('Saving…','Guardando…'));
      try {
        const result = await save(next, revision);
        revision = result.revision;
        data.draws = next.draws;
        dirty = false;
        render();
        status(tr('Saved.','Guardado.'));
      } catch (error) {
        status(error.message);
      } finally {
        root.inert = false;
      }
    } : null;

    render();
  }

  window.Marathon = {mount};
})();
