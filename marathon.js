(() => {
  const blocks = ['A', 'B', 'C'];
  const games = Array.from({length: 10}, (_, index) => index);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));

  function mount(root, saved, canManage, save) {
    const data = structuredClone(saved.data);
    let revision = saved.revision;
    let dirty = false;
    const app = window.BowlingApp;
    const participants = () => app.alphabetical(data.bowlers);

    function render() {
      const cell = (bowler, game) => {
        const score = bowler.scores[game];
        const block = blocks[Math.floor(game / 3)];
        const enabled = !block || bowler.entries[block] > 0;
        return canManage ? `<input aria-label="${esc(bowler.name)} · Game ${game + 1}" data-score="${game}" type="number" min="0" max="300" value="${score ?? ''}" ${enabled ? '' : 'disabled'}>` : esc(score ?? '—');
      };
      const rows = participants().map(bowler => `<tr data-id="${esc(bowler.id)}"><th scope="row">${esc(bowler.name)}</th><td>${bowler.handicap}</td><td>${bowler.lane ?? '—'}</td>${blocks.map(block => `<td>${canManage ? `<input aria-label="${esc(bowler.name)} · Block ${block} entries" data-block="${block}" type="number" min="0" max="99" required value="${bowler.entries[block]}">` : bowler.entries[block]}</td>`).join('')}${games.map(game => `<td>${cell(bowler,game)}</td>`).join('')}</tr>`).join('');
      const brackets = blocks.map((block, index) => {
        const bowlers = data.bowlers.map(bowler => ({
          ...bowler,
          scores: Object.fromEntries([1, 2, 3].map(game => ['g' + game, bowler.scores[index * 3 + game - 1]]))
        }));
        return `<section class="card"><h2>Block ${block} · Games ${index * 3 + 1}–${index * 3 + 3}</h2>
          ${canManage ? `<button type="button" data-draw="${block}">${data.draws[block].length ? 'Regenerate' : 'Generate'} Block ${block} brackets</button>` : ''}
          ${data.draws[block].map((ids, i) => `<div class="bracket-card">${app.bracketGraphic(ids,'hdcp',bowlers,i)}</div>`).join('') || '<p>No brackets drawn.</p>'}</section>`;
      }).join('');
      root.innerHTML = `<section class="card"><h2>Marathon scoring</h2>
        <p>Block A · Games 1–3. Block B · Games 4–6. Block C · Games 7–9. Game 10 is outside the brackets.</p>
        ${canManage ? '<p>Enter the number of brackets each bowler wants in each block. A zero disables that block’s score boxes.</p>' : ''}
        <div class="table-wrap" style="overflow:auto"><table style="min-width:1120px"><thead><tr><th>Bowler</th><th>Handicap</th><th>Lane</th>
        ${blocks.map(block => `<th>Block ${block}</th>`).join('')}${games.map(game => `<th>G${game + 1}</th>`).join('')}</tr></thead>
        <tbody>${rows || '<tr><td colspan="16">No bowlers registered.</td></tr>'}</tbody></table></div>
        ${canManage ? `<button type="button" data-save>Save scores and entries</button><p role="status" data-status>${dirty ? 'Unsaved changes' : ''}</p>` : ''}</section>
        ${canManage ? '<form class="card" data-add><h2>Add bowler</h2><label>Name<input name="name" required maxlength="120"></label><label>Handicap<input name="handicap" type="number" min="0" max="300" required value="0"></label><label>Lane<input name="lane" type="number" min="1" max="999"></label><button>Add bowler</button></form>' : ''}
        ${brackets}`;
    }

    const status = message => { root.querySelector('[data-status]').textContent = message; };
    root.onchange = canManage ? event => {
      const input = event.target;
      const bowler = data.bowlers.find(item => item.id === input.closest('tr')?.dataset.id);
      if (!bowler || (!input.dataset.block && input.dataset.score === undefined)) return;
      if (!input.reportValidity()) return;
      dirty = true;
      if (input.dataset.block) {
        bowler.entries[input.dataset.block] = Number(input.value);
        const offset = blocks.indexOf(input.dataset.block) * 3;
        for (const score of input.closest('tr').querySelectorAll('[data-score]')) {
          const game = Number(score.dataset.score);
          if (game >= offset && game < offset + 3) score.disabled = Number(input.value) === 0;
        }
      } else bowler.scores[Number(input.dataset.score)] = input.value === '' ? null : Number(input.value);
      status('Unsaved changes');
    } : null;

    root.onsubmit = canManage ? event => {
      event.preventDefault();
      const fields = new FormData(event.target);
      const name = fields.get('name').trim();
      if (!name || data.bowlers.some(bowler => bowler.name.localeCompare(name, undefined, {sensitivity:'base'}) === 0)) {
        status('Enter a different bowler name.');
        return;
      }
      data.bowlers.push({id:crypto.randomUUID(), name, handicap:Number(fields.get('handicap')),
        lane:fields.get('lane') ? Number(fields.get('lane')) : null, scores:Array(10).fill(null),
        entries:{A:0, B:0, C:0}});
      dirty = true;
      render();
    } : null;

    root.onclick = canManage ? async event => {
      const button = event.target.closest('button[data-save],button[data-draw]');
      if (!button || root.inert) return;
      const invalid = root.querySelector('table input:invalid');
      if (invalid) return invalid.reportValidity();
      const block = button.dataset.draw;
      const next = structuredClone(data);
      if (block) {
        if (data.draws[block].length && !confirm(`Replace the saved Block ${block} brackets?`)) return;
        next.draws[block] = app.buildBrackets(data.bowlers.map(bowler => ({
          id:bowler.id, hdcpCount:bowler.entries[block]
        })), 'hdcp');
        if (!next.draws[block].length) return status(`Block ${block} needs at least eight distinct bowlers.`);
      }
      root.inert = true;
      status('Saving…');
      try {
        const result = await save(next, revision);
        revision = result.revision;
        data.draws = next.draws;
        dirty = false;
        render();
        status('Saved.');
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
