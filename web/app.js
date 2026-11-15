/* SalesOS Grants – agent console (zero build step) */
(() => {
  const I18N = {
    'brand.sub': { sv: 'Agentkonsol', en: 'Agent console' },
    'nav.home': { sv: 'Översikt', en: 'Overview' },
    'nav.platform': { sv: 'SalesOS plattform', en: 'SalesOS platform' },
    'nav.catalog': { sv: 'Kartläggaren', en: 'Mapper' },
    'nav.match': { sv: 'Matcharen', en: 'Matcher' },
    'nav.draft': { sv: 'Skrivaren', en: 'Writer' },
    'nav.strategy': { sv: 'Strategen', en: 'Strategist' },
    'nav.watch': { sv: 'Bevakaren', en: 'Watcher' },
    'nav.pipeline': { sv: 'Pipen', en: 'Pipeline' },
    'nav.company': { sv: 'Företag', en: 'Company' },
    'home.kicker': { sv: 'Kommandoagenten', en: 'Command agent' },
    'home.title': { sv: 'Bidrag, matchning och ansökningar', en: 'Grants, matching and applications' },
    'home.lead': { sv: 'Sju specialistagenter delar samma katalog och samma regler. Okänt är aldrig tyst godkänt.', en: 'Seven specialist agents share one catalog and one rule engine. Unknown is never a silent pass.' },
    'ics': { sv: 'Ladda kalender (.ics)', en: 'Download calendar (.ics)' },
    'report': { sv: 'Ladda strategi (.md)', en: 'Download strategy (.md)' },
    'aid': { sv: 'De minimis', en: 'De minimis' },
    'strategy.kicker': { sv: 'Strategen', en: 'Strategist' },
    'strategy.title': { sv: 'Fasplan 1–3 och de minimis', en: 'Phase plan 1–3 and de minimis' },
    'strategy.lead': { sv: 'Samma prioritering som i kartläggningen: agera nu, förbered i vinter, längre sikt. De minimis räknas mot 2 Mkr (SE) och 300 000 € (EU).', en: 'Same sequencing as the mapping: act now, prepare this winter, longer term. De minimis is counted against SEK 2M (SE) and €300,000 (EU).' },
    'empty.phase': { sv: 'Inget aktuellt i denna fas.', en: 'Nothing current in this phase.' },
    'checklist': { sv: 'Checklista', en: 'Checklist' },
    'requested': { sv: 'Sökt belopp SEK', en: 'Requested SEK' },
    'field.region': { sv: 'Region', en: 'Region' },
    'field.markets': { sv: 'Marknader (kommaseparerat)', en: 'Markets (comma-separated)' },
    'field.projectTags': { sv: 'Projekttaggar', en: 'Project tags' },
    'field.requestedSEK': { sv: 'Sökt belopp (SEK)', en: 'Requested amount (SEK)' },
    'deleted': { sv: 'Borttagen.', en: 'Removed.' },
    // T-053 — a deployment can require an access key (SALESOS_GRANTS_API_KEY).
    'unlock.kicker': { sv: 'Åtkomst', en: 'Access' },
    'unlock.title': { sv: 'Lås upp konsolen', en: 'Unlock the console' },
    'unlock.lead': {
      sv: 'Den här instansen kräver en åtkomstnyckel. Nyckeln skickas som HTTP-huvud till samma server, hamnar aldrig i en URL och lämnar inte webbläsaren.',
      en: 'This instance requires an access key. It is sent as an HTTP header to this same server, never in a URL, and never leaves the browser otherwise.',
    },
    'unlock.field': { sv: 'Åtkomstnyckel', en: 'Access key' },
    'unlock.placeholder': { sv: 'klistra in nyckeln', en: 'paste the key' },
    'unlock.remember': { sv: 'Kom ihåg på den här enheten', en: 'Remember on this device' },
    'unlock.submit': { sv: 'Lås upp', en: 'Unlock' },
    'unlock.hint': {
      sv: 'Nyckeln sätts vid driftsättning (SALESOS_GRANTS_API_KEY) och delas ut av den som driftar tjänsten.',
      en: 'The key is set at deployment (SALESOS_GRANTS_API_KEY) and handed out by whoever operates the service.',
    },
    'unlock.rejected': {
      sv: 'Servern avvisade nyckeln. Kontrollera den och försök igen.',
      en: 'The server rejected the key. Check it and try again.',
    },
    'unlock.missing': { sv: 'Ange en nyckel.', en: 'Enter a key.' },
    'unlock.session': {
      sv: 'Upplåst för den här fliken (nyckeln glöms när du stänger den).',
      en: 'Unlocked for this tab (the key is forgotten when you close it).',
    },
    'unlock.remembered': { sv: 'Upplåst och ihågkommen på den här enheten.', en: 'Unlocked and remembered on this device.' },
    'lock': { sv: 'Lås', en: 'Lock' },
    'a11y.skip': { sv: 'Hoppa till innehållet', en: 'Skip to content' },
    'a11y.nav': { sv: 'Huvudmeny', en: 'Main navigation' },
    'a11y.company': { sv: 'Välj företag', en: 'Select company' },
    'locked': { sv: 'Nyckeln rensad.', en: 'Key cleared.' },
    'dl.failed': { sv: 'Kunde inte hämta filen.', en: 'Could not download the file.' },
    'home.cta.match': { sv: 'Kör matchning', en: 'Run matching' },
    'home.cta.profile': { sv: 'Komplettera profil', en: 'Complete profile' },
    'kpi.grants': { sv: 'Bidrag i katalogen', en: 'Grants in catalog' },
    'kpi.open': { sv: 'Öppna fönster', en: 'Open windows' },
    'kpi.soon': { sv: 'Stänger inom 30 dagar', en: 'Closing within 30 days' },
    'kpi.apps': { sv: 'Spårade ansökningar', en: 'Tracked applications' },
    'kpi.complete': { sv: 'Profilkompletthet', en: 'Profile completeness' },
    'next': { sv: 'Nästa steg', en: 'Next steps' },
    'briefing': { sv: 'Agentbriefing', en: 'Agent briefing' },
    'play': { sv: 'Spela briefing', en: 'Play briefing' },
    'catalog.kicker': { sv: 'Kartläggaren', en: 'Mapper' },
    'catalog.title': { sv: 'Kvalitetssäkrad bidragskatalog', en: 'Curated grant catalog' },
    'catalog.lead': { sv: 'Nationellt, EU, regionalt, skatteincitament och rådgivning. Varje post har källor och kontroll datum.', en: 'National, EU, regional, tax incentives and advisory. Every entry has sources and a checked-on date.' },
    'search': { sv: 'Sök namn, givare, tagg…', en: 'Search name, provider, tag…' },
    'all': { sv: 'Alla', en: 'All' },
    'phase': { sv: 'Fas', en: 'Phase' },
    'match.kicker': { sv: 'Matcharen', en: 'Matcher' },
    'match.title': { sv: 'Behörighet mot företagsprofilen', en: 'Eligibility against the company profile' },
    'match.lead': { sv: 'Hard-regel underkänd → ej behörig. Hard-regel okänd → needs-review. Soft-regel underkänd → villkorlig.', en: 'Hard rule fail → ineligible. Hard rule unknown → needs-review. Soft rule fail → conditional.' },
    'followup': { sv: 'Följdfrågor att ställa', en: 'Follow-up questions' },
    'draft.kicker': { sv: 'Skrivaren', en: 'Writer' },
    'draft.title': { sv: 'Ansökningsutkast', en: 'Application draft' },
    'draft.lead': { sv: 'Masterstruktur: bakgrund, problem, innovation, mål, plan, konsortium, nytta, budget, checklista.', en: 'Master structure: background, problem, innovation, goals, plan, consortium, benefit, budget, checklist.' },
    'generate': { sv: 'Generera utkast', en: 'Generate draft' },
    'copy': { sv: 'Kopiera', en: 'Copy' },
    'download': { sv: 'Ladda ner .md', en: 'Download .md' },
    'track': { sv: 'Spåra i pipen', en: 'Track on pipeline' },
    'watch.kicker': { sv: 'Bevakaren', en: 'Watcher' },
    'watch.title': { sv: 'Ansökningsfönster och deadlines', en: 'Application windows and deadlines' },
    'watch.lead': { sv: 'Öppna utlysningar sorterade efter dagar kvar. Återkommande program flaggas när omgången stängt.', en: 'Open calls sorted by days left. Recurring programmes are flagged when a round has closed.' },
    'days': { sv: 'Visa fönster inom', en: 'Show windows within' },
    'freshness': { sv: 'Katalogvård', en: 'Catalog care' },
    'freshness.ok': { sv: 'Katalogen är uppdaterad.', en: 'The catalog is up to date.' },
    'pipe.kicker': { sv: 'Pipen', en: 'Pipeline' },
    'pipe.title': { sv: 'Ansökningar per status', en: 'Applications by status' },
    'pipe.lead': { sv: 'Från identifierad till beviljad. En rad per företag × bidrag.', en: 'From identified to awarded. One row per company × grant.' },
    'empty.pipe': { sv: 'Inget i pipen ännu. Spåra ett bidrag från matchning eller utkast.', en: 'Pipeline is empty. Track a grant from matching or a draft.' },
    'co.kicker': { sv: 'Företagsprofil', en: 'Company profile' },
    'onboard.title': { sv: 'Skapa den första företagsprofilen', en: 'Create the first company profile' },
    'onboard.lead': { sv: 'Konsolen saknar företagsprofil (t.ex. vid körning från ett installerat paket, där exempelbolagen inte ingår). Lägg in namn, id och land så kör de sju agenterna direkt.', en: 'The console has no company profile (for example when running from an installed package, which does not ship the sample companies). Add a name, id and country and the seven agents run immediately.' },
    'onboard.name': { sv: 'Företagsnamn', en: 'Company name' },
    'onboard.id': { sv: 'Internt id (t.ex. acme-ab)', en: 'Internal id (e.g. acme-ab)' },
    'onboard.country': { sv: 'Land (ISO-kod, t.ex. SE)', en: 'Country (ISO code, e.g. SE)' },
    'onboard.create': { sv: 'Skapa profil och kör agenterna', en: 'Create profile and run the agents' },
    'onboard.created': { sv: 'Profil skapad.', en: 'Profile created.' },
    'onboard.missing': { sv: 'Fyll i namn, id och land.', en: 'Fill in name, id and country.' },
    'co.title': { sv: 'Nyckeltal som styr behörighet', en: 'Figures that drive eligibility' },
    'co.lead': { sv: 'Okända värden ger needs-review – aldrig tyst godkänt. Spara så matchas katalogen om.', en: 'Unknown values become needs-review – never a silent pass. Save to rematch the catalog.' },
    'save': { sv: 'Spara profil', en: 'Save profile' },
    'saved': { sv: 'Profilen sparad.', en: 'Profile saved.' },
    'copied': { sv: 'Kopierat.', en: 'Copied.' },
    'tracked': { sv: 'Tillagd i pipen.', en: 'Added to pipeline.' },
    'missing': { sv: 'Saknas', en: 'Missing' },
    'bestFor': { sv: 'Passar när', en: 'Best for' },
    'watchFor': { sv: 'Se upp för', en: 'Watch for' },
    'rules': { sv: 'Behörighetsregler', en: 'Eligibility rules' },
    'sources': { sv: 'Källor', en: 'Sources' },
    'openCall': { sv: 'Utlysning', en: 'Call' },
    'type.national': { sv: 'Nationellt', en: 'National' },
    'type.eu': { sv: 'EU', en: 'EU' },
    'type.regional': { sv: 'Regionalt', en: 'Regional' },
    'type.tax': { sv: 'Skatt', en: 'Tax' },
    'type.advisory': { sv: 'Råd', en: 'Advisory' },
    'status.eligible': { sv: 'Behörig', en: 'Eligible' },
    'status.conditional': { sv: 'Villkorlig', en: 'Conditional' },
    'status.needs-review': { sv: 'Granska', en: 'Review' },
    'status.ineligible': { sv: 'Ej behörig', en: 'Ineligible' },
    'pipe.identified': { sv: 'Identifierad', en: 'Identified' },
    'pipe.reviewing': { sv: 'Granskas', en: 'Reviewing' },
    'pipe.drafting': { sv: 'Utkast', en: 'Drafting' },
    'pipe.submitted': { sv: 'Inlämnad', en: 'Submitted' },
    'pipe.awarded': { sv: 'Beviljad', en: 'Awarded' },
    'pipe.rejected': { sv: 'Avslag', en: 'Rejected' },
    'pipe.withdrawn': { sv: 'Återkallad', en: 'Withdrawn' },
    'field.employees': { sv: 'Anställda', en: 'Employees' },
    'field.revenue': { sv: 'Omsättning (SEK)', en: 'Revenue (SEK)' },
    'field.balanceTotal': { sv: 'Balansomslutning (SEK)', en: 'Balance sheet (SEK)' },
    'field.foundedYear': { sv: 'Grundat år', en: 'Year founded' },
    'field.stateAidLast3Years': { sv: 'Statligt stöd 3 år (SEK)', en: 'State aid 3 years (SEK)' },
    'field.distributedProfits': { sv: 'Utdelad vinst', en: 'Distributed profits' },
    'field.hasPrototype': { sv: 'Prototyp', en: 'Prototype' },
    'field.trlEstimate': { sv: 'TRL 1–9', en: 'TRL 1–9' },
    'field.consortiumSize': { sv: 'Konsortium', en: 'Consortium' },
    'yes': { sv: 'Ja', en: 'Yes' },
    'no': { sv: 'Nej', en: 'No' },
    'unknown': { sv: 'Okänt', en: 'Unknown' },
    'err': { sv: 'Något gick fel.', en: 'Something went wrong.' },
  };

  const TYPES = ['national', 'eu', 'regional', 'tax', 'advisory'];
  const PIPE = ['identified', 'reviewing', 'drafting', 'submitted', 'awarded', 'rejected', 'withdrawn'];
  const PIPE_COLS = [
    ['identified', 'reviewing'],
    ['drafting'],
    ['submitted'],
    ['awarded', 'rejected', 'withdrawn'],
  ];

  function store(key, fallback) {
    try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
  }
  function storeSet(key, value) {
    try { localStorage.setItem(key, value); } catch { /* iframe may block storage */ }
  }

  // T-053 — the access key for a deployment that requires one.
  // Two stores on purpose: `sessionStorage` is the default (gone when the tab
  // closes) and `localStorage` only when the user ticks "remember on this
  // device". Either can be unavailable (private mode, iframe), so every access
  // is guarded and a missing store simply means "the key is asked for again".
  const KEY_MEM = 'grants.apiKey';
  const KEY_TAB = 'grants.apiKeySession';
  // Fallback for contexts where both stores are unavailable or full (private
  // mode, blocked third-party storage, quota). Without it an entered key would
  // be forgotten immediately and the unlock view would loop.
  let keyMemory = '';

  function keyGet() {
    try {
      const stored = sessionStorage.getItem(KEY_TAB) || localStorage.getItem(KEY_MEM);
      if (stored) return stored;
    } catch { /* storage unavailable: fall through to memory */ }
    return keyMemory;
  }
  function keyPut(value, remember) {
    keyMemory = value;
    try {
      if (remember) {
        localStorage.setItem(KEY_MEM, value);
        sessionStorage.removeItem(KEY_TAB);
      } else {
        sessionStorage.setItem(KEY_TAB, value);
        localStorage.removeItem(KEY_MEM);
      }
    } catch { /* storage blocked: the key still works for this page load */ }
  }
  function keyClear() {
    keyMemory = '';
    try { sessionStorage.removeItem(KEY_TAB); } catch { /* ignore */ }
    try { localStorage.removeItem(KEY_MEM); } catch { /* ignore */ }
  }
  /** Headers for a call that may need the access key. Never puts it in a URL. */
  function authHeaders(extra) {
    const key = keyGet();
    return key ? { ...(extra || {}), 'x-api-key': key } : { ...(extra || {}) };
  }

  let hydrateGeneration = 0;

  const state = {
    lang: store('grants.lang', 'sv') === 'en' ? 'en' : 'sv',
    view: 'home',
    id: '',
    companyId: store('grants.company', ''),
    companies: [],
    grants: [],
    stats: null,
    orch: null,
    match: null,
    reminders: [],
    applications: [],
    selectedGrant: null,
    draftMd: '',
    freshness: null,
    q: '',
    type: '',
    statusFilter: '',
    days: 45,
    toast: '',
    // T-053: read from /health. `needsKey` is the gate for the unlock view.
    keyRequired: false,
    needsKey: false,
    keyRejected: false,
  };

  const T = (k) => (I18N[k] && I18N[k][state.lang]) || k;
  /**
   * T-054 — a percentage as a width-bucket class (`w-90`) instead of an inline
   * `style` attribute, which the response policy no longer allows. Rounds to the
   * nearest 5% and clamps, so a nonsense score cannot produce a missing class.
   */
  const widthClass = (pct) => {
    const n = Number(pct);
    if (!Number.isFinite(n)) return 'w-0';
    return 'w-' + Math.max(0, Math.min(100, Math.round(n / 5) * 5));
  };
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const pick = (t) => (t && (t[state.lang] || t.sv)) || '';
  // Singular/plural agreement for count phrases ("1 dag" / "2 dagar").
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  async function api(path, opts) {
    const options = opts || {};
    const sep = path.includes('?') ? '&' : '?';
    const res = await fetch(path + sep + 'lang=' + state.lang, {
      ...options,
      headers: authHeaders({ ...(options.headers || {}), 'Content-Type': 'application/json' }),
      body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
    });
    const text = await res.text();
    let data;
    try { data = text ? JSON.parse(text) : null; } catch { data = { error: text }; }
    // A 401 means the key is missing or wrong (or that this deployment wants one
    // and none was sent). Show the unlock view instead of letting every call
    // collapse into the "no company profile" empty state, which would blame the
    // data for an access problem.
    if (res.status === 401) {
      state.needsKey = true;
      state.keyRejected = Boolean(keyGet());
      render();
    }
    if (!res.ok) throw new Error((data && data.error) || res.statusText);
    return data;
  }

  /**
   * Ask the server whether it enforces `x-api-key`, so the key can be requested
   * up front. `/health` is the one route that is always open; if it is missing
   * or unreachable the console behaves exactly as before.
   */
  async function checkAuth() {
    try {
      const res = await fetch('/health', { headers: { Accept: 'application/json' } });
      if (!res.ok) return;
      const info = await res.json();
      state.keyRequired = Boolean(info && info.apiKeyRequired);
      if (state.keyRequired && !keyGet()) state.needsKey = true;
    } catch { /* offline, or a host that does not serve /health: leave as-is */ }
  }

  /**
   * Download a file through `fetch` so the access key can travel in a header.
   * A plain navigational link (an anchor whose href points under `/v1`) cannot
   * carry one, which is why the report and the calendar used to break as soon as
   * a key was configured.
   */
  async function download(url, filename) {
    const res = await fetch(url, { headers: authHeaders() });
    if (!res.ok) { toast(T('dl.failed')); return; }
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 0);
  }

  function go(hash) {
    location.hash = hash.startsWith('#') ? hash : '#/' + hash;
  }

  function parseHash() {
    const h = (location.hash || '#/home').replace(/^#\/?/, '');
    const [view, ...rest] = h.split('/');
    state.view = view || 'home';
    state.id = rest.join('/');
  }

  function money(n, cur) {
    if (n === undefined || n === null) return '';
    const c = cur || 'SEK';
    return Number(n).toLocaleString(state.lang === 'sv' ? 'sv-SE' : 'en-GB') + ' ' + c;
  }

  function amount(g) {
    if (!g || !g.amount) return '';
    const a = g.amount;
    if (a.min != null && a.max != null) return money(a.min, a.currency) + ' – ' + money(a.max, a.currency);
    return money(a.min ?? a.max, a.currency);
  }

  function toast(msg) {
    state.toast = msg;
    render();
    setTimeout(() => { if (state.toast === msg) { state.toast = ''; render(); } }, 2200);
  }

  /**
   * Wrap an async DOM event handler so a failed call is reported to the user.
   *
   * Every mutating interaction (track, delete, status change, checklist, saved
   * profile, download) used to `await api(...)` inside a bare `async` listener:
   * a 400 from validation or a 500 from the server rejected into an unhandled
   * promise, the console stayed silent, and the interaction looked successful.
   * Now the message is shown and the view is re-rendered from known state.
   */
  function guard(handler) {
    return (event) => {
      Promise.resolve()
        .then(() => handler(event))
        .catch((err) => {
          // A 401 already switched the console to the unlock view; a second
          // toast would only cover it with a lower-level message.
          if (state.needsKey) { render(); return; }
          toast((err && err.message) || T('err'));
        });
    };
  }

  function ring(score) {
    const r = 30, c = 2 * Math.PI * r;
    const off = c * (1 - score / 100);
    return `<svg class="ring" viewBox="0 0 72 72" aria-hidden="true">
      <circle cx="36" cy="36" r="${r}" fill="none" stroke="#27313D" stroke-width="6"/>
      <circle cx="36" cy="36" r="${r}" fill="none" stroke="#FFC857" stroke-width="6" stroke-linecap="round"
        stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 36 36)"/>
      <text x="36" y="41" text-anchor="middle" font-size="16" font-weight="700" font-family="Inter,system-ui,sans-serif" fill="#E8EEF5">${score}</text>
    </svg>`;
  }

  function mdToHtml(src) {
    const lines = src.split('\n');
    const out = [];
    let list = false;
    const flush = () => { if (list) { out.push('</ul>'); list = false; } };
    const inline = (s) => esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/_(.+?)_/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code>$1</code>');
    for (const line of lines) {
      if (line.startsWith('# ')) { flush(); out.push('<h1>' + inline(line.slice(2)) + '</h1>'); }
      else if (line.startsWith('## ')) { flush(); out.push('<h2>' + inline(line.slice(3)) + '</h2>'); }
      else if (line.startsWith('### ')) { flush(); out.push('<h3>' + inline(line.slice(4)) + '</h3>'); }
      else if (line.startsWith('> ')) { flush(); out.push('<blockquote>' + inline(line.slice(2)) + '</blockquote>'); }
      else if (line.startsWith('- ')) {
        if (!list) { out.push('<ul>'); list = true; }
        out.push('<li>' + inline(line.slice(2)) + '</li>');
      }
      else if (line.trim() === '') { flush(); }
      else { flush(); out.push('<p>' + inline(line) + '</p>'); }
    }
    flush();
    return out.join('\n');
  }

  function nav() {
    const items = [
      ['home', '01', T('nav.home')],
      ['catalog', '02', T('nav.catalog')],
      ['match', '03', T('nav.match')],
      ['draft', '04', T('nav.draft')],
      ['strategy', '05', T('nav.strategy')],
      ['watch', '06', T('nav.watch')],
      ['pipeline', '07', T('nav.pipeline')],
      ['company', '08', T('nav.company')],
    ];
    const companies = state.companies.map((c) =>
      `<option value="${esc(c.id)}"${c.id === state.companyId ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
    return `<nav class="nav" aria-label="${esc(T('a11y.nav'))}">
      <div class="brand">
        <img src="/assets/mark.svg" alt="SalesOS Grants" width="38" height="38">
        <div class="brand-name">SalesOS Grants<small>${T('brand.sub')}</small></div>
      </div>
      ${items.map(([id, n, label]) =>
        `<a class="item${state.view === id || (id === 'catalog' && state.view === 'grant') ? ' active' : ''}" href="#/${id}" data-go="${id}"${
          state.view === id || (id === 'catalog' && state.view === 'grant') ? ' aria-current="page"' : ''}>
          <span class="glyph" aria-hidden="true">${n}</span>${esc(label)}</a>`).join('')}
      <div class="nav-foot">
        <a class="platform-return" href="https://salesos.se/" target="_blank" rel="noopener noreferrer">${esc(T('nav.platform'))}</a>
        <div class="lang">
          <button type="button" class="${state.lang === 'sv' ? 'on' : ''}" data-lang="sv" aria-pressed="${state.lang === 'sv'}" lang="sv">SV</button>
          <button type="button" class="${state.lang === 'en' ? 'on' : ''}" data-lang="en" aria-pressed="${state.lang === 'en'}" lang="en">EN</button>
          ${state.keyRequired ? `<button type="button" data-lock title="${esc(T('lock'))}">&#128274;</button>` : ''}
        </div>
        <select class="company-select" data-company aria-label="${esc(T('a11y.company'))}">${companies}</select>
        <div class="hint">${esc((state.companies.find((c) => c.id === state.companyId) || {}).name || '')}</div>
      </div>
    </nav>`;
  }

  function pageHead(kicker, title, lead) {
    return `<header class="page-head"><div>
      <div class="kicker">${esc(kicker)}</div>
      <h1>${esc(title)}</h1>
      <p>${esc(lead)}</p>
    </div></header>`;
  }

  function renderHome() {
    const o = state.orch;
    const s = (o && o.stats) || state.stats || {};
    const complete = o ? o.completeness.score : '–';
    const agents = (o && o.agents) || [];
    const next = (o && o.next) || [];
    const briefing = o && o.briefing;
    const audio = state.lang === 'en' ? '/assets/briefing-en.mp3' : '/assets/briefing-sv.mp3';
    return `${pageHead(T('home.kicker'), T('home.title'), T('home.lead'))}
      <section class="hero">
        <div class="hero-inner">
          <div class="kicker">SalesOS · ${esc((o && o.company && o.company.name) || state.companyId)}</div>
          <h2>${esc(briefing ? pick(briefing.headline) : T('home.title'))}</h2>
          <p>${esc(briefing ? briefing.spokenText : T('home.lead'))}</p>
          <div class="row-actions">
            <button class="btn gold" data-go="match">${T('home.cta.match')}</button>
            <button class="btn ghost on-hero" data-go="company">${T('home.cta.profile')}</button>
          </div>
          <div class="audio-bar">
            <audio controls preload="none" src="${audio}"></audio>
            <span class="tiny">${T('play')}</span>
          </div>
        </div>
      </section>
      <div class="grid grid-4">
        ${kpi(s.grants, T('kpi.grants'))}
        ${kpi(s.openWindows, T('kpi.open'))}
        ${kpi(s.closingSoon, T('kpi.soon'))}
        ${kpi(typeof complete === 'number' ? complete + '%' : complete, T('kpi.complete'))}
      </div>
      <div class="spacer"></div>
      <div class="grid agents">
        ${agents.map((a, i) => `<article class="card">
          <div class="kicker">0${i + 1} · ${esc(a.id)}</div>
          <h3>${esc(pick(a.name))}</h3>
          <p class="tiny">${esc(pick(a.mission))}</p>
        </article>`).join('')}
      </div>
      <div class="spacer"></div>
      ${aidBar(o && o.aid)}
      <div class="spacer"></div>
      <div class="grid grid-2">
        <section class="card">
          <div class="kicker">${T('next')}</div>
          ${(next.map((n) => `<p><a href="${esc(n.href)}"><strong>${esc(pick(n.title))}</strong></a><br><span class="tiny">${esc(pick(n.detail))}</span></p>`).join('')) || '<p class="muted">–</p>'}
        </section>
        <section class="card">
          <div class="kicker">${T('briefing')}</div>
          <ul>${(briefing ? briefing.bullets : []).map((b) => `<li>${esc(pick(b))}</li>`).join('')}</ul>
        </section>
      </div>`;
  }

  function kpi(n, l) {
    return `<div class="card kpi"><div class="n">${n ?? '–'}</div><div class="l">${esc(l)}</div></div>`;
  }

  function aidBar(aid) {
    if (!aid) return '';
    const pct = Math.max(0, Math.min(100, Math.round((aid.usedSEK / (aid.capSEK || 1)) * 100)));
    return `<section class="card aid${aid.warning ? ' warn' : ''}">
      <div class="kicker">${T('aid')} · ${pct}%</div>
      <div class="score"><span class="${widthClass(pct)}"></span></div>
      <p class="tiny">${esc(pick(aid.note))}</p>
    </section>`;
  }

  function renderCatalog() {
    const q = state.q.toLowerCase();
    const rows = state.grants.filter((g) => {
      if (state.type && g.type !== state.type) return false;
      if (!q) return true;
      return `${g.id} ${g.provider} ${g.name} ${g.summary} ${(g.fitTags || []).join(' ')}`.toLowerCase().includes(q);
    });
    return `${pageHead(T('catalog.kicker'), T('catalog.title'), T('catalog.lead'))}
      <input class="search" data-q placeholder="${esc(T('search'))}" value="${esc(state.q)}">
      <div class="filters">
        <button class="chip${state.type === '' ? ' on' : ''}" data-type="">${T('all')}</button>
        ${TYPES.map((t) => `<button class="chip${state.type === t ? ' on' : ''}" data-type="${t}">${T('type.' + t)}</button>`).join('')}
      </div>
      <div class="grid grid-3">
        ${rows.map((g) => `<article class="card grant-card" data-go="grant/${esc(g.id)}">
          <div class="meta">
            <span class="chip">${T('type.' + g.type)}</span>
            <span class="chip">${T('phase')} ${g.phase}</span>
          </div>
          <h3>${esc(g.name)}</h3>
          <div class="tiny">${esc(g.provider)}</div>
          <p class="tiny">${esc(g.summary)}</p>
          <div class="amount">${esc(amount(g))}</div>
          <div class="tiny">${esc(g.urgency && pick(g.urgency.note))}</div>
        </article>`).join('')}
      </div>`;
  }

  function renderGrant() {
    const g = state.selectedGrant;
    if (!g) return '<p class="muted">…</p>';
    return `${pageHead(g.provider, pick(g.name), pick(g.summary))}
      <div class="row-actions mb-16">
        <a class="btn gold" href="#/match">${T('nav.match')}</a>
        <a class="btn" href="#/draft/${esc(g.id)}">${T('generate')}</a>
        <button class="btn ghost" data-track="${esc(g.id)}">${T('track')}</button>
        <a class="btn ghost" href="${esc(g.url)}" target="_blank" rel="noopener">${T('openCall')}</a>
      </div>
      <div class="grid grid-2">
        <section class="card">
          <div class="kicker">${T('bestFor')}</div>
          <p>${esc(pick(g.bestFor))}</p>
          <div class="kicker">${T('watchFor')}</div>
          <p>${esc(pick(g.watchFor))}</p>
          <p class="tiny">${esc(amount(g))}${g.fundingRate != null ? ' · ' + Math.round(g.fundingRate * 100) + '%' : ''}</p>
          <p class="tiny">${esc(g.urgency && pick(g.urgency.note))}</p>
        </section>
        <section class="card">
          <div class="kicker">${T('rules')}</div>
          <ul class="rules">${(g.eligibility || []).map((r) =>
            `<li><span class="dot unknown"></span><div><strong>${esc(pick(r.label))}</strong><div class="tiny">${esc(r.severity)} · ${esc(r.field)} ${esc(r.op)} ${esc(r.value ?? ((r.min ?? '') + '–' + (r.max ?? '')))}</div></div></li>`).join('') || '<li class="tiny">–</li>'}</ul>
          <div class="kicker mt-16">${T('sources')}</div>
          <ul>${(g.sources || []).map((s) => `<li class="tiny"><a href="${esc(s)}" target="_blank" rel="noopener">${esc(s)}</a></li>`).join('')}</ul>
        </section>
      </div>`;
  }

  function renderMatch() {
    const m = state.match;
    if (!m) return '<p class="muted">…</p>';
    const counts = { eligible: 0, conditional: 0, 'needs-review': 0, ineligible: 0 };
    m.matches.forEach((x) => { counts[x.status] += 1; });
    const rows = m.matches.filter((x) => !state.statusFilter || x.status === state.statusFilter);
    return `${pageHead(T('match.kicker'), T('match.title'), T('match.lead'))}
      <div class="grid grid-4 mb-16">
        ${['eligible', 'conditional', 'needs-review', 'ineligible'].map((s) =>
          `<button class="card kpi pointer" data-status="${s}">
            <div class="n">${counts[s]}</div><div class="l">${T('status.' + s)}</div></button>`).join('')}
      </div>
      ${m.followUpQuestions.length ? `<section class="follow"><div class="kicker">${T('followup')}</div>
        <ol>${m.followUpQuestions.map((q) => `<li>${esc(pick(q))}</li>`).join('')}</ol></section>` : ''}
      <table class="table">
        <thead><tr><th></th><th>${state.lang === 'sv' ? 'Bidrag' : 'Grant'}</th><th>Score</th><th>${T('phase')}</th><th></th></tr></thead>
        <tbody>
          ${rows.map((x) => `<tr class="click" data-go="grant/${esc(x.grantId)}">
            <td><span class="status ${x.status}">${T('status.' + x.status)}</span></td>
            <td><strong>${esc(pick(x.grant.name))}</strong><div class="tiny">${esc(x.grant.provider)} · ${esc(pick(x.recommendation))}</div>
              <div class="score mt-4"><span class="${widthClass(x.score)}"></span></div>
              <ul class="rules">${x.ruleOutcomes.map((r) =>
                `<li><span class="dot ${r.status}"></span>${esc(pick(r.label))}</li>`).join('')}</ul>
            </td>
            <td>${x.score}</td>
            <td>p${x.phase}</td>
            <td><button class="btn small ghost" data-track="${esc(x.grantId)}">${T('track')}</button>
                <a class="btn small" href="#/draft/${esc(x.grantId)}">${T('generate')}</a></td>
          </tr>`).join('')}
        </tbody>
      </table>`;
  }

  function renderDraft() {
    const grants = (state.match && state.match.matches) || [];
    const options = (grants.length ? grants : state.grants.map((g) => ({ grantId: g.id, grant: g, score: 0 }))).map((m) => {
      const id = m.grantId || m.id;
      const name = pick(m.grant ? m.grant.name : { sv: m.name, en: m.name });
      return `<option value="${esc(id)}"${id === state.id ? ' selected' : ''}>${esc(name)}${m.score ? ' · ' + m.score : ''}</option>`;
    }).join('');
    return `${pageHead(T('draft.kicker'), T('draft.title'), T('draft.lead'))}
      <div class="split">
        <aside class="card">
          <label>${state.lang === 'sv' ? 'Bidrag' : 'Grant'}
            <select data-draft-grant>${options}</select>
          </label>
          <div class="row-actions mt-8">
            <button class="btn gold" data-gen>${T('generate')}</button>
            <button class="btn ghost" data-copy ${state.draftMd ? '' : 'disabled'}>${T('copy')}</button>
            <button class="btn ghost" data-dl ${state.draftMd ? '' : 'disabled'}>${T('download')}</button>
            <button class="btn ghost" data-track="${esc(state.id)}" ${state.id ? '' : 'disabled'}>${T('track')}</button>
          </div>
        </aside>
        <article class="md">${state.draftMd ? mdToHtml(state.draftMd) : `<p class="muted">${T('draft.lead')}</p>`}</article>
      </div>`;
  }

  function renderStrategy() {
    const o = state.orch;
    const plan = o && o.strategy;
    const phases = (plan && plan.phases) || [];
    return `${pageHead(T('strategy.kicker'), T('strategy.title'), T('strategy.lead'))}
      ${aidBar(o && o.aid)}
      <div class="row-actions my-16">
        <button type="button" class="btn gold" data-dl-url="/v1/report?companyId=${encodeURIComponent(state.companyId)}&lang=${state.lang}" data-dl-name="strategi.md">${T('report')}</button>
      </div>
      <div class="grid grid-3">${phases.map((ph) => `<section class="card">
        <div class="kicker">${T('phase')} ${ph.phase}</div>
        <h3>${esc(pick(ph.title))}</h3>
        ${ph.matches.length
          ? ph.matches.map((m) => `<p><a href="#/grant/${esc(m.grantId)}"><strong>${esc(pick(m.grant.name))}</strong></a>
              <span class="status ${m.status}">${T('status.' + m.status)}</span>
              <div class="tiny">${esc(pick(m.recommendation))}</div></p>`).join('')
          : `<p class="muted">${T('empty.phase')}</p>`}
      </section>`).join('')}</div>`;
  }

  function freshnessBar(f) {
    if (!f) return '';
    if (!f.rows.length) return `<p class="card">${esc(T('freshness'))}: ${esc(T('freshness.ok'))}</p>`;
    const worst = f.rows.filter((r) => r.dead).length;
    const text = state.lang === 'sv'
      ? `${f.rows.length} av ${f.grants} poster behöver granskas (${count(worst, 'stängd engångsutlysning', 'stängda engångsutlysningar')}, ${count(f.closed.length, 'stängt fönster', 'stängda fönster')}).`
      : `${f.rows.length} of ${f.grants} entries need review (${count(worst, 'closed one-off call', 'closed one-off calls')}, ${count(f.closed.length, 'closed window', 'closed windows')}).`;
    return `<p class="card"><strong>${esc(T('freshness'))}</strong> — ${esc(text)}</p>`;
  }

  function renderWatch() {
    const rows = state.reminders;
    return `${pageHead(T('watch.kicker'), T('watch.title'), T('watch.lead'))}
      ${freshnessBar(state.freshness)}
      <div class="filters">
        <span class="tiny">${T('days')}</span>
        ${[14, 30, 45, 90].map((d) => `<button class="chip${state.days === d ? ' on' : ''}" data-days="${d}">${d}d</button>`).join('')}
        <button type="button" class="btn small ghost" data-dl-url="/v1/calendar.ics?days=${state.days}&lang=${state.lang}" data-dl-name="bidragskalender.ics">${T('ics')}</button>
      </div>
      <table class="table">
        <thead><tr><th></th><th>${state.lang === 'sv' ? 'Bidrag' : 'Grant'}</th><th>${T('phase')}</th></tr></thead>
        <tbody>${rows.map((r) => `<tr class="click" data-go="grant/${esc(r.grantId)}">
          <td><strong>${r.daysToClose ?? '–'}d</strong></td>
          <td><strong>${esc(pick(r.grantName))}</strong><div class="tiny">${esc(r.provider)} · ${esc(pick(r.note))}</div></td>
          <td>p${r.phase}</td>
        </tr>`).join('') || `<tr><td colspan="3" class="muted">–</td></tr>`}</tbody>
      </table>`;
  }

  function renderPipeline() {
    const apps = state.applications;
    if (!apps.length) {
      return `${pageHead(T('pipe.kicker'), T('pipe.title'), T('pipe.lead'))}<p class="card">${T('empty.pipe')}</p>`;
    }
    const aid = state.orch && state.orch.aid;
    return `${pageHead(T('pipe.kicker'), T('pipe.title'), T('pipe.lead'))}
      ${aidBar(aid)}
      <div class="kanban">${PIPE_COLS.map((group) => `<div class="col">
        <h4>${group.map((s) => T('pipe.' + s)).join(' · ')}</h4>
        ${apps.filter((a) => group.includes(a.status)).map((a) => `<article class="pipe-card">
          <strong>${esc(a.grantName || a.grantId)}</strong>
          <div class="tiny">${esc(a.companyId)} · ${esc(a.provider || '')}</div>
          <select data-app="${esc(a.id)}">${PIPE.map((s) =>
            `<option value="${s}"${s === a.status ? ' selected' : ''}>${T('pipe.' + s)}</option>`).join('')}</select>
          <label class="tiny">${T('requested')}
            <input type="number" class="w-full" data-req="${esc(a.id)}" value="${a.requestedSEK ?? ''}">
          </label>
          <div class="tiny mt-4">${T('checklist')}</div>
          ${(a.checklist || []).map((item) => `<label class="check">
            <input type="checkbox" data-check="${esc(a.id)}" data-item="${esc(item.id)}" ${item.done ? 'checked' : ''}>
            ${esc(pick(item.label))}
          </label>`).join('')}
          <button class="btn small ghost" data-del="${esc(a.id)}">×</button>
        </article>`).join('')}
      </div>`).join('')}</div>`;
  }

  function renderCompany() {
    const o = state.orch;
    const c = (o && o.company) || {};
    const comp = o && o.completeness;
    const val = (k) => c[k] === undefined || c[k] === null ? '' : c[k];
    const boolSel = (k) => {
      const v = c[k];
      return `<select name="${k}">
        <option value=""${v === undefined ? ' selected' : ''}>${T('unknown')}</option>
        <option value="true"${v === true ? ' selected' : ''}>${T('yes')}</option>
        <option value="false"${v === false ? ' selected' : ''}>${T('no')}</option>
      </select>`;
    };
    return `${pageHead(T('co.kicker'), c.name || T('co.title'), T('co.lead'))}
      <section class="card completeness mb-16">
        ${ring(comp ? comp.score : 0)}
        <div>
          <div class="kicker">${T('kpi.complete')}</div>
          <strong>${comp ? comp.score : 0}%</strong>
          <ul class="gaps">${(comp ? comp.missing : []).slice(0, 6).map((g) =>
            `<li>${esc(pick(g.label))} <span class="tiny">(${esc(g.impact)})</span></li>`).join('')}</ul>
        </div>
      </section>
      <form class="card form-grid" data-profile>
        ${['employees', 'revenue', 'balanceTotal', 'foundedYear', 'stateAidLast3Years', 'trlEstimate', 'consortiumSize'].map((f) =>
          `<label>${T('field.' + f)}<input name="${f}" type="number" value="${esc(val(f))}"></label>`).join('')}
        <label>${T('field.distributedProfits')}${boolSel('distributedProfits')}</label>
        <label>${T('field.hasPrototype')}${boolSel('hasPrototype')}</label>
        <label>${T('field.region')}<input name="region" value="${esc(val('region'))}"></label>
        <label>${T('field.markets')}<input name="markets" value="${esc((c.markets || []).join(', '))}"></label>
        <label>${T('field.projectTags')}<input name="projectTags" value="${esc((c.projectTags || []).join(', '))}"></label>
        <label>${T('field.requestedSEK')}<input name="requestedSEK" type="number" value="${esc((c.budget && c.budget.requestedSEK) || '')}"></label>
        <div class="span row-actions"><button class="btn gold" type="submit">${T('save')}</button></div>
      </form>`;
  }

  /**
   * T-053 — the unlock view. A real `<form>` so Enter submits and the password
   * field is focused on arrival; one field, one checkbox, no other state.
   */
  function renderUnlock() {
    return `${pageHead(T('unlock.kicker'), T('unlock.title'), T('unlock.lead'))}
      <form class="card form-grid" data-unlock>
        <label>${T('unlock.field')}<input name="key" type="password" required autofocus autocomplete="off"
          spellcheck="false" placeholder="${esc(T('unlock.placeholder'))}"></label>
        <label class="check"><input name="remember" type="checkbox" value="1"> ${esc(T('unlock.remember'))}</label>
        <div class="span row-actions"><button class="btn gold" type="submit">${T('unlock.submit')}</button></div>
      </form>
      <p class="card tiny">${esc(state.keyRejected ? T('unlock.rejected') : T('unlock.hint'))}</p>`;
  }

  function renderOnboarding() {
    return `${pageHead(T('co.kicker'), T('onboard.title'), T('onboard.lead'))}
      <form class="card form-grid" data-onboard>
        <label>${T('onboard.name')}<input name="name" required autocomplete="organization"></label>
        <label>${T('onboard.id')}<input name="id" required pattern="[A-Za-z0-9_-]{1,128}" autocomplete="off" placeholder="acme-ab"></label>
        <label>${T('onboard.country')}<input name="country" class="uppercase" value="SE" maxlength="2" required></label>
        <label>${T('field.employees')}<input name="employees" type="number" min="0"></label>
        <label>${T('field.revenue')}<input name="revenue" type="number" min="0"></label>
        <div class="span row-actions"><button class="btn gold" type="submit">${T('onboard.create')}</button></div>
      </form>
      <p class="card">${esc(T('catalog.lead'))}</p>`;
  }

  function body() {
    // T-053: an access problem is not a data problem — ask for the key before
    // falling through to the "create the first company profile" view, which
    // would be wrong advice for a 401.
    if (state.needsKey) return renderUnlock();
    // A packaged install ships no `data/companies`, so the console would
    // otherwise fail every company-scoped call with a generic error.
    if (!state.companies.length) return renderOnboarding();
    switch (state.view) {
      case 'catalog': return renderCatalog();
      case 'grant': return renderGrant();
      case 'match': return renderMatch();
      case 'draft': return renderDraft();
      case 'strategy': return renderStrategy();
      case 'watch': return renderWatch();
      case 'pipeline': return renderPipeline();
      case 'company': return renderCompany();
      default: return renderHome();
    }
  }

  /**
   * Describe the focused element well enough to find it again after a render.
   *
   * `render()` replaces the whole document body, so every element the user was
   * on is destroyed and focus falls back to `<body>`: a keyboard user was
   * thrown to the top of the page on every toast, filter click and save. The
   * console has no element ids, but each interactive control is already
   * identified by the data attribute the delegated listeners dispatch on, so
   * that attribute doubles as a stable selector across renders.
   */
  const FOCUS_ATTRS = ['data-go', 'data-type', 'data-days', 'data-status', 'data-track', 'data-del', 'data-lang', 'data-company', 'data-dl-url', 'name'];

  function focusSelector() {
    const el = document.activeElement;
    if (!el || !el.getAttribute || !el.tagName || el.tagName === 'BODY') return null;
    for (const attr of FOCUS_ATTRS) {
      const value = el.getAttribute(attr);
      if (value !== null && value !== undefined) {
        return `[${attr}="${String(value).replace(/["\\]/g, '\\$&')}"]`;
      }
    }
    if (el.hasAttribute && el.hasAttribute('data-gen')) return '[data-gen]';
    return null;
  }

  function restoreFocus(selector, viewChanged) {
    // A new view is a new context: announce it by moving focus to the main
    // region (tabindex="-1") so a screen reader reads the new heading instead
    // of silently keeping focus where the old page was.
    const target = viewChanged || !selector
      ? (viewChanged ? document.querySelector('.main') : null)
      : document.querySelector(selector);
    if (target && typeof target.focus === 'function') target.focus();
  }

  let focusedView = null;

  function render() {
    const root = document.getElementById('app');
    const selector = focusSelector();
    const viewKey = state.needsKey ? 'unlock' : !state.companies.length ? 'onboarding' : state.view;
    const viewChanged = focusedView !== null && focusedView !== viewKey;
    root.innerHTML = `<a class="skip-link" href="#main">${esc(T('a11y.skip'))}</a>
      <div class="shell">${nav()}<main class="main" id="main" tabindex="-1">${body()}</main></div>
      <div class="toast-region" role="status" aria-live="polite" aria-atomic="true">${
        state.toast ? `<div class="toast">${esc(state.toast)}</div>` : ''}</div>`;
    document.documentElement.lang = state.lang;
    document.title = 'SalesOS Grants · ' + T('nav.' + (state.view === 'grant' ? 'catalog' : state.view === 'home' ? 'home' : state.view));
    focusedView = viewKey;
    restoreFocus(selector, viewChanged);
  }

  async function loadCore(generation) {
    const [companies, grants, stats] = await Promise.all([
      api('/v1/companies'),
      api('/v1/grants'),
      api('/v1/stats'),
    ]);
    if (generation !== hydrateGeneration) return false;
    state.companies = companies;
    state.grants = grants;
    state.stats = stats;
    if (!companies.some((c) => c.id === state.companyId) && companies[0]) state.companyId = companies[0].id;
    return true;
  }

  async function loadOrch(generation) {
    const result = await api('/v1/orchestrate?companyId=' + encodeURIComponent(state.companyId));
    if (generation === hydrateGeneration) state.orch = result;
  }

  async function loadMatch(generation) {
    const result = await api('/v1/match?companyId=' + encodeURIComponent(state.companyId));
    if (generation === hydrateGeneration) state.match = result;
  }

  async function loadGrant(generation) {
    if (!state.id) return;
    const result = await api('/v1/grants/' + encodeURIComponent(state.id));
    if (generation === hydrateGeneration) state.selectedGrant = result;
  }

  async function loadReminders(generation) {
    const [reminders, freshness] = await Promise.all([
      api('/v1/reminders?days=' + state.days),
      api('/v1/freshness').catch(() => null),
    ]);
    if (generation !== hydrateGeneration) return;
    state.reminders = reminders;
    state.freshness = freshness;
  }

  async function loadApps(generation) {
    const result = await api('/v1/applications?companyId=' + encodeURIComponent(state.companyId));
    if (generation === hydrateGeneration) state.applications = result;
  }

  async function loadDraft(generation) {
    if (!state.id) {
      state.draftMd = '';
      return;
    }
    const d = await api('/v1/draft?companyId=' + encodeURIComponent(state.companyId) + '&grantId=' + encodeURIComponent(state.id));
    if (generation === hydrateGeneration) state.draftMd = d.markdown;
  }

  async function hydrate() {
    const generation = ++hydrateGeneration;
    parseHash();
    if (state.needsKey) { render(); return; } // nothing to load without access
    try {
      if (!state.companies.length) await loadCore(generation);
      if (generation !== hydrateGeneration) return;
      if (!state.companies.length) { render(); return; }
      if (state.view === 'home' || state.view === 'company' || state.view === 'strategy' || state.view === 'pipeline') await loadOrch(generation);
      if (state.view === 'match' || state.view === 'draft') await loadMatch(generation);
      if (state.view === 'grant') await loadGrant(generation);
      if (state.view === 'watch') await loadReminders(generation);
      if (state.view === 'pipeline') await loadApps(generation);
      if (state.view === 'draft' && state.id) await loadDraft(generation);
    } catch (err) {
      if (generation === hydrateGeneration) state.toast = err.message || T('err');
    }
    if (generation === hydrateGeneration) render();
  }

  async function track(grantId) {
    await api('/v1/applications', { method: 'POST', body: { companyId: state.companyId, grantId, status: 'identified' } });
    toast(T('tracked'));
  }

  document.addEventListener('click', guard(async (e) => {
    const lockBtn = e.target.closest('[data-lock]');
    if (lockBtn) {
      keyClear();
      state.keyRequired = true;
      state.needsKey = true;
      state.keyRejected = false;
      state.companies = [];
      toast(T('locked'));
      render();
      return;
    }
    const langBtn = e.target.closest('[data-lang]');
    if (langBtn) {
      state.lang = langBtn.getAttribute('data-lang');
      storeSet('grants.lang', state.lang);
      state.companies = [];
      hydrate();
      return;
    }
    const goEl = e.target.closest('[data-go]');
    if (goEl) {
      e.preventDefault();
      go(goEl.getAttribute('data-go'));
      return;
    }
    const typeBtn = e.target.closest('[data-type]');
    if (typeBtn) { state.type = typeBtn.getAttribute('data-type'); render(); return; }
    const statusBtn = e.target.closest('[data-status]');
    if (statusBtn) {
      const s = statusBtn.getAttribute('data-status');
      state.statusFilter = state.statusFilter === s ? '' : s;
      render();
      return;
    }
    const daysBtn = e.target.closest('[data-days]');
    if (daysBtn) {
      state.days = Number(daysBtn.getAttribute('data-days'));
      await loadReminders(hydrateGeneration);
      render();
      return;
    }
    const trackBtn = e.target.closest('[data-track]');
    if (trackBtn) { e.preventDefault(); e.stopPropagation(); await track(trackBtn.getAttribute('data-track')); return; }
    if (e.target.closest('[data-gen]')) { await loadDraft(hydrateGeneration); render(); return; }
    if (e.target.closest('[data-copy]') && state.draftMd) {
      await navigator.clipboard.writeText(state.draftMd);
      toast(T('copied'));
      return;
    }
    const delBtn = e.target.closest('[data-del]');
    if (delBtn) {
      e.preventDefault();
      await api('/v1/applications/' + encodeURIComponent(delBtn.getAttribute('data-del')), { method: 'DELETE' });
      toast(T('deleted'));
      await loadOrch(hydrateGeneration);
      await loadApps(hydrateGeneration);
      render();
      return;
    }
    const dlLink = e.target.closest('[data-dl-url]');
    if (dlLink) {
      e.preventDefault();
      await download(dlLink.getAttribute('data-dl-url'), dlLink.getAttribute('data-dl-name'));
      return;
    }
    if (e.target.closest('[data-dl]') && state.draftMd) {
      const blob = new Blob([state.draftMd], { type: 'text/markdown' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = (state.id || 'draft') + '.md';
      a.click();
      return;
    }
  }));

  document.addEventListener('change', guard(async (e) => {
    if (e.target.matches('[data-company]')) {
      state.companyId = e.target.value;
      storeSet('grants.company', state.companyId);
      state.orch = null;
      state.match = null;
      hydrate();
      return;
    }
    if (e.target.matches('[data-draft-grant]')) {
      go('draft/' + e.target.value);
      return;
    }
    if (e.target.matches('[data-app]')) {
      await api('/v1/applications/' + encodeURIComponent(e.target.getAttribute('data-app')), { method: 'PATCH', body: { status: e.target.value } });
      await loadOrch(hydrateGeneration);
      await loadApps(hydrateGeneration);
      render();
      return;
    }
    if (e.target.matches('[data-check]')) {
      const id = e.target.getAttribute('data-check');
      const itemId = e.target.getAttribute('data-item');
      const app = state.applications.find((a) => a.id === id);
      if (!app) return;
      const checklist = (app.checklist || []).map((it) => it.id === itemId ? { ...it, done: e.target.checked } : it);
      await api('/v1/applications/' + encodeURIComponent(id), { method: 'PATCH', body: { checklist } });
      await loadApps(hydrateGeneration);
      render();
    }
  }));

  document.addEventListener('change', guard(async (e) => {
    if (!e.target.matches('[data-req]')) return;
    const id = e.target.getAttribute('data-req');
    const n = e.target.value === '' ? null : Number(e.target.value);
    await api('/v1/applications/' + encodeURIComponent(id), { method: 'PATCH', body: { requestedSEK: n } });
    await loadOrch(hydrateGeneration);
    await loadApps(hydrateGeneration);
    render();
  }), true);

  document.addEventListener('input', (e) => {
    if (e.target.matches('[data-q]')) {
      state.q = e.target.value;
      render();
      const input = document.querySelector('[data-q]');
      if (input) { input.focus(); input.setSelectionRange(state.q.length, state.q.length); }
    }
  });

  document.addEventListener('submit', guard(async (e) => {
    const unlock = e.target.closest('[data-unlock]');
    if (unlock) {
      e.preventDefault();
      const fd = new FormData(unlock);
      const key = String(fd.get('key') || '').trim();
      if (!key) { toast(T('unlock.missing')); return; }
      keyPut(key, Boolean(fd.get('remember')));
      state.needsKey = false;
      state.keyRejected = false;
      state.companies = [];
      toast(fd.get('remember') ? T('unlock.remembered') : T('unlock.session'));
      await hydrate();
      render();
      return;
    }
    const onboard = e.target.closest('[data-onboard]');
    if (onboard) {
      e.preventDefault();
      const fd = new FormData(onboard);
      const id = String(fd.get('id') || '').trim();
      const name = String(fd.get('name') || '').trim();
      const country = String(fd.get('country') || '').trim().toUpperCase();
      if (!id || !name || !country) { toast(T('onboard.missing')); return; }
      const numOrUndef = (k) => {
        const v = Number(fd.get(k));
        return fd.get(k) === '' || fd.get(k) == null || !Number.isFinite(v) ? undefined : v;
      };
      const payload = { id, name, country };
      const employees = numOrUndef('employees');
      const revenue = numOrUndef('revenue');
      if (employees !== undefined) payload.employees = employees;
      if (revenue !== undefined) payload.revenue = revenue;
      try {
        await api('/v1/companies', { method: 'POST', body: payload });
        state.companyId = id;
        storeSet('grants.company', id);
        state.companies = [];
        state.view = 'company';
        await hydrate();
        toast(T('onboard.created'));
      } catch (err) {
        toast(err.message || T('err'));
      }
      return;
    }
    const form = e.target.closest('[data-profile]');
    if (!form) return;
    e.preventDefault();
    const fd = new FormData(form);
    const current = (state.orch && state.orch.company) || { id: state.companyId, name: state.companyId, country: 'SE' };
    const num = (k) => {
      const v = fd.get(k);
      if (v === '' || v == null) return null;
      return Number(v);
    };
    const bool = (k) => {
      const v = fd.get(k);
      if (v === 'true') return true;
      if (v === 'false') return false;
      return null;
    };
    const split = (k) => {
      const v = String(fd.get(k) || '').trim();
      if (!v) return null;
      const items = v.split(',').map((s) => s.trim()).filter(Boolean);
      return items.length ? items : null;
    };
    const regionRaw = String(fd.get('region') || '').trim();
    const next = {
      ...current,
      employees: num('employees'),
      revenue: num('revenue'),
      balanceTotal: num('balanceTotal'),
      foundedYear: num('foundedYear'),
      stateAidLast3Years: num('stateAidLast3Years'),
      trlEstimate: num('trlEstimate'),
      consortiumSize: num('consortiumSize'),
      distributedProfits: bool('distributedProfits'),
      hasPrototype: bool('hasPrototype'),
      region: regionRaw || null,
      markets: split('markets'),
      projectTags: split('projectTags'),
      budget: { ...(current.budget || {}), requestedSEK: num('requestedSEK') },
    };
    await api('/v1/companies/' + encodeURIComponent(state.companyId), { method: 'PUT', body: next });
    toast(T('saved'));
    await loadOrch(hydrateGeneration);
    render();
  }));

  window.addEventListener('hashchange', hydrate);
  render();
  // Ask /health first (open route) so a key-protected deployment shows the
  // unlock view before any /v1 call fails; falls back to a plain hydrate.
  checkAuth().then(hydrate).catch((err) => {
    state.toast = (err && err.message) || T('err');
    render();
  });
})();
