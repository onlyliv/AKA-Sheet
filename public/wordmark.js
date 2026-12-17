(() => {
  'use strict';
  const designs = [
    ['en/01-Caveat.svg', 'Caveat', 123, 25],
    ['en/02-KalamLight.svg', 'Kalam Light', 113, 21],
    ['en/03-PatrickHand.svg', 'Patrick Hand', 103, 21],
    ['en/04-IndieFlower.svg', 'Indie Flower', 107, 19],
    ['en/05-Sacramento.svg', 'Sacramento', 99, 24],
    ['en/06-DancingScript.svg', 'Dancing Script', 107, 22],
    ['en/07-Satisfy.svg', 'Satisfy', 108, 21],
    ['en/08-Yellowtail.svg', 'Yellowtail', 101, 22],
    ['en/09-Courgette.svg', 'Courgette', 113, 21],
    ['en/10-KaushanScript.svg', 'Kaushan Script', 105, 24],
    ['en/11-Pacifico.svg', 'Pacifico', 99, 23],
    ['en/12-PermanentMarker.svg', 'Permanent Marker', 115, 15],
    ['ja/01-Yomogi.svg', 'Yomogi', 96, 24],
    ['ja/02-ZenKurenaido.svg', 'Zen Kurenaido', 100, 26],
    ['ja/03-HachiMaruPop.svg', 'Hachi Maru Pop', 89, 24],
    ['ja/04-YujiSyuku.svg', 'Yuji Syuku', 100, 26],
    ['ja/05-YujiMai.svg', 'Yuji Mai', 101, 26],
    ['ja/06-YujiBoku.svg', 'Yuji Boku', 101, 26],
    ['ja/07-KiwiMaruLight.svg', 'Kiwi Maru Light', 92, 23],
    ['ja/08-KaiseiTokumin.svg', 'Kaisei Tokumin', 92, 24],
    ['ja/09-ZenMaruGothicLight.svg', 'Zen Maru Gothic Light', 96, 25],
    ['ja/10-MochiyPopOne.svg', 'Mochiy Pop One', 88, 23],
    ['ja/11-RocknRollOne.svg', 'RocknRoll One', 90, 23],
    ['ja/12-RampartOne.svg', 'Rampart One', 92, 24],
  ];
  const choice = document.getElementById('wordmarkChoice');
  const host = document.querySelector('.brand > span');
  if (!host || !choice) return;

  const preference = 'aka.wordmark.fixed';
  const previous = 'aka.wordmark.last';
  function read(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, value); } catch { /* Private storage unavailable */ }
  }

  for (const [file, name] of designs) {
    const title = file.startsWith('ja/') ? '赤シート' : 'a.k.a. sheet';
    choice.add(new Option(title + ' · ' + name, file));
  }
  const saved = read(preference);
  choice.value = designs.some(([file]) => file === saved) ? saved : '';

  let request = 0;
  async function display() {
    const current = ++request;
    const last = read(previous);
    const pool = designs.filter(([file]) => choice.value ? file === choice.value : file !== last);
    const [file, , width, height] = pool[Math.floor(Math.random() * pool.length)];
    try {
      const response = await fetch('./wordmarks/' + file);
      if (!response.ok) return;
      const xml = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
      const outline = xml.querySelector('svg > path')?.getAttribute('d');
      if (!outline || current !== request) return;
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', outline);
      path.setAttribute('fill', 'currentColor');
      svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      svg.setAttribute('width', width);
      svg.setAttribute('height', height);
      svg.setAttribute('aria-hidden', 'true');
      svg.append(path);
      host.replaceChildren(svg);
      write(previous, file);
    } catch { /* Keep the existing label when the asset is unavailable. */ }
  }
  choice.addEventListener('change', () => {
    write(preference, choice.value);
    display();
  });
  display();
})();
