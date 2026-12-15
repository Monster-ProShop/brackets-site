(() => {
  const blocks = ['A', 'B', 'C'];
  const blockStart = index => 1 + index * 3;
  const games = Array.from({length: 10}, (_, index) => index);
  const awards = ['buyIn', 'first', 'second'];
  const maxAmount = 1000000;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));

  function mount(root, saved, canManage, actions) {
    if (saved.overview) {
      const {pricing,bracketCounts,available=[],pending}=saved.overview;
      const spanish=window.BowlingApp.language()==='es';
      const tr=(english,translated)=>spanish?translated:english;
      const money=(block,field)=>{
        const amount=pricing?.blocks?.[block]?.[field];
        return amount==null ? '—' : new Intl.NumberFormat(spanish?'es-MX':'en-US',{
          style:'currency',currency:pricing.currency,currencyDisplay:'code'
        }).format(amount/100);
      };
      root.onchange=null;
      root.onsubmit=null;
      root.onclick=null;
      root.innerHTML=`<section class="card"><h2>${tr('Current Marathon session','Sesión actual del Maratón')}</h2>
        <h3>${tr('Your bowler and notifications','Tu jugador y notificaciones')}</h3>
        <p>${tr('Select your roster name and request a link. Once approved, your personal results will appear here.',
                 'Selecciona tu nombre y solicita la vinculación. Tras la aprobación, tus resultados aparecerán aquí.')}</p>
        ${available.length ? `<form class="form-grid" data-link-request>
          <label>${tr('Your bowler name','Tu nombre en el registro')}<select name="bowlerId" required>
            <option value="">${tr('Choose your name','Selecciona tu nombre')}</option>
            ${available.map(bowler=>`<option value="${esc(bowler.id)}" ${pending===bowler.id?'selected':''}>${esc(bowler.name)}</option>`).join('')}
          </select></label><button>${tr('Request account link','Solicitar vinculación')}</button></form>` : ''}
        <p role="status" data-request-status>${pending ? tr('Link request pending manager approval.','Solicitud pendiente de aprobación.') : ''}</p>
        <div class="table-wrap"><table><thead><tr><th>${tr('Block','Bloque')}</th><th>${tr('Games','Juegos')}</th>
          <th>Brackets</th><th>${tr('Buy-in','Inscripción')}</th><th>${tr('First place','Primer lugar')}</th>
          <th>${tr('Second place','Segundo lugar')}</th></tr></thead><tbody>
          ${blocks.map((block,index)=>`<tr><th scope="row">${block}</th><td>${blockStart(index)+1}–${blockStart(index)+3}</td>
            <td>${bracketCounts[block]}</td><td>${money(block,'buyIn')}</td><td>${money(block,'first')}</td><td>${money(block,'second')}</td></tr>`).join('')}
        </tbody></table></div></section>
        <section class="card"><h2>${tr('Your balance','Tu saldo')}</h2>
          <p>${tr('Your balance and results appear here after your bowler account is linked.',
                   'Tu saldo y tus resultados aparecen aquí después de vincular tu cuenta de jugador.')}</p>
        </section>`;
      root.onsubmit=async event=>{
        event.preventDefault();
        if (!event.target.hasAttribute('data-link-request')||root.inert) return;
        const bowlerId=new FormData(event.target).get('bowlerId');
        const status=root.querySelector('[data-request-status]');
        root.inert=true;
        try {
          await actions.requestLink(bowlerId);
          status.textContent=tr('Link request sent. Reopen the session after the manager approves it.',
                                'Solicitud enviada. Vuelve a abrir la sesión cuando el organizador la apruebe.');
        } catch(error) {status.textContent=error.message;}
        finally {root.inert=false;}
      };
      return;
    }
    const data = structuredClone(saved.data);
    const app = window.BowlingApp;
    const spanish = app.language() === 'es';
    const tr = (english, spanishText) => spanish ? spanishText : english;
    let revision = saved.revision;
    let dirty = false;
    let tab = canManage ? (actions.initialTab==='accounts' ? 'accounts' : 'registration') : 'results';
    let report = saved.report;
    const links = saved.links || {};
    let requests = saved.requests || [];
    let equipment = saved.equipment || games.map(() => ({ball:'',lane:null}));

    data.pricing ??= {currency:'MXN', blocks:Object.fromEntries(blocks.map(block =>
      [block, {buyIn:null, first:null, second:null}]))};

    const labels = {
      buyIn:tr('Buy-in per bracket', 'Inscripción por bracket'),
      first:tr('First-place payout', 'Premio de primer lugar'),
      second:tr('Second-place payout', 'Premio de segundo lugar')
    };
    const blockName = block => tr('Block ', 'Bloque ') + block;
    const blockGames = index => `${tr('Games','Juegos')} ${blockStart(index) + 1}–${blockStart(index) + 3}`;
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
    const rows = (columns, cells, bowlers = data.bowlers, empty = tr('No bowlers registered.','No hay jugadores registrados.')) => {
      const body = app.alphabetical(bowlers).map(bowler =>
        `<tr data-id="${esc(bowler.id)}"><th scope="row">${esc(bowler.name)}</th><td>${bowler.handicap}</td><td>${bowler.lane ?? '—'}</td>${cells(bowler)}</tr>`).join('');
      const headers = [...headings, ...columns];
      return `<div class="table-wrap" style="overflow:auto"><table><thead><tr>${headers.map(label =>
        `<th scope="col">${esc(label)}</th>`).join('')}</tr></thead><tbody>${body ||
          `<tr><td colspan="${headers.length}">${empty}</td></tr>`}</tbody></table></div>`;
    };
    const saveButton = label => canManage ? `<div class="actions"><button type="button" data-save>${label}</button></div>` : '';

    const canWithdraw=()=>blocks.every(block=>!data.draws[block].length)&&
      data.bowlers.every(bowler=>bowler.scores.every(score=>score===null));

    function registration() {
      const configs = blocks.map((block, index) => `<div class="card"><h3>${blockName(block)} · ${blockGames(index)}</h3>
        ${awards.map(field => {
          const amount = data.pricing.blocks[block][field];
          return `<label>${labels[field]}<input data-price-block="${block}" data-price="${field}" type="number"
            min="0" max="${maxAmount}" step="0.01" value="${amount === null ? '' : amount / 100}"></label>`;
        }).join('')}</div>`).join('');
      const roster = rows([...blocks.map(blockName), tr('Requested buy-ins','Inscripciones solicitadas'),tr('Actions','Acciones')], bowler =>
        blocks.map(block => `<td><input aria-label="${esc(bowler.name)} · ${blockName(block)}"
          data-block="${block}" type="number" min="0" max="99" required value="${bowler.entries[block]}"></td>`).join('') +
        `<td data-total>${requestedTotal(bowler)}</td><td>${canWithdraw()&&blocks.some(block=>bowler.entries[block]>0) ? `<button type="button" class="danger" data-withdraw="${esc(bowler.id)}">${tr('Withdraw','Retirar')}</button>` : '—'}</td>`);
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
      const participants = data.bowlers.filter(bowler => blocks.some(block => bowler.entries[block] > 0));
      const roster = rows(games.map(game => `G${game + 1}`), bowler => games.map(game => {
        const block = blocks[Math.floor((game - blockStart(0)) / 3)];
        const enabled = !block || bowler.entries[block] > 0;
        return `<td><input style="min-width:4rem" aria-label="${esc(bowler.name)} · G${game + 1}" data-score="${game}"
          type="number" min="0" max="300" value="${bowler.scores[game] ?? ''}" ${enabled ? '' : 'disabled'}></td>`;
      }).join(''), participants, tr('No bowlers are entered in brackets.', 'No hay jugadores inscritos en brackets.'));
      return `<section class="card"><h2>${tr('Marathon scoring','Puntuación Maratón')}</h2>
        <p>${blocks.map((block, index) => `${blockName(block)} · ${blockGames(index)}`).join(' | ')}.
        ${tr('Game 1 is outside the brackets.','El juego 1 queda fuera de los brackets.')}</p>
        ${roster}${saveButton(tr('Save scores','Guardar puntuaciones'))}</section>`;
    }

    function brackets() {
      const all=canManage&&blocks.some(block=>data.draws[block].length)?`<div class="actions">
        <button type="button" class="secondary" data-block-pdf="session">${tr('Download session brackets PDF','Descargar PDF de brackets de la sesión')}</button>
        </div>`:'';
      return all+blocks.map((block,index)=>{
        const bowlers = data.bowlers.map(bowler => ({
          ...bowler,
          scores:Object.fromEntries([1, 2, 3].map(game => ['g' + game, bowler.scores[blockStart(index) + game - 1]]))
        }));
        const pricing = data.pricing.blocks[block];
        return `<section class="card" data-bracket-block="${block}"><h2>${blockName(block)} · ${blockGames(index)}</h2>
          ${canManage && data.draws[block].length ? `<button type="button" class="secondary no-print" data-block-pdf="${block}">
            ${tr('Download block PDF','Descargar PDF del bloque')}</button>` : ''}
          <p>${awards.map(field => `${labels[field]} · ${pricing[field] === null ? '—' : money(pricing[field])}`).join(' | ')}</p>
          ${canManage ? `<button type="button" data-draw="${block}">${data.draws[block].length ?
            tr('Regenerate brackets','Volver a generar brackets') : tr('Generate brackets','Generar brackets')}</button>` : ''}
          ${data.draws[block].map((ids, i) => {
            const number=data.bracketNumbers?.[block]?.[i] ?? i;
            return `<div class="bracket bracket-card"><div class="bracket-head">
              <strong>${blockName(block)} · #${number+1}</strong>
              ${canManage ? `<button type="button" class="secondary no-print" data-image="${block}-${number+1}">
                ${tr('Download SVG image','Descargar imagen SVG')}</button>` : ''}
              </div><div class="bracket-scroll">${app.bracketGraphic(ids,'hdcp',bowlers,number,blockStart(index)+1)}</div></div>`;
          }).join('') ||
            `<p>${tr('No brackets drawn.','No se han generado brackets.')}</p>`}</section>`;
      }).join('');
    }

    function reports() {
      const {people,pending,due,won}=report;
      const rows=app.alphabetical(people).filter(row=>row.entries);
      const table=(headers,body)=>`<div class="table-wrap"><table><thead><tr>${headers.map(label=>`<th>${label}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
      const details=rows.flatMap(row=>row.awards.map(award=>`<tr><td>${esc(row.name)}</td><td>${blockName(award.block)} · #${award.bracket}</td>
        <td>${award.place}${award.tied ? tr(' (tie)',' (empate)') : ''}</td><td>${money(award.amount)}</td></tr>`)).join('');
      return `<section class="card"><h2>${tr('Reports & payouts','Reportes y premios')}</h2>
        ${canManage ? `<p>${tr('Assigned buy-ins','Inscripciones asignadas')} · ${due==null?'—':money(due)} |
          ${tr('Calculated payouts','Premios calculados')} · ${money(won)}</p>` : ''}
        ${table([headings[0],'Brackets',tr('Buy-ins','Inscripciones'),tr('Winnings','Premios')],
          rows.map(row=>`<tr><td>${esc(row.name)}</td><td>${row.entries}</td><td>${row.unpriced?'—':money(row.due)}</td>
            <td>${money(row.won)}</td></tr>`).join('') ||
          `<tr><td colspan="4">${tr('No bracket spots assigned yet.','Todavía no hay lugares asignados.')}</td></tr>`)}
        <h3>${tr('Payout detail','Detalle de premios')}</h3>
        ${details ? table([headings[0],'Bracket',tr('Place','Lugar'),tr('Payout','Premio')],details) :
          `<p>${tr('No calculated payouts yet.','Todavía no hay premios calculados.')}</p>`}
        ${pending.length ? `<h3>${tr('Pending brackets','Brackets pendientes')}</h3><ul>${pending.map(item=>
          `<li>${blockName(item.block)} · #${item.bracket} · ${item.reason==='scores' ?
            tr('Awaiting scores','Faltan puntuaciones') : tr('Set the payouts','Configura los premios')}</li>`).join('')}</ul>` : ''}
        </section>`;
    }

    function accounts() {
      const pending=requests.map(request=>{
        const bowler=data.bowlers.find(player=>player.id===request.bowler_id);
        if (!bowler || Object.hasOwn(links,bowler.id)) return '';
        return `<form class="actions" data-account="${esc(bowler.id)}">
          <span>${esc(bowler.name)} · ${esc(request.email)}</span>
          <input type="hidden" name="email" value="${esc(request.email)}">
          <button>${tr('Approve link','Aprobar vinculación')}</button>
        </form>`;
      }).join('');
      return `<section class="card"><h2>${tr('Bowler accounts','Cuentas de jugadores')}</h2>
        <p>${tr('Link each bowler’s verified Brackets email to add this tournament to their dashboard.',
                 'Vincula el correo verificado del jugador en Brackets para agregar el torneo a su panel.')}</p>
        ${pending ? `<h3>${tr('Pending link requests','Solicitudes pendientes')}</h3>${pending}` : ''}
        ${app.alphabetical(data.bowlers).map(bowler=>{
          const linked=Object.hasOwn(links,bowler.id) ? links[bowler.id] : '';
          return `<form class="actions" data-account="${esc(bowler.id)}">
            <label>${esc(bowler.name)}<input name="email" type="email" maxlength="254" value="${esc(linked||'')}"
              required ${linked?'readonly':''}></label>
            <button ${linked?'data-unlink':''}>${linked?tr('Unlink','Desvincular'):tr('Link account','Vincular cuenta')}</button></form>`;
        }).join('')}</section>`;
    }

    function results() {
      const player=data.bowlers.find(bowler=>bowler.id===saved.bowlerId);
      const personal=report?.people[0];
      const bracketCount=blocks.reduce((sum,block)=>sum+data.draws[block].length,0);
      const matchups=blocks.map((block,index)=>{
        if (!data.draws[block].length) return '';
        const bowlers=data.bowlers.map(bowler=>({...bowler,scores:Object.fromEntries(
          [1,2,3].map(game=>['g'+game,bowler.scores[blockStart(index)+game-1]]))}));
        const rounds=app.matchupSummary({bowlers,brackets:{hdcp:data.draws[block],scratch:[]}});
        return rounds.map((round,game)=>{
          const opponents=round.find(entry=>entry.id===player.id)?.opponents;
          return `<li>G${blockStart(index)+game+1} · ${opponents?.length?opponents.map(esc).join(', '):tr('Pending','Pendiente')}</li>`;
        }).join('');
      }).join('');
      const scoreRows=games.map((game)=>{
        const score=player.scores[game];
        return `<tr><th scope="row">${game+1}</th><td>${score??'—'}</td><td>${score===null?'—':score+player.handicap}</td></tr>`;
      }).join('');
      return `<section class="card"><h2>${tr('Your bowler and notifications','Tu jugador y notificaciones')}</h2>
        <p><strong>${esc(player.name)}</strong> · ${headings[1]} +${player.handicap}</p>
        <div class="actions"><button type="button" data-show-balance>${tr('Show my balance','Mostrar mi saldo')}</button>
          <button type="button" class="secondary" data-notify>${tr('Enable notifications','Activar notificaciones')}</button></div>
        <p role="status" data-notify-status></p></section>
        <section class="card"><h2>${tr('My bracket summary','Resumen de mis brackets')}</h2>
          <div class="summary-grid">
            <div class="summary-metric"><span>${tr('Brackets assigned','Brackets asignados')}</span><strong>${bracketCount}</strong></div>
            <div class="summary-metric"><span>${tr('Payouts so far','Premios hasta ahora')}</span><strong>${personal ? money(personal.won) : '—'}</strong></div>
          </div>
          <p>${blocks.map(block=>`${blockName(block)} · ${data.draws[block].length}`).join(' | ')}</p>
        </section>
        <section class="card" data-balance tabindex="-1"><h2>${tr('Your balance','Tu saldo')} — ${esc(player.name)}</h2>
          <p>${tr('Entry charges','Inscripciones')} · ${personal?.unpriced || !personal ? '—' : money(personal.due)} |
            ${tr('Total won','Total ganado')} · ${personal ? money(personal.won) : '—'}</p>
          ${personal&&!personal.unpriced ? `<p><strong>${tr('Winnings less entry charges','Premios menos inscripciones')} ·
            ${money(personal.won-personal.due)}</strong></p>` : ''}
        </section>
        <section class="card"><h2>${tr('Matchups','Enfrentamientos')}</h2>
          ${matchups ? `<ul class="matchup-list">${matchups}</ul>` : `<p>${tr('Matchups will appear when brackets are drawn.','Los enfrentamientos aparecerán cuando se generen los brackets.')}</p>`}</section>
        <section class="card"><h2>${tr('Scores with handicap','Puntuaciones con hándicap')}</h2>
          <div class="table-wrap"><table><thead><tr><th>${tr('Game','Juego')}</th><th>Scratch</th><th>${headings[1]}</th></tr></thead>
            <tbody>${scoreRows}</tbody></table></div></section>
        ${brackets()}${reports()}`;
    }
    function myGames() {
      const player=data.bowlers.find(bowler=>bowler.id===saved.bowlerId);
      const scores=player.scores.filter(score=>score!==null);
      const average=scores.length?(scores.reduce((sum,score)=>sum+score,0)/scores.length).toFixed(2):'—';
      return `<section class="card"><h2>${esc(player.name)}</h2>
        <p>${headings[1]} · ${player.handicap} | ${tr('Assigned lane','Pista asignada')} · ${player.lane??'—'} |
          ${tr('Scratch average','Promedio scratch')} · ${average}</p>
        <p>${blocks.map(block=>`${blockName(block)} · ${player.entries[block]}`).join(' | ')}</p>
        <form data-equipment><h3>${tr('Ball and lane by game','Bola y pista por juego')}</h3>
        <div class="table-wrap"><table><thead><tr><th>${tr('Game','Juego')}</th><th>Scratch</th><th>${headings[2]}</th>
          <th>${tr('Bowling ball','Bola de boliche')}</th></tr></thead><tbody>${games.map(game=>`<tr>
          <th scope="row">${game+1}</th><td>${player.scores[game]??'—'}</td>
          <td><input name="lane${game}" type="number" min="1" max="999" aria-label="${headings[2]} G${game+1}"
            value="${equipment[game].lane??''}"></td>
          <td><input name="ball${game}" maxlength="120" aria-label="${tr('Ball','Bola')} G${game+1}"
            value="${esc(equipment[game].ball)}"></td></tr>`).join('')}</tbody></table></div>
        <div class="actions"><button>${tr('Save ball and lane log','Guardar bolas y pistas')}</button></div></form></section>`;
    }

    const tabs = canManage ? {
      registration:[tr('Registration & configuration','Registro y configuración'),registration],
      scoring:[tr('Scoring','Puntuación'),scoring],
      brackets:['Brackets',brackets],
      reports:[tr('Reports & payouts','Reportes y premios'),reports],
      accounts:[tr('Bowler accounts','Cuentas de jugadores'),accounts]
    } : {
      results:[tr('Results','Resultados'),results],
      myGames:[tr('Lanes & bowling balls','Pistas y bolas'),myGames],
      brackets:['Brackets',brackets],
      reports:[tr('My payouts','Mis premios'),reports]
    };

    const status = message => { root.querySelector('[data-status]').textContent = message; };

    function render() {
      root.innerHTML = `<nav class="tabs" aria-label="Marathon">
        ${Object.entries(tabs).map(([key,[label]]) =>
          `<button type="button" data-marathon-tab="${key}" class="${key===tab?'active':''}"
            aria-pressed="${key===tab}">${label}</button>`).join('')}</nav>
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
    } : event => {
      const input=event.target;
      const match=/^(ball|lane)([0-9])$/.exec(input.name);
      if (!match || !input.reportValidity()) return;
      const [,field,game]=match;
      equipment[Number(game)][field]=field==='ball' ? input.value : input.value==='' ? null : Number(input.value);
      dirty=true;
      status(tr('Unsaved changes','Cambios sin guardar'));
    };

    root.onsubmit = async event => {
      event.preventDefault();
      const form=event.target;
      if (root.inert) return;
      if (form.hasAttribute('data-equipment') || form.dataset.account) {
        const fields=new FormData(form);
        const unlink=event.submitter?.hasAttribute('data-unlink');
        if (unlink && !confirm(tr('Unlink this bowler account?', '¿Desvincular esta cuenta?'))) return;
        root.inert=true;
        status(tr('Saving…','Guardando…'));
        try {
          if (form.dataset.account) {
            const result=await actions.link(form.dataset.account,unlink ? '' : fields.get('email'));
            if (result.email) {
              links[form.dataset.account]=result.email;
              requests=requests.filter(request=>request.bowler_id!==form.dataset.account&&request.email!==result.email);
            }
            else delete links[form.dataset.account];
          } else {
            const result=await actions.equipment(games.map(game => ({
              ball:fields.get('ball'+game),
              lane:fields.get('lane'+game)==='' ? null : Number(fields.get('lane'+game))
            })));
            equipment=result.games;
            dirty=false;
          }
          render();
          status(tr('Saved.','Guardado.'));
        } catch(error) { status(error.message); }
        finally { root.inert=false; }
        return;
      }
      if (!canManage || !form.hasAttribute('data-add')) return;
      const fields = new FormData(form);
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
    };

    root.onclick = async event => {
      const button = event.target.closest('button[data-save],button[data-draw],button[data-marathon-tab],button[data-show-balance],button[data-notify],button[data-image],button[data-block-pdf],button[data-withdraw]');
      if (!button || root.inert) return;
      if (button.dataset.blockPdf) {
        if (!canManage) return;
        const block=button.dataset.blockPdf;
        const section=block==='session'?root:button.closest('[data-bracket-block]');
        const heading=[actions.title,block==='session'?'':section.querySelector('h2').textContent].filter(Boolean).join(' · ');
        const diagrams=Array.from(section.querySelectorAll('.bracket'),card=>({
          svg:card.querySelector('svg').cloneNode(true),label:card.querySelector('.bracket-head strong').textContent
        }));
        button.disabled=true;
        status(tr('Preparing block PDF…','Preparando PDF del bloque…'));
        try {
          await window.MarathonPDF.download(diagrams,heading,block==='session'?'marathon-session-brackets.pdf':'marathon-block-'+block+'.pdf');
          status(tr('Block PDF downloaded.','PDF del bloque descargado.'));
        } catch(error) {status(tr('Could not download the block PDF.','No se pudo descargar el PDF del bloque.'));}
        finally {button.disabled=false;}
        return;
      }
      if (button.dataset.image) {
        if (canManage) app.downloadBracketImage(button.closest('.bracket').querySelector('svg'),
          'marathon-block-'+button.dataset.image+'.svg');
        return;
      }
      if (button.dataset.showBalance!==undefined) {
        root.querySelector('[data-balance]').focus();
        return;
      }
      if (button.dataset.notify!==undefined) {
        button.disabled=true;
        const feedback=root.querySelector('[data-notify-status]');
        try {
          await actions.notify();
          feedback.textContent=tr('Score notifications enabled.','Notificaciones de puntuación activadas.');
        } catch(error) {feedback.textContent=error.message;}
        finally {button.disabled=false;}
        return;
      }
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
      if(button.dataset.withdraw){
        const bowler=next.bowlers.find(row=>row.id===button.dataset.withdraw);
        if(!bowler||!canWithdraw()||!confirm(tr('Withdraw this bowler from all blocks?','¿Retirar a este jugador de todos los bloques?')))return;
        bowler.entries={A:0,B:0,C:0};
      }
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
        const result = await actions.save(next, revision);
        revision = result.revision;
        report = result.report;
        data.draws = next.draws;
        data.bowlers = next.bowlers;
        dirty = false;
        render();
        status(tr('Saved.','Guardado.'));
      } catch (error) {
        status(error.message);
      } finally {
        root.inert = false;
      }
    };

    render();
  }

  window.Marathon = {mount};
})();
