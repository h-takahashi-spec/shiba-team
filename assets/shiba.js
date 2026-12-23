/* オリジナルの柴犬イラスト。Shiba.svg({pose, coat, band}) が SVG 要素を返す */
(() => {
  const COATS = {
    red: ['#E8A055', '#FFF7EA', '#C97F38'], black: ['#4B413E', '#FBEBD3', '#342C2A'],
    sesame: ['#B98A62', '#FFF3E0', '#8F6644'], white: ['#F0D3A6', '#FFFAF0', '#CFA871'] };
  const BANDS = ['#D94B4B', '#2F8F6B', '#3B7DC4', '#8A5CB8', '#E0679A', '#C78A00'];
  const INK = '#43291B';
  const hash = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const look = seed => { const n = hash(seed); return { coat: ['red', 'red', 'black', 'sesame', 'white'][n % 5], band: BANDS[(n >>> 4) % BANDS.length] }; };

  // 頭：中心(0,0)、幅およそ104
  const head = (c, eyes, mouth) => `
    <path d="M-46-14C-52-38-48-60-41-63C-34-65-18-52-12-42Z M46-14C52-38 48-60 41-63C34-65 18-52 12-42Z" fill="${c[0]}"/>
    <path d="M-40-30C-43-43-41-52-38-53C-33-53-26-46-22-40Z M40-30C43-43 41-52 38-53C33-53 26-46 22-40Z" fill="#F2B8A0"/>
    <path d="M0-46C32-46 50-28 53-2C56 24 34 42 0 42C-34 42-56 24-53-2C-50-28-32-46 0-46Z" fill="${c[0]}"/>
    <path d="M-53 2C-44-4-32-1-25 7C-20 0-12-6 0-6C12-6 20 0 25 7C32-1 44-4 53 2C54 26 33 42 0 42C-33 42-54 26-53 2Z" fill="${c[1]}"/>
    <ellipse cx="-20" cy="-23" rx="7" ry="4.5" fill="${c[1]}" transform="rotate(-14-20-23)"/><ellipse cx="20" cy="-23" rx="7" ry="4.5" fill="${c[1]}" transform="rotate(14 20-23)"/>
    <ellipse cx="-36" cy="15" rx="8" ry="5" fill="#F6A58F" opacity=".65"/><ellipse cx="36" cy="15" rx="8" ry="5" fill="#F6A58F" opacity=".65"/>
    ${eyes === 'open' ? `${c === COATS.black ? `<ellipse cx="-22" cy="-5" rx="7.6" ry="8.8" fill="${c[1]}"/><ellipse cx="22" cy="-5" rx="7.6" ry="8.8" fill="${c[1]}"/>` : ''}<ellipse cx="-22" cy="-5" rx="5.4" ry="6.6" fill="${INK}"/><ellipse cx="22" cy="-5" rx="5.4" ry="6.6" fill="${INK}"/><circle cx="-20" cy="-8" r="2" fill="#fff"/><circle cx="24" cy="-8" r="2" fill="#fff"/>`
      : `<path d="${eyes === 'happy' ? 'M-29-3Q-22-12-15-3M15-3Q22-12 29-3' : 'M-29-5Q-22 2-15-5M15-5Q22 2 29-5'}" fill="none" stroke="${c === COATS.black ? c[1] : INK}" stroke-width="3.4" stroke-linecap="round"/>`}
    ${mouth ? `<path d="M-10 17Q0 21 10 17Q9 33 0 33Q-9 33-10 17Z" fill="#8C3B34"/><path d="M-6 25Q0 21 6 25Q5 33 0 33Q-5 33-6 25Z" fill="#F28B8B"/>` : ''}
    <path d="M-13 14Q-7 21 0 14Q7 21 13 14" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <path d="M-7 4Q0 1 7 4Q7 11 0 13Q-7 11-7 4Z" fill="${INK}"/>`;
  const tail = (c, x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><g class="tail"><circle r="24" fill="${c[0]}"/><path d="M-13 8A15 15 0 1 1 10 11A10 10 0 1 1-3-6" fill="none" stroke="${c[1]}" stroke-width="7" stroke-linecap="round"/></g></g>`;
  const band = (b, w = 1) => `<g transform="scale(${w} 1)"><path d="M-36 0Q0 17 36 0L33 11Q20 17 13 18L0 36L-13 18Q-20 17-33 11Z" fill="${b}"/><circle cx="-5" cy="16" r="2.6" fill="#fff" opacity=".85"/><circle cx="7" cy="15" r="2.6" fill="#fff" opacity=".85"/><circle cx="0" cy="25" r="2.6" fill="#fff" opacity=".85"/></g>`;
  const at = (x, y, s, rot = 0, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${rot || 1})">${s}</g>`;

  const sit = (c, b, happy) => `${tail(c, 146, 134)}
    <path d="M100 92C136 92 148 140 146 170C145 186 130 188 100 188C70 188 55 186 54 170C52 140 64 92 100 92Z" fill="${c[0]}"/>
    <path d="M100 108C122 108 127 140 122 184Q100 189 78 184C73 140 78 108 100 108Z" fill="${c[1]}"/>
    <path d="M100 160V184" stroke="${c[2]}" stroke-width="3" stroke-linecap="round" opacity=".55"/>
    <ellipse cx="82" cy="184" rx="17" ry="9" fill="${c[1]}"/><ellipse cx="118" cy="184" rx="17" ry="9" fill="${c[1]}"/>
    <path d="M77 181v6M85 181v6M115 181v6M123 181v6" stroke="${c[2]}" stroke-width="2.4" stroke-linecap="round"/>
    ${at(100, 110, band(b))}${at(100, 72, head(c, happy ? 'happy' : 'open', happy))}`;
  const side = (c, b, run) => {
    const leg = (x, y, r, dark) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-8" y="-4" width="16" height="42" rx="8" fill="${dark ? c[2] : c[0]}"/><path d="M-8 26H8V30A8 8 0 0 1-8 30Z" fill="${c[1]}"/></g>`;
    const l = run ? [58, -58, 42, -40] : [16, -14, -12, 12];
    return `${tail(c, 168, 98, .9)}${leg(148, 142, -l[0], 1)}${leg(84, 142, -l[1], 1)}
    <path d="M62 112C72 92 146 88 166 106C180 122 174 154 150 156C120 162 92 160 76 154C62 148 56 128 62 112Z" fill="${c[0]}"/>
    <path d="M70 146C94 156 130 158 158 150C150 160 124 163 104 162C88 161 76 156 70 146Z" fill="${c[1]}"/>
    ${leg(154, 144, -l[2])}${leg(92, 144, -l[3])}${at(70, 112, band(b, .8), .95, 6)}${at(66, 80, head(c, run ? 'happy' : 'open', run), .94, run ? -5 : 0)}
    ${run ? `<path d="M188 128h10M184 144h14M188 160h8" stroke="#7FB4CC" stroke-width="4" stroke-linecap="round"/>` : ''}`; };
  const sleep = (c, b) => `<ellipse cx="104" cy="184" rx="88" ry="10" fill="${b}" opacity=".28"/>
    <path d="M56 182C34 130 84 100 130 108C176 116 188 156 176 174Q172 184 156 184Z" fill="${c[0]}"/>${tail(c, 158, 152, .95)}
    <path d="M96 176Q122 166 146 180L140 186H92Z" fill="${c[1]}"/>${at(70, 146, head(c, 'sleep'), .92, -4)}
    <g fill="none" stroke="#5E8FA8" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" class="zzz"><path d="M116 84h13l-13 15h13"/><path d="M138 54h17l-17 20h17"/></g>`;
  const rosette = `<g transform="translate(158 40)"><path d="M-10 14l-5 26 14-8 13 9-3-27Z" fill="#D94B4B"/><g fill="#F7C644">${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<circle cx="0" cy="-15" r="9" transform="rotate(${a})"/>`).join('')}</g><circle r="16" fill="#FFF7EA"/><path d="M-7 0l5 6 10-11" fill="none" stroke="#D94B4B" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></g>`;

  const POSES = { sit: (c, b) => sit(c, b), happy: (c, b) => sit(c, b, true), walk: (c, b) => side(c, b), run: (c, b) => side(c, b, true), sleep, done: (c, b) => sit(c, b, true) + rosette,
    head: c => at(100, 110, head(c, 'open'), 1.5), peek: (c) => at(100, 72, head(c, 'open'), 1.1) + `<ellipse cx="42" cy="113" rx="17" ry="12" fill="${c[1]}"/><ellipse cx="158" cy="113" rx="17" ry="12" fill="${c[1]}"/><path d="M37 113v7M46 113v7M153 113v7M162 113v7" stroke="${c[2]}" stroke-width="2.6" stroke-linecap="round"/>` };
  const svg = ({ pose = 'sit', coat = 'red', band: b = BANDS[0], label = '' } = {}) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', pose === 'peek' ? '0 0 200 122' : '0 0 204 200'); s.setAttribute('class', 'shiba shiba-' + pose);
    if (label) { s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); } else s.setAttribute('aria-hidden', 'true');
    s.innerHTML = POSES[pose](COATS[coat], b); return s;
  };
  window.Shiba = { svg, look, of: (seed, pose = 'head', label) => svg({ ...look(seed), pose, label }),
    status: (st, seed) => svg({ ...look(seed), pose: { '未着手': 'sleep', '制作中': 'walk', 'ほぼ完成': 'run', '提出済': 'done' }[st] || 'sit' }) };
})();
