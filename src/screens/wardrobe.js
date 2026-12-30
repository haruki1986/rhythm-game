import { ITEMS } from '../game/items.js';
import { showPortrait } from './home.js';
import { itemArt, itemGroups } from './item-art.js';

export function wardrobeScreen({ root, player, onWear, initialKind = 'head' }) {
  root.innerHTML = `
    <section class="page scroll-page collect-page wardrobe-page">
      <header class="page-heading"><h1>きせかえ</h1></header>
      <div class="portrait-stage"><canvas aria-hidden="true"></canvas></div>
      <div class="wardrobe-tabs" role="group" aria-label="きせかえの しゅるい"></div>
      <div class="wardrobe-items"></div>
      <footer class="library-footer"><button type="button" data-back>もどる</button></footer>
    </section>`;
  const doc = root.ownerDocument;
  const stage = root.querySelector('.portrait-stage');
  const tabs = root.querySelector('.wardrobe-tabs');
  const list = root.querySelector('.wardrobe-items');
  const back = root.querySelector('[data-back]');
  let dispose = showPortrait(stage.firstElementChild, player);
  let saving = false;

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
      if (item) button.innerHTML = itemArt(item, !owned);
      const name = doc.createElement('span');
      name.textContent = !owned ? '？' : item?.name ?? fallback;
      button.append(name);
      button.addEventListener('click', async () => {
        if (saving || player.wearing[kind] === id) return;
        saving = back.disabled = true;
        try {
          const next = await onWear(kind, id);
          if (!next) return;
          player = next;
          for (const choice of list.querySelectorAll('[aria-pressed]')) choice.setAttribute('aria-pressed', 'false');
          button.setAttribute('aria-pressed', String(player.wearing[kind] === id));
          dispose();
          const canvas = doc.createElement('canvas');
          canvas.setAttribute('aria-hidden', 'true');
          stage.replaceChildren(canvas);
          dispose = showPortrait(canvas, player);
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
  showGroup(initialGroup[0], initialGroup[2]);
  return new Promise(resolve => {
    back.addEventListener('click', () => {
      dispose();
      resolve();
    }, { once: true });
  });
}
