import { getItem, ITEMS } from '../game/items.js';
import { PENDING_ART } from '../game/pending-art.js';
import { showPortrait } from './home.js';
import { itemArt, itemGroups, rarityMark, sceneImage, starterItemArt } from './item-art.js';

export function wardrobeScreen({ root, player, onWear, initialKind = 'head' }) {
  root.innerHTML = `
    <section class="page scroll-page collect-page wardrobe-page">
      <header class="page-heading"><h1>きせかえ</h1></header>
      <section class="wardrobe-preview">
        <div class="portrait-stage"><canvas aria-hidden="true"></canvas></div>
        <div class="library-panel wardrobe-wearing">
          <ul aria-label="いま つけているもの"></ul>
        </div>
      </section>
      <div class="wardrobe-tabs" role="group" aria-label="きせかえの しゅるい"></div>
      <div class="wardrobe-items"></div>
      <footer class="library-footer"><button type="button" data-back>もどる</button></footer>
    </section>`;
  const doc = root.ownerDocument;
  const stage = root.querySelector('.portrait-stage');
  const tabs = root.querySelector('.wardrobe-tabs');
  const list = root.querySelector('.wardrobe-items');
  const back = root.querySelector('[data-back]');
  let dispose = showPortrait(stage.firstElementChild, player, 'full');
  stage.style.backgroundImage = sceneImage(player.wearing);
  const wearing = root.querySelector('.wardrobe-wearing ul');
  let saving = false;

  // 新しい絵ができるまで、前の絵を残す
  async function showOutfit() {
    stage.style.backgroundImage = sceneImage(player.wearing);
    const before = stage.firstElementChild;
    const canvas = before.cloneNode();
    stage.append(canvas);
    const old = dispose;
    dispose = showPortrait(canvas, player, 'full');
    await dispose.ready;
    old();
    before.remove();
  }

  function showWearing() {
    wearing.replaceChildren();
    for (const [kind, label, fallback] of itemGroups) {
      const item = getItem(player.wearing[kind]);
      const tile = doc.createElement('li');
      tile.innerHTML = item ? itemArt(item) : starterItemArt(kind, player.hero);
      const name = doc.createElement('span');
      name.textContent = item?.name ?? fallback;
      tile.append(name);
      const mark = item || tile.firstElementChild !== name ? rarityMark(doc, item?.rarity ?? 'normal') : null;
      if (mark) tile.append(mark);
      tile.setAttribute('aria-label', [label, name.textContent, mark?.textContent].filter(Boolean).join(' ／ '));
      wearing.append(tile);
    }
  }

  function showGroup(kind, fallback) {
    for (const tab of tabs.children) tab.setAttribute('aria-pressed', String(tab.dataset.kind === kind));
    list.replaceChildren();
    function addChoice(item) {
      const id = item?.id ?? null;
      const owned = !item || player.items.includes(id);
      const button = doc.createElement('button');
      button.type = 'button';
      button.disabled = !owned;
      if (owned) button.setAttribute('aria-pressed', String(player.wearing[kind] === id));
      button.innerHTML = item ? itemArt(item, !owned) : starterItemArt(kind, player.hero);
      const name = doc.createElement('span');
      name.textContent = !owned ? '？' : item?.name ?? fallback;
      button.append(name);
      if (owned && PENDING_ART.has(id)) {
        const note = doc.createElement('small');
        note.textContent = 'きた えは じゅんびちゅう';
        button.append(note);
      }
      if (item || button.firstElementChild !== name) {
        const mark = rarityMark(doc, item?.rarity ?? 'normal', { starsOnly: !owned });
        mark.classList.add('wardrobe-rarity');
        button.append(mark);
      }
      button.addEventListener('click', async () => {
        if (saving || player.wearing[kind] === id) return;
        saving = back.disabled = true;
        try {
          const next = await onWear(kind, id);
          if (!next) return;
          player = next;
          for (const choice of list.querySelectorAll('[aria-pressed]')) choice.setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-pressed', String(player.wearing[kind] === id));
          showWearing();
          await showOutfit();
        } finally {
          saving = back.disabled = false;
        }
      });
      list.append(button);
    }
    addChoice(null);
    for (const item of ITEMS) {
      if (item.kind === kind) addChoice(item);
    }
  }

  for (const [kind, label, fallback] of itemGroups) {
    const tab = doc.createElement('button');
    tab.type = 'button';
    tab.dataset.kind = kind;
    tab.textContent = label;
    tab.addEventListener('click', () => { if (!saving) showGroup(kind, fallback); });
    tabs.append(tab);
  }
  const initialGroup = itemGroups.find(([kind]) => kind === initialKind);
  showWearing();
  showGroup(initialGroup[0], initialGroup[2]);
  return new Promise(resolve => {
    back.addEventListener('click', () => {
      dispose();
      resolve();
    }, { once: true });
  });
}
