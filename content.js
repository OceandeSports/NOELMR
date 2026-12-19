/* ==========================================================================
   La Gazette des Foulées — contenu du journal
   --------------------------------------------------------------------------
   Tout ce qui est éditable est ici : date de l'événement, textes, courses.
   Les données de courses viennent de finishers.com (éditions 2027, dates
   provisoires tant que "confirmed" est à false). Textes reformulés à la main.
   ========================================================================== */
(function () {
  'use strict';

  /* ---------- Réglages ---------- */
  const CONFIG = {
    // Jour J affiché dans le compte à rebours (heure de Paris). À vérifier avant de publier.
    eventDate: '2027-11-14T09:00:00+01:00',
    // Signature par défaut de l'édito (surchargeable avec ?de=Prénom).
    defaultFrom: 'Le Père Noël',
    sourceUrl: 'https://www.finishers.com/course/'
  };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const fmtDate = (iso, short) => {
    try {
      const d = new Date(iso + 'T12:00:00');
      return new Intl.DateTimeFormat('fr-FR', { weekday: short ? 'short' : 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
    } catch (e) { return iso; }
  };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  /* ---------- Courses (finishers.com) ---------- */
  const RACES = {
    eiffel: {
      slug: '10-km-de-la-tour-eiffel', dist: '10 km', num: '10', unit: 'km', theme: 'red', ill: 'eiffel',
      place: 'Paris', region: 'Île-de-France', date: '2027-12-05', confirmed: false,
      h: 'Dix bornes <i>au pied de la Dame de fer</i>',
      lede: 'Un 10 km en pleine capitale, entre grandes avenues et monuments. De ceux où l’on lève autant la tête que les genoux.',
      chips: ['Grande ville', 'Monuments', 'Histoire']
    },
    marseille: {
      slug: 'les-10km-de-marseille', dist: '10 km', num: '10', unit: 'km', theme: 'orange', ill: 'marseille',
      place: 'Marseille', region: 'Provence-Alpes-Côte d’Azur', date: '2027-04-11', confirmed: false,
      h: 'Le 10 km <i>de la cité phocéenne</i>',
      lede: 'Au printemps, dans la lumière du Sud : dix kilomètres pour réveiller les jambes. Un 5 km est aussi au programme.',
      chips: ['Grande ville', 'Monuments', 'En famille']
    },
    honfleur: {
      slug: '10-km-de-honfleur', dist: '10 km', num: '10', unit: 'km', theme: 'rose', ill: 'honfleur',
      place: 'Honfleur', region: 'Normandie · Calvados', date: '2027-10-17', confirmed: false,
      h: 'À Honfleur, <i>ça va filer</i>',
      lede: 'Un petit port de caractère, la mer tout près, et dix kilomètres à taille humaine en plein automne normand.',
      chips: ['En ville', 'Bord de mer']
    },
    semiParis: {
      slug: 'semi-marathon-de-paris', dist: 'Semi-marathon', num: '21,1', unit: 'km', theme: 'green', ill: 'sacrecoeur',
      place: 'Paris', region: 'Île-de-France', date: '2027-03-07', confirmed: true, gain: 121, crowd: '≈ 45 000 arrivants',
      h: 'Le semi <i>de la capitale</i>',
      lede: 'Des dizaines de milliers de coureurs, des ponts, des monuments, des parcs : une fête de la foulée à l’échelle d’une ville.',
      chips: ['Grande ville', 'Monuments', 'Parcs']
    },
    larochelle: {
      slug: 'semi-marathon-de-la-rochelle', dist: 'Semi-marathon', num: '21,1', unit: 'km', theme: 'teal', ill: 'larochelle',
      place: 'La Rochelle', region: 'Nouvelle-Aquitaine · Charente-Maritime', date: '2027-03-28', confirmed: false, gain: 90,
      h: 'Un semi <i>gravé dans La Rochelle</i>',
      lede: 'Les tours du Vieux-Port, l’air de l’Atlantique et la fin de l’hiver. Avec, au choix, un 5 km ou un relais à deux.',
      chips: ['En ville', 'Bord de mer', 'Relais']
    },
    marathonParis: {
      slug: 'marathon-de-paris', dist: 'Marathon', num: '42,2', unit: 'km', theme: 'navy', ill: 'arc',
      place: 'Paris', region: 'Île-de-France', date: '2027-04-04', confirmed: true, gain: 246, first: 1976, crowd: '≈ 47 000 arrivants',
      h: 'Le marathon <i>capital</i>',
      lede: 'Depuis 1976, 42,195 km à travers la capitale, avec des dizaines de milliers de coureurs au départ.',
      chips: ['Grande ville', 'Monuments', 'Parcs']
    },
    medoc: {
      slug: 'marathon-du-medoc', dist: 'Marathon', num: '42,2', unit: 'km', theme: 'wine', ill: 'medoc',
      place: 'Médoc', region: 'Nouvelle-Aquitaine · Gironde', date: '2027-09-04', confirmed: true, first: 1985,
      h: 'Le marathon <i>des vignobles</i>',
      lede: 'Des vignes, des châteaux, des coureurs déguisés et des ravitos gourmands : au Médoc, le chrono passe après le plaisir.',
      chips: ['Vignobles', 'Déguisements', 'Gastronomie']
    },
    annecy: {
      slug: 'marathon-du-lac-d-annecy', dist: 'Marathon', num: '42,2', unit: 'km', theme: 'indigo', ill: 'annecy',
      place: 'Annecy', region: 'Auvergne-Rhône-Alpes · Haute-Savoie', date: '2027-04-25', confirmed: true,
      fact: ['Au programme', 'Marathon, semi et 10 km'],
      h: 'Annecy, <i>entre lac et montagnes</i>',
      lede: 'Les montagnes en toile de fond, l’eau claire du lac à côté et le printemps qui s’installe. Un semi et un 10 km sont aussi au programme, pour courir en bande.',
      chips: ['Lac', 'Montagnes', 'Ville']
    },
    msm: {
      slug: 'marathon-du-mont-saint-michel', dist: 'Marathon', num: '42,2', unit: 'km', theme: 'slate', ill: 'msm',
      place: 'Mont-Saint-Michel', region: 'Normandie · Manche', date: '2027-03-21', confirmed: true, gain: 90, first: 1997,
      h: 'Le marathon <i>de la Baie</i>',
      lede: 'Un marathon dans la baie, avec la silhouette de l’abbaye à l’horizon. Au programme aussi : un semi et des trails.',
      chips: ['Monuments', 'Bord de mer', 'Nature']
    }
  };

  /* ---------- Illustrations (viewBox 100 x 64) ---------- */
  const crowd = (y, c, o) => {
    let s = '';
    for (let i = 0; i < 30; i++) {
      const x = 3 + i * 3.3 + ((i * 37) % 5) * 0.35;
      const yy = y - ((i * 13) % 4) * 0.7;
      const r = 0.85 + ((i * 7) % 3) * 0.16;
      s += `<circle cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" r="${r.toFixed(2)}"/>`;
    }
    return `<g fill="${c}" opacity="${o || 1}">${s}</g>`;
  };
  const waves = (y, c, amp, o) =>
    `<path d="M0 ${y} q6.25 -${amp || 1.4} 12.5 0 t12.5 0 t12.5 0 t12.5 0 t12.5 0 t12.5 0 t12.5 0 t12.5 0 V64 H0Z" fill="${c}" opacity="${o || 1}"/>`;
  const sun = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--sun)"/>`;

  const ILL = {
    eiffel: () => sun(24, 41, 11) +
      '<path d="M0 52 Q25 45 50 50 T100 48 V64 H0Z" fill="var(--s2)"/>' +
      '<polygon transform="translate(30 0)" points="36,4 37.2,15 40,15 39,29 42.5,29 46,60 41.5,60 36,44 30.5,60 26,60 29.5,29 33,29 32,15 34.8,15" fill="var(--s1)"/>' +
      waves(57, 'var(--s1)', 1.3, 0.9) + crowd(61, 'var(--sun)'),
    marseille: () => sun(22, 42, 13) +
      '<path d="M0 64 V44 Q34 30 70 42 T100 40 V64Z" fill="var(--s2)"/>' +
      '<g fill="var(--s1)"><path d="M54 46 Q68 30 84 46Z"/><rect x="66" y="24" width="8" height="12"/><path d="M66 24 L70 16 L74 24Z"/><rect x="69.55" y="8" width=".9" height="9"/></g>' +
      '<circle cx="70" cy="7.5" r="1.5" fill="var(--sun)"/>' +
      waves(56, 'var(--s1)', 1.2, 0.92) + crowd(61, 'var(--sun)'),
    honfleur: () => {
      const hs = [[44, 9, 22], [54, 8, 29], [63, 10, 20], [74, 8, 26], [83, 11, 19]];
      let g = '';
      hs.forEach(([x, w, h]) => {
        g += `<rect x="${x}" y="${50 - h}" width="${w}" height="${h}"/><polygon points="${x - 0.6},${50 - h} ${x + w / 2},${50 - h - 7} ${x + w + 0.6},${50 - h}"/>`;
      });
      let m = '';
      [18, 27, 36].forEach((x, i) => {
        m += `<rect x="${x}" y="${22 + i * 2}" width=".7" height="${28 - i * 2}"/><polygon points="${x + 0.7},${24 + i * 2} ${x + 7},${40 + i * 1} ${x + 0.7},${40 + i * 1}" opacity=".9"/>`;
      });
      return sun(26, 46, 9) + `<g fill="var(--s1)">${g}${m}</g>` +
        '<path d="M10 50 h34 l-3 5 h-28Z" fill="var(--s1)"/>' + waves(56, 'var(--s2)', 1.1, 1) + crowd(61.5, 'var(--sun)');
    },
    sacrecoeur: () => sun(22, 42, 10) +
      '<path d="M0 64 V50 Q30 44 50 49 T100 47 V64Z" fill="var(--s2)"/>' +
      '<g fill="var(--s1)" transform="translate(16 0)"><rect x="30" y="38" width="40" height="14"/><path d="M38 38 Q50 12 62 38Z"/><path d="M31 38 Q35 26 39 38Z"/><path d="M61 38 Q65 26 69 38Z"/><rect x="49.4" y="12" width="1.2" height="6"/><rect x="26" y="50" width="48" height="3"/></g>' +
      '<g fill="var(--s2)" transform="translate(16 0)"><rect x="44" y="42" width="3" height="8" rx="1.4"/><rect x="53" y="42" width="3" height="8" rx="1.4"/></g>' +
      crowd(60.5, 'var(--sun)'),
    larochelle: () => sun(18, 42, 9) +
      '<g fill="var(--s1)" transform="translate(14 0)"><rect x="16" y="30" width="15" height="26"/><path d="M14 30 L23.5 14 L33 30Z"/><rect x="58" y="22" width="18" height="34"/><path d="M56 22 L67 6 L78 22Z"/><rect x="31" y="42" width="27" height="14"/><rect x="31" y="40" width="3" height="3"/><rect x="37" y="40" width="3" height="3"/><rect x="43" y="40" width="3" height="3"/><rect x="49" y="40" width="3" height="3"/><rect x="55" y="40" width="3" height="3"/></g>' +
      '<g fill="var(--s2)" transform="translate(14 0)"><rect x="21" y="36" width="1.6" height="5" rx=".8"/><rect x="65" y="30" width="1.6" height="6" rx=".8"/></g>' +
      waves(54, 'var(--s2)', 1.3, 1) + waves(58, 'var(--s1)', 1.1, .85) + crowd(62, 'var(--sun)'),
    secret: () => {
      let st = '';
      for (let i = 0; i < 28; i++) {
        const x = 2 + ((i * 37) % 96), y = 3 + ((i * 53) % 34), r = 0.35 + ((i * 7) % 3) * 0.18;
        st += `<circle cx="${x}" cy="${y}" r="${r.toFixed(2)}"/>`;
      }
      return `<g fill="var(--sun)" opacity=".8">${st}</g>` + sun(62, 20, 5.5) +
        '<path d="M0 64 V47 Q28 37 56 45 T100 41 V64Z" fill="var(--s2)"/>' +
        '<path d="M31 64 Q51 55 65 44.2 L67 44.2 Q63 54 66 64Z" fill="var(--s1)" opacity=".85"/>' +
        '<path d="M49 64 Q58 55 66 44.4" stroke="var(--sun)" stroke-width=".5" stroke-dasharray="2 2.4" fill="none" opacity=".7"/>' +
        crowd(61.5, 'var(--sun)');
    },
    arc: () => sun(22, 42, 9) +
      '<path d="M0 64 V52 H100 V64Z" fill="var(--s2)"/>' +
      '<g fill="var(--s1)" transform="translate(16 0)"><rect x="28" y="18" width="44" height="36"/><rect x="26" y="14" width="48" height="6"/><rect x="24" y="52" width="52" height="3"/></g>' +
      '<path transform="translate(16 0)" d="M42 54 V35 Q50 24 58 35 V54Z" fill="var(--panel)"/>' +
      '<g fill="var(--s2)" transform="translate(16 0)"><rect x="31" y="26" width="6" height="12" opacity=".5"/><rect x="63" y="26" width="6" height="12" opacity=".5"/></g>' +
      crowd(61, 'var(--sun)'),
    medoc: () => {
      let l = '';
      for (let i = -5; i <= 5; i++) l += `<line x1="${50 + i * 2.2}" y1="38" x2="${50 + i * 14}" y2="64"/>`;
      return sun(22, 40, 9) + '<path d="M0 40 Q30 33 50 38 T100 36 V64H0Z" fill="var(--s2)"/>' +
        '<g fill="var(--s1)"><rect x="60" y="22" width="22" height="14"/><rect x="58" y="20" width="6" height="16"/><rect x="78" y="20" width="6" height="16"/><path d="M57 20 L61 12 L65 20Z"/><path d="M77 20 L81 12 L85 20Z"/></g>' +
        `<g stroke="var(--s1)" stroke-width="1.1" opacity=".9">${l}</g>` +
        '<path d="M0 50 Q50 44 100 50" stroke="var(--sun)" stroke-width=".5" fill="none" opacity=".7"/>' + crowd(61.5, 'var(--sun)');
    },
    annecy: () => sun(20, 41, 9) +
      '<path d="M30 56 L50 26 L58 36 L70 13 L82 36 L90 27 L100 40 V56Z" fill="var(--s2)"/>' +
      '<path d="M58 56 L74 30 L82 39 L91 25 L100 36 V56Z" fill="var(--s1)" opacity=".92"/>' +
      '<path d="M70 13 L66.4 20.2 L69 19 L70.6 21.6 L72.4 19 L75 20.4Z" fill="var(--sun)" opacity=".85"/>' +
      '<path d="M91 25 L88.4 30 L90.4 29.2 L91.8 31 L93.2 29 L95 30Z" fill="var(--sun)" opacity=".8"/>' +
      waves(55, 'var(--s2)', 1.2, 1) +
      '<g fill="var(--sun)"><path d="M40 55 V45 L47 55Z"/><path d="M38.5 56 H49 L47 58.6 H40.5Z" opacity=".9"/></g>' +
      waves(59, 'var(--s1)', 1, .9) + crowd(62.2, 'var(--sun)'),
    msm: () => sun(20, 42, 9) +
      '<g fill="var(--s1)" transform="translate(14 0)"><path d="M18 52 Q36 44 42 30 Q46 22 50 20 Q54 22 58 30 Q64 44 82 52Z"/><rect x="46" y="22" width="8" height="10"/><rect x="43" y="30" width="14" height="8"/><polygon points="48.2,22 50,6 51.8,22"/><rect x="49.6" y="2" width=".8" height="5"/></g>' +
      '<g fill="var(--s2)" transform="translate(14 0)"><rect x="47.5" y="26" width="1.6" height="3"/><rect x="50.9" y="26" width="1.6" height="3"/></g>' +
      '<path d="M0 54 H100 V64H0Z" fill="var(--s2)"/><path d="M26 56 Q38 62 50 60 Q62 62 74 56Z" fill="var(--s1)" opacity=".4"/>' +
      crowd(61, 'var(--sun)')
  };

  /* ---------- Gabarits de pages ---------- */
  const head = (n) => `<header class="rh"><span class="rt">La Gazette des Foulées · Noël 2026</span><span class="fo">${n}</span></header>`;

  function racePage(n, key, extra) {
    const r = RACES[key];
    const facts = [];
    const dateTxt = cap(fmtDate(r.date, true));
    facts.push(['Quand', dateTxt + '<small>' + (r.confirmed ? 'Date confirmée' : 'Date à confirmer') + '</small>']);
    facts.push(['Où', esc(r.place) + '<small>' + esc(r.region.split('·').pop().trim()) + '</small>']);
    if (r.gain) facts.push(['Dénivelé', 'D+ ' + r.gain + ' m']);
    if (r.crowd) facts.push(['Peloton', r.crowd]);
    else if (r.first) facts.push(['Depuis', r.first]);
    else if (r.fact) facts.push(r.fact);
    const factsHtml = facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const chips = r.chips.map((c) => `<li>${esc(c)}</li>`).join('');
    const cls = 'page race t-' + r.theme + (extra && extra.cls ? ' ' + extra.cls : '');
    return `<article class="${cls}" data-race="${key}">
      ${extra && extra.cls ? '<span class="frame"></span>' : ''}
      ${head(n)}
      <div class="ill">
        <svg viewBox="0 0 100 64" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${ILL[r.ill]()}</svg>
        <div class="bignum"><b>${r.num}</b><i>${r.unit}</i></div>
        <span class="tag">${esc(r.dist)}</span>
        ${extra && extra.ribbon ? `<span class="ribbon">${extra.ribbon}</span>` : ''}
      </div>
      <div class="body">
        <p class="kicker">${esc(r.region)}</p>
        <h2>${r.h}</h2>
        <p class="lede">${r.lede}</p>
        <dl class="facts">${factsHtml}</dl>
        <ul class="chips">${chips}</ul>
        <footer class="foot"><span>Source : finishers.com</span><a href="${CONFIG.sourceUrl}${r.slug}" target="_blank" rel="noopener">La fiche ↗</a></footer>
      </div>
    </article>`;
  }

  /* Page « surprise » : c'est elle qui se déchire. Elle ne dit rien de la vraie course (qui est dans l'enveloppe). */
  function secretPage(n) {
    return `<article class="page race t-sea is-gift" data-race="secret">
      <span class="frame"></span>
      ${head(n)}
      <div class="ill">
        <svg viewBox="0 0 100 64" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${ILL.secret()}</svg>
        <div class="bignum"><b>?</b></div>
        <span class="tag">Surprise</span>
        <span class="ribbon">Coup de cœur<br>de la rédaction</span>
      </div>
      <div class="body">
        <p class="kicker">Quelque part en France</p>
        <h2>La course <i>qu’on ne montre pas</i></h2>
        <p class="lede">Choisie rien que pour toi, elle ne tient pas sur un écran. Les détails sont ailleurs.</p>
        <dl class="facts">
          <div><dt>Quand</dt><dd>Un jour de 2027<small>Dans l’enveloppe</small></dd></div>
          <div><dt>Où</dt><dd>En France<small>Dans l’enveloppe</small></dd></div>
        </dl>
        <ul class="chips"><li>Surprise</li><li>Cadeau</li></ul>
        <footer class="foot"><span>Source : l’enveloppe</span><span>Chut</span></footer>
      </div>
    </article>`;
  }

  function buildPages(ctx) {
    const pour = ctx.pour ? esc(ctx.pour) : '';
    const de = esc(ctx.de || CONFIG.defaultFrom);

    const cover = `<article class="page cover">
      <div class="cv-top"><span>N° 1</span><span>Édition spéciale</span><span>Noël 2026</span></div>
      <div class="cv-rule"></div>
      <h1 class="cv-mast">La Gazette<br><i>des Foulées</i></h1>
      <div class="cv-rule thin"></div>
      <div class="cv-nums" aria-hidden="true"><span>10</span><span>21<small>,1</small></span><span>42<small>,2</small></span></div>
      <p class="cv-sub">Des courses partout en France.<br>Du 10 km au marathon.</p>
      <svg class="cv-track" viewBox="0 0 100 60" aria-hidden="true">
        <g fill="none" stroke="#e1bd68" stroke-width=".5">
          <rect x="4" y="4" width="92" height="52" rx="26" opacity=".55"/>
          <rect x="9" y="9" width="82" height="42" rx="21" opacity=".42"/>
          <rect x="14" y="14" width="72" height="32" rx="16" opacity=".32"/>
          <rect x="19" y="19" width="62" height="22" rx="11" opacity=".24"/>
          <path d="M50 4 V9 M50 51 V56" opacity=".6"/>
        </g>
        <circle r="1.7" fill="#f6eed8"><animateMotion dur="11s" repeatCount="indefinite" path="M30 11.5 H70 A18.5 18.5 0 0 1 70 48.5 H30 A18.5 18.5 0 0 1 30 11.5 Z"/></circle>
      </svg>
      <div class="cv-foot"><span>Prix : un sourire</span><span class="cv-open">Ouvrir <b>↗</b></span></div>
      <svg class="cv-holly" viewBox="0 0 120 120" aria-hidden="true">
        <g fill="#2f7a4a" stroke="#0e2a1c" stroke-width="1.2" stroke-linejoin="round">
          <path d="M60 60 C48 40 28 40 20 52 C30 54 28 62 36 66 C36 74 46 74 50 70 C54 76 60 70 60 60Z"/>
          <path d="M60 60 C78 46 98 50 104 64 C94 64 94 72 86 74 C84 82 74 80 72 74 C66 78 60 72 60 60Z"/>
        </g>
        <g fill="#c8322a" stroke="#6b130f" stroke-width="1"><circle cx="58" cy="64" r="6"/><circle cx="68" cy="68" r="5.4"/><circle cx="60" cy="74" r="5.6"/></g>
        <g fill="#fff" opacity=".55"><circle cx="56" cy="62" r="1.5"/><circle cx="66" cy="66" r="1.3"/><circle cx="58" cy="72" r="1.4"/></g>
      </svg>
    </article>`;

    const edito = `<article class="page edito">
      ${head(1)}
      <p class="kicker">Édito</p>
      <h2>Pas de papier cadeau <i>cette année.</i></h2>
      <div class="cols">
        <p class="dropcap">${pour ? 'Joyeux Noël ' + pour + ' !' : 'Joyeux Noël !'} À la place, un journal. Et dedans, des courses : des vraies, partout en France, du 10 km au marathon, que j’ai dénichées pour toi.</p>
        <p>Prends ton temps. Tourne les pages, repère celles qui te donnent des fourmis dans les jambes.</p>
        <p>Un conseil, tout de même : garde un œil sur les pages. <em>Certaines n’aiment pas rester en place.</em></p>
      </div>
      <p class="sign">— ${de}</p>
      <div class="stamp"><span>Ce journal</span><b>ne s’achète pas</b></div>
    </article>`;

    const row = (pg, d, name, cls) => `<li class="${cls || ''}"><span class="pg">${pg}</span><span class="d">${d}</span><span class="n">${name}</span></li>`;
    const sommaire = `<article class="page toc">
      ${head(2)}
      <p class="kicker">Dans ce numéro</p>
      <h2>Au <i>sommaire</i></h2>
      <ol class="toclist">
        ${row(3, '10 km', 'Paris, Tour Eiffel')}
        ${row(4, '10 km', 'Marseille')}
        ${row(5, '10 km', 'Honfleur')}
        ${row(6, 'Semi', 'Paris')}
        ${row(7, 'Semi', 'La Rochelle')}
        ${row(8, '<span class="redact xs" aria-label="Page confidentielle">&nbsp;</span>', '<span class="redact">&nbsp;</span><span class="gone-note">dans l’enveloppe</span>', 'toc-secret')}
        ${row(10, 'Le mot', 'de l’enveloppe')}
        ${row(11, 'Jour J', 'Le compte à rebours')}
        ${row(12, 'Marathon', 'Paris')}
        ${row(13, 'Marathon', 'Médoc')}
        ${row(14, 'Marathon', 'Annecy')}
        ${row(15, 'Marathon', 'Mont-Saint-Michel')}
      </ol>
      <p class="toc-note">Dates 2027 : provisoires ou confirmées, selon les organisateurs.</p>
    </article>`;

    const verso = `<article class="page ads">
      ${head(9)}
      <p class="kicker">Petites annonces</p>
      <h2>On <i>cherche</i>…</h2>
      <ul class="adlist">
        <li><b>Partenaires d’entraînement</b> pour sorties du dimanche matin. Rythme tranquille, café ensuite.</li>
        <li><b>Paire de chaussures</b> légères, cherche pieds courageux. Déjà rodée, merci.</li>
        <li><b>Plan de route</b> sans côtes et sans vent de face. Sérieux s’abstenir de râler.</li>
        <li><b>Coupe-vent</b> léger, ne craint pas l’averse. Cherche épaules pour le grand jour.</li>
        <li><b>Supporters</b> avec pancartes. Cris et cloches bienvenus.</li>
      </ul>
    </article>`;

    const envelope = `<article class="page env">
      ${head(10)}
      <p class="kicker">Le mot de l’enveloppe</p>
      <h2>Il manque <i>une page.</i></h2>
      <div class="env-art">
        <svg viewBox="0 0 120 84" aria-hidden="true">
          <g transform="rotate(-9 60 50)">
            <path d="M22 40 L26 8 L36 12 L42 6 L50 11 L58 5 L66 12 L74 7 L82 12 L92 8 L98 40Z" fill="#f6f1e6" stroke="#cdbf9f" stroke-width=".8"/>
            <g fill="#2a3a52" opacity=".5"><rect x="32" y="18" width="40" height="2.4" rx="1"/><rect x="32" y="24" width="52" height="1.6" rx=".8"/><rect x="32" y="29" width="46" height="1.6" rx=".8"/></g>
          </g>
          <rect x="10" y="34" width="100" height="46" rx="3" fill="#efe6cf" stroke="#c9bb99" stroke-width=".9"/>
          <path d="M10 36 L60 66 L110 36" fill="none" stroke="#c9bb99" stroke-width=".9"/>
          <path d="M10 80 L48 54 M110 80 L72 54" fill="none" stroke="#d6caa9" stroke-width=".7"/>
          <circle cx="60" cy="62" r="8.5" fill="#b4261e" stroke="#7d1510" stroke-width="1"/>
          <circle cx="60" cy="62" r="5.6" fill="none" stroke="#e9a79f" stroke-width=".8" opacity=".8"/>
          <path d="M60 55.6 L61.7 60.3 L66.4 62 L61.7 63.7 L60 68.4 L58.3 63.7 L53.6 62 L58.3 60.3Z" fill="#f3c9c3"/>
        </svg>
      </div>
      <div class="cols one">
        <p class="dropcap">Celle qui vient de s’envoler n’était pas faite pour un écran. Elle se trouve dans l’enveloppe qui accompagnait cette carte.</p>
        <p><b>Ouvre-la.</b> C’est là que se cache ton cadeau.</p>
        <p class="aside">(Pas d’enveloppe ? Réclame-la. Elle existe, promis.)</p>
      </div>
    </article>`;

    const countdown = `<article class="page count">
      ${head(11)}
      <p class="kicker">Jour J</p>
      <h2>Le compte <i>à rebours</i></h2>
      <div class="cd" data-cd>
        <div class="cd-main"><b data-cd-d>---</b><span>jours</span></div>
        <div class="cd-sub"><div><b data-cd-h>--</b><span>h</span></div><div><b data-cd-m>--</b><span>min</span></div><div><b data-cd-s>--</b><span>s</span></div></div>
      </div>
      <p class="lede">avant la ligne de départ. Assez de temps pour se préparer sans se brusquer.</p>
      <p class="kicker k2">Trois conseils de la rédaction</p>
      <ol class="tips">
        <li><b>Trois sorties par semaine</b> suffisent. Le reste, c’est de la patience.</li>
        <li><b>Rode tes chaussures</b> bien avant le jour J, jamais le matin même.</li>
        <li><b>Prévois un coupe-vent.</b> Le vent fait partie du peloton.</li>
      </ol>
    </article>`;

    const finale = `<article class="page fin">
      ${head(16)}
      <p class="kicker">Le mot de la fin</p>
      <h2>Joyeux Noël${pour ? ', <i>' + pour + '</i>' : ''}.<br><i>Et bonne foulée.</i></h2>
      <p class="lede">Merci d’avoir feuilleté jusqu’ici. Les autres pages sont à toi : tu peux y piocher des idées pour la suite. Le marathon, par exemple, n’a jamais fait de mal à personne… sauf aux jambes.</p>
      <p class="sign">— ${de}</p>
      <p class="ps"><b>P.-S.</b> N’oublie pas l’enveloppe.</p>
      <svg class="fin-art" viewBox="0 0 120 132" aria-hidden="true">
        <path d="M26 0 H50 L68 58 H44Z" fill="#b4261e"/><path d="M94 0 H70 L52 58 H76Z" fill="#8f1d17"/>
        <circle cx="60" cy="90" r="36" fill="#c9a24a" stroke="#8a6717" stroke-width="1.4"/>
        <circle cx="60" cy="90" r="31" fill="#e6c677"/>
        <circle cx="60" cy="90" r="26" fill="none" stroke="#fff3cc" stroke-opacity=".8" stroke-width="1.2" stroke-dasharray="2 2.6"/>
        <path d="M60 71 L65.2 84.4 L79.5 85.3 L68.4 94.4 L72 108.2 L60 100.4 L48 108.2 L51.6 94.4 L40.5 85.3 L54.8 84.4Z" fill="#9a741d"/>
        <path d="M44 74 Q60 64 76 74" fill="none" stroke="#fff6d8" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/>
      </svg>
      <button class="again" type="button" data-action="restart">Relire depuis le début</button>
    </article>`;

    const back = `<article class="page back">
      <div class="bk-mid">
        <p class="bk-fin">Fin</p>
        <p class="bk-small">Fait main, avec un peu de vent.</p>
      </div>
      <p class="bk-src">Courses et dates : <a href="https://www.finishers.com" target="_blank" rel="noopener">finishers.com</a>.<br>Dates 2027 indicatives : vérifie sur les sites officiels avant de réserver ton train.</p>
    </article>`;

    return [
      { id: 'p0', html: cover },
      { id: 'p1', html: edito },
      { id: 'p2', html: sommaire },
      { id: 'p3', html: racePage(3, 'eiffel') },
      { id: 'p4', html: racePage(4, 'marseille') },
      { id: 'p5', html: racePage(5, 'honfleur') },
      { id: 'p6', html: racePage(6, 'semiParis') },
      { id: 'p7', html: racePage(7, 'larochelle') },
      { id: 'p8', html: secretPage(8), torn: true },
      { id: 'p9', html: verso, tornBack: true },
      { id: 'p10', html: envelope },
      { id: 'p11', html: countdown },
      { id: 'p12', html: racePage(12, 'marathonParis') },
      { id: 'p13', html: racePage(13, 'medoc') },
      { id: 'p14', html: racePage(14, 'annecy') },
      { id: 'p15', html: racePage(15, 'msm') },
      { id: 'p16', html: finale },
      { id: 'p17', html: back }
    ];
  }

  window.GAZETTE = { CONFIG, buildPages };
})();
