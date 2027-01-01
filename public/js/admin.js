// Builds the settings, section and content forms from the schema the server sends (src/core/fields.js),
// posts the result as JSON in the hidden "body" field, and keeps the live preview up to date.
// All text goes in through textContent/value, never innerHTML.

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
};
const button = (label, onClick, className = 'small ghost', title = '') =>
  el('button', { type: 'button', textContent: label, className, onclick: onClick, title, ariaLabel: title || null });

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', document.getElementById(`i-${name}`) ? `#i-${name}` : '#i-text');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}

// --- Dialogs ----------------------------------------------------------------

/** Opens a modal. `build(close)` returns its content; resolves with the value given to close(). */
function modal(title, build, className = '') {
  return new Promise((resolve) => {
    let result = null;
    const box = el('dialog', { className: `modal ${className}` });
    const close = (value) => {
      result = value;
      box.close();
    };
    box.append(
      el('header', { className: 'card-head' }, el('h2', { textContent: title }), button('✕', () => close(null), 'small ghost', 'Close')),
      build(close),
    );
    box.addEventListener('click', (event) => event.target === box && close(null));
    box.addEventListener('close', () => {
      box.remove();
      resolve(result);
    });
    document.body.append(box);
    box.showModal();
  });
}

const ask = (question, action, note = '') =>
  modal(question, (close) =>
    el('div', {}, note && el('p', { textContent: note }),
      el('div', { className: 'tools end' }, button('Cancel', () => close(false), 'ghost'), button(action, () => close(true), 'danger'))));

// --- Photos -----------------------------------------------------------------

let images = [];
let sharedItems = {}; // { collection: [{ id, title, visible }] }, for the section editor
const imageUrl = (image) => `/media/${image.file}-card.webp`;

async function uploadPhoto(file) {
  const data = new FormData();
  data.set('_csrf', document.querySelector('[name=_csrf]').value); // must come before the file
  data.set('file', file);
  const response = await fetch('/admin/images', { method: 'POST', body: data, headers: { accept: 'application/json' } });
  const isJson = response.headers.get('content-type')?.includes('json');
  if (!isJson) throw new Error(response.status === 413 ? 'larger than 12 MB' : 'upload failed, please reload the page');
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

const choosePhoto = () =>
  modal('Choose a photo', (close) => {
    const status = el('small', { role: 'status' });
    const file = el('input', { type: 'file', accept: 'image/*' });
    file.addEventListener('change', async () => {
      if (!file.files[0]) return;
      status.textContent = 'Uploading…';
      try {
        const image = await uploadPhoto(file.files[0]);
        images.unshift(image);
        close(image.id);
      } catch (error) {
        status.textContent = `Could not add the photo: ${error.message}`;
      }
    });
    const grid = el('div', { className: 'photo-grid' });
    images.forEach((image) =>
      grid.append(el('button', { type: 'button', className: 'plain', onclick: () => close(image.id) },
        el('img', { src: imageUrl(image), alt: '' }), el('small', { textContent: image.title }))));
    return el('div', {}, el('label', { className: 'field' }, el('span', { textContent: 'Upload a new photo' }), file, status), grid);
  }, 'wide');

function imagePicker(value, { clearable = true } = {}) {
  let current = images.some((image) => image.id === value) ? value : null;
  const photo = el('img', { alt: '' });
  const label = el('span');
  const clear = clearable && button('Remove', () => set(null), 'small ghost');
  const set = (id) => {
    current = id;
    const image = images.find((item) => item.id === id);
    photo.hidden = !image;
    if (image) photo.src = imageUrl(image);
    label.textContent = image ? image.title : 'Choose a photo';
    if (clear) clear.hidden = !image;
    changed();
  };
  const choose = el('button', {
    type: 'button',
    className: 'plain picker-button',
    onclick: async () => {
      const id = await choosePhoto();
      if (id) set(id);
    },
  }, photo, label);
  set(current);
  return { node: el('div', { className: 'picker' }, choose, clear), read: () => current };
}

// --- Form building ------------------------------------------------------------

let changed = () => {};

/** Buttons that move `node` among its siblings or remove it. */
const moveTools = (node, [back, forward], removeLabel) => {
  const move = (sibling, before) => {
    if (sibling) node.parentNode.insertBefore(node, before ? sibling : sibling.nextSibling);
    changed();
  };
  return el('div', { className: 'tools' },
    button(back, () => move(node.previousElementSibling, true), 'small ghost', 'Move earlier'),
    button(forward, () => move(node.nextElementSibling, false), 'small ghost', 'Move later'),
    button('✕', () => {
      node.remove();
      changed();
    }, 'small ghost', removeLabel));
};

/** A collapsible card that can be dragged, moved and removed. `read()` returns its current value. */
function sortable({ title, iconName, content, read, summary, open = false, onOpen, removeNote }) {
  const item = el('details', { className: 'card sortable', open });
  const caption = el('small');
  const move = (event, sibling, before) => {
    event.preventDefault(); // inside <summary>: do not toggle the card
    if (sibling) item.parentNode.insertBefore(item, before ? sibling : sibling.nextSibling);
    changed();
  };
  const handle = el('span', { className: 'handle', textContent: '⠿', title: 'Drag to reorder', draggable: true });
  const head = el('summary', {}, handle, iconName && icon(iconName),
    el('span', { className: 'sortable-title' }, el('b', { textContent: title }), caption),
    el('span', { className: 'tools' },
      button('↑', (event) => move(event, item.previousElementSibling, true), 'small ghost', 'Move up'),
      button('↓', (event) => move(event, item.nextElementSibling, false), 'small ghost', 'Move down'),
      button('✕', async (event) => {
        event.preventDefault();
        if (await ask(`Remove this ${title.toLowerCase()}?`, 'Remove', removeNote)) {
          item.remove();
          changed();
        }
      }, 'small ghost', 'Remove')));
  item.append(head, content);
  const updateCaption = () => (caption.textContent = summary?.(read()) ?? '');
  updateCaption();
  item.addEventListener('input', updateCaption);
  item.addEventListener('toggle', () => item.open && onOpen?.(item));

  handle.addEventListener('dragstart', (event) => {
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', '');
    event.dataTransfer.setDragImage(head, 20, 20);
    item.classList.add('dragging');
  });
  handle.addEventListener('dragend', () => {
    item.classList.remove('dragging');
    changed();
  });
  item.read = read;
  return item;
}

function sortableList() {
  const list = el('div', { className: 'sortable-list' });
  list.addEventListener('dragover', (event) => {
    const moving = list.querySelector(':scope > .dragging');
    if (!moving) return;
    event.preventDefault();
    const next = [...list.children].find((child) => {
      const box = child.getBoundingClientRect();
      return child !== moving && event.clientY < box.top + box.height / 2;
    });
    if (next !== moving.nextElementSibling) list.insertBefore(moving, next ?? null);
  });
  return list;
}

const firstText = (value) => value.title || value.name || value.customer || value.question || value.label || '';

function repeatable(addLabel, initial, makeItem) {
  const list = sortableList();
  initial.forEach((value) => list.append(makeItem(value, false)));
  const add = button(`+ ${addLabel}`, () => {
    list.append(makeItem(undefined, true));
    changed();
  }, 'small');
  return { node: el('div', {}, list, add), read: () => [...list.children].map((child) => child.read()) };
}

function photoList(value) {
  const grid = el('div', { className: 'photo-grid editable' });
  const addTile = (id) => {
    const picker = imagePicker(id, { clearable: false });
    const tile = el('div', { className: 'photo-tile' }, picker.node);
    tile.append(moveTools(tile, ['←', '→'], 'Remove from gallery'));
    tile.read = picker.read;
    grid.append(tile);
  };
  value.filter((id) => images.some((image) => image.id === id)).forEach(addTile);
  const add = button('+ Add photo', async () => {
    const id = await choosePhoto();
    if (id) addTile(id);
    changed();
  }, 'small');
  return { node: el('div', {}, grid, add), read: () => [...grid.children].map((tile) => tile.read()) };
}

/** Chooses what a section shows from a shared list: everything, or some items in their own order. */
function itemPicker({ collection }, value) {
  const all = sharedItems[collection.name];
  const name = collection.label;
  const label = (item) => `${item.title}${item.visible ? '' : ' (hidden)'}`;
  const show = el('select', { ariaLabel: `${name} to show` },
    el('option', { value: 'all', textContent: `All ${name}, also ones added later` }),
    el('option', { value: 'chosen', textContent: 'Only the ones chosen here' }));
  const list = el('div', { className: 'chosen-list' });
  const addRow = (id) => {
    const item = all.find((other) => other.id === id);
    if (!item) return; // deleted in the meantime
    const row = el('div', { className: 'chosen-row' }, el('span', { textContent: label(item) }));
    row.append(moveTools(row, ['↑', '↓'], `Do not show ${item.title} here`));
    row.read = () => id;
    list.append(row);
  };
  const ids = () => [...list.children].map((row) => row.read());
  const add = button(`+ Choose from ${name}`, async () => {
    const free = all.filter((item) => !ids().includes(item.id));
    const id = await modal(`Choose from ${name}`, (close) => {
      const grid = el('div', { className: 'type-grid' });
      free.forEach((item) => grid.append(el('button', { type: 'button', className: 'plain', textContent: label(item), onclick: () => close(item.id) })));
      return free.length ? grid : el('p', { textContent: all.length ? 'All of them are shown here already.' : 'The list is still empty.' });
    });
    if (!id) return;
    addRow(id);
    changed();
  }, 'small');
  const chosen = el('div', {}, list, add);
  const update = () => (chosen.hidden = show.value !== 'chosen');
  show.addEventListener('change', () => {
    // Start from everything: removing a few is quicker than adding many
    if (show.value === 'chosen' && !list.children.length) all.filter((item) => item.visible).forEach((item) => addRow(item.id));
    update();
    changed();
  });
  show.value = value?.show ?? 'all';
  (value?.ids ?? []).forEach(addRow);
  update();
  const count = all.filter((item) => item.visible).length;
  const note = el('small', { textContent: `${count} in the list. Changes there reach every page. ` },
    el('a', { href: `/admin/content/${collection.name}`, target: '_blank', textContent: `Edit ${name} ↗` }));
  return {
    node: el('div', { className: 'item-picker' }, show, chosen, note),
    read: () => (show.value === 'chosen' ? { show: 'chosen', ids: ids() } : { show: 'all', ids: [] }),
  };
}

function control(field, value) {
  if (field.type === 'items') return itemPicker(field, value);
  if (field.type === 'list') {
    return repeatable(`Add ${field.itemLabel.toLowerCase()}`, value ?? [], (item, open) => {
      const fields = buildFields(field.fields, item ?? {});
      return sortable({ title: field.itemLabel, content: fields.node, read: fields.read, summary: firstText, open });
    });
  }
  if (field.type === 'images') return photoList(value ?? []);
  if (field.type === 'image') return imagePicker(value);
  if (field.type === 'boolean') {
    const input = el('input', { type: 'checkbox', checked: value === true });
    return { node: input, read: () => input.checked };
  }
  if (field.type === 'select') {
    const input = el('select', {}, ...field.options.map((option) => el('option', { value: option.value, textContent: option.label })));
    input.value = value ?? field.default;
    return { node: input, read: () => input.value };
  }
  const long = field.type === 'textarea' || field.type === 'richtext' || field.type === 'strings';
  const input = el(long ? 'textarea' : 'input');
  if (long) input.rows = field.type === 'richtext' ? 8 : 3;
  else if (field.type === 'color') input.type = 'color';
  input.value = (field.type === 'strings' ? (value ?? []).join('\n') : value) ?? field.default ?? '';
  return {
    node: input,
    read: () => (field.type === 'strings' ? input.value.split('\n').filter((line) => line.trim()) : input.value),
  };
}

const GROUPS = ['list', 'images', 'image', 'items'];
const WIDE = new Set(['textarea', 'richtext', 'strings', ...GROUPS]);

function buildFields(fields, value) {
  const node = el('div', { className: 'fields' });
  const readers = fields.map((field) => {
    const made = control(field, value[field.name] ?? field.default);
    const help = field.help && el('small', { textContent: field.help });
    // Groups cannot sit inside a <label>: clicking it would press their first button.
    const tag = GROUPS.includes(field.type) ? 'div' : 'label';
    const className = ['field', field.type === 'boolean' && 'check', field.type === 'color' && 'swatch',
      (WIDE.has(field.type) || field.name === 'title') && 'wide'].filter(Boolean).join(' ');
    node.append(el(tag, { className }, el('span', { textContent: field.label }), made.node, help));
    return [field.name, made.read];
  });
  return { node, read: () => Object.fromEntries(readers.map(([name, read]) => [name, read()])) };
}

function sectionsEditor(root, { blocks, value }) {
  const list = sortableList();
  const add = (block, open) => {
    const schema = blocks[block.type];
    if (!schema) return null;
    const fields = buildFields(schema.fields, block.value ?? {});
    const card = sortable({
      title: schema.label,
      iconName: schema.icon,
      content: fields.node,
      read: () => ({ type: block.type, value: fields.read() }),
      summary: (section) => firstText(section.value),
      open,
      onOpen: (item) => preview?.showSection([...list.children].indexOf(item)),
    });
    list.append(card);
    return card;
  };
  value.forEach((block) => add(block, false));

  const chooseType = () =>
    modal('Add a section', (close) => {
      const grid = el('div', { className: 'type-grid' });
      Object.entries(blocks).forEach(([type, block]) =>
        grid.append(el('button', { type: 'button', className: 'plain', onclick: () => close(type) },
          icon(block.icon), el('b', { textContent: block.label }))));
      return grid;
    });
  root.append(list, button('+ Add section', async () => {
    const type = await chooseType();
    if (!type) return;
    const card = add({ type }, true);
    card.scrollIntoView({ block: 'center' });
    changed();
  }, 'add-section'));
  return () => [...list.children].map((child) => child.read());
}

/** One shared list. Saving sends the whole list, plus the ids that were removed here. */
function contentEditor(root, { collection, items, removed, usage }) {
  const fields = [{ name: 'visible', label: 'Show on the website', type: 'boolean', default: true }, ...collection.fields];
  const list = repeatable(`Add ${collection.itemLabel.toLowerCase()}`, items, (item, open) => {
    const id = item?.id ?? 0;
    const form = buildFields(fields, { ...item?.value, visible: item?.visible ?? true });
    const pages = [...new Set([...usage.all, ...(usage.chosen[id] ?? [])])];
    const where = pages.length ? `Shown on: ${pages.join(', ')}.` : 'Not shown on any page yet.';
    const content = el('div', {}, form.node, el('small', { className: 'usage', textContent: where }));
    return sortable({
      title: collection.itemLabel,
      iconName: collection.icon,
      content,
      open,
      removeNote: id && pages.length ? `${where} It disappears from there when you save.` : '',
      summary: ({ value, visible }) => `${value[collection.titleField]}${visible ? '' : ' (hidden)'}`,
      read: () => {
        const { visible, ...value } = form.read();
        return { id, visible, value };
      },
    });
  });
  root.append(list.node);
  return () => {
    const now = list.read();
    const gone = items.map((item) => item.id).filter((id) => id && !now.some((item) => item.id === id));
    return { items: now, removed: [...removed, ...gone] };
  };
}

/** One click fills in a whole look; nothing is saved until the admin saves. */
function presetButtons(presets, apply) {
  const row = el('div', { className: 'presets', role: 'group', ariaLabel: 'Ready-made themes' });
  presets.forEach((preset) => {
    const swatch = el('span', { className: 'preset-swatch' });
    preset.swatch.forEach((color) => {
      const dot = el('i');
      dot.style.background = color;
      swatch.append(dot);
    });
    row.append(el('button', { type: 'button', className: 'plain preset', onclick: () => apply(preset.values) }, swatch, el('span', { textContent: preset.label })));
  });
  return row;
}

function settingsEditor(root, { groups, value }) {
  const errors = [...document.querySelectorAll('.errors li')].map((item) => item.textContent);
  const hasError = (group) => group.fields.some((field) => errors.some((text) => text.includes(field.label)));
  const readers = groups.map((group, i) => {
    let fields = buildFields(group.fields, value);
    const card = el('details', { className: 'card', open: i < 2 || hasError(group) }, el('summary', {}, el('h2', { textContent: group.label })));
    if (group.presets) {
      card.append(presetButtons(group.presets, (values) => {
        const changedFields = buildFields(group.fields, { ...fields.read(), ...values });
        fields.node.replaceWith(changedFields.node);
        fields = changedFields;
        changed();
      }));
    }
    card.append(fields.node);
    root.append(card);
    return () => fields.read();
  });
  return () => Object.assign({}, ...readers.map((read) => read()));
}

// --- Live preview -----------------------------------------------------------------

let preview = null;

function createPreview(panel, form, read) {
  const stage = panel.querySelector('.preview-stage');
  let frame = null;
  let width = 1280;
  let timer;
  let latest = 0;
  const visible = () => panel.offsetWidth > 0;

  const fit = (target = frame) => {
    if (!target) return;
    const scale = Math.min(1, stage.clientWidth / width);
    Object.assign(target.style, {
      width: `${width}px`,
      height: `${stage.clientHeight / scale}px`,
      transform: `scale(${scale})`,
      left: `${Math.max(0, (stage.clientWidth - width * scale) / 2)}px`,
    });
  };

  // Each render loads into a new hidden frame that replaces the old one when ready: no flicker,
  // and no extra entries in the browser's Back history.
  const render = () => {
    if (!visible()) return;
    latest += 1;
    const run = latest;
    const value = read();
    const next = el('iframe', { name: `preview-${run}`, title: 'Website preview', className: 'loading' });
    stage.append(next);
    fit(next);
    const post = el('form', { method: 'post', action: '/admin/preview', target: next.name, hidden: true });
    const send = (name, text) => post.append(el('input', { type: 'hidden', name, value: text ?? '' }));
    send('_csrf', form.elements._csrf.value);
    send('title', form.elements.title?.value);
    send('intro', form.elements.intro?.value);
    send('body', JSON.stringify(value));
    document.body.append(post);

    next.addEventListener('load', () => {
      const page = next.contentDocument;
      if (!page || page.location.href === 'about:blank') return;
      if (run !== latest) {
        next.remove();
        return;
      }
      page.addEventListener('click', (event) => event.target.closest('a, button') && event.preventDefault(), true);
      page.addEventListener('submit', (event) => event.preventDefault(), true);
      next.contentWindow.scrollTo(0, frame?.contentWindow.scrollY ?? 0);
      stage.querySelectorAll('iframe').forEach((old) => old !== next && old.remove());
      frame = next;
      next.classList.remove('loading');
    });
    post.submit();
    post.remove();
  };

  panel.querySelectorAll('[data-width]').forEach((choice) =>
    choice.addEventListener('click', () => {
      width = Number(choice.dataset.width);
      panel.querySelectorAll('[data-width]').forEach((other) => other.setAttribute('aria-pressed', String(other === choice)));
      fit();
    }));
  new ResizeObserver(() => (frame ? fit() : visible() && latest === 0 && render())).observe(stage);
  render();

  return {
    refresh() {
      clearTimeout(timer);
      timer = setTimeout(render, 350);
    },
    showSection(index) {
      const page = frame?.contentDocument;
      if (!page || index < 0) return;
      const sections = [...page.querySelectorAll('main > section')].filter((s) => !s.classList.contains('page-hero'));
      if (sections[index]) frame.contentWindow.scrollTo(0, sections[index].offsetTop - 60);
    },
  };
}

// --- Page wiring ------------------------------------------------------------------

const form = document.querySelector('[data-editor]');
if (form) {
  const data = JSON.parse(document.getElementById('editor-data').textContent);
  images = data.images;
  sharedItems = data.items;
  const root = form.querySelector('[data-editor-root]');
  const makeEditor = data.blocks ? sectionsEditor : data.collection ? contentEditor : settingsEditor;
  const read = makeEditor(root, data);
  const snapshot = () => JSON.stringify([[...new FormData(form)].filter(([name]) => name !== 'body'), read()]);
  const initial = snapshot();
  const state = form.querySelector('[data-save-state]');
  let saving = false;
  changed = () => {
    state.textContent = snapshot() === initial ? '' : 'Unsaved changes';
    preview?.refresh();
  };
  form.addEventListener('input', () => changed());
  form.addEventListener('submit', () => {
    saving = true;
    form.elements.body.value = JSON.stringify(read());
  });
  window.addEventListener('beforeunload', (event) => {
    if (!saving && snapshot() !== initial) event.preventDefault();
  });
  const panel = document.querySelector('[data-preview]');
  if (panel) preview = createPreview(panel, form, read);
}

document.querySelectorAll('form[data-confirm]').forEach((target) => {
  target.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (await ask(target.dataset.confirm, 'Delete')) target.submit();
  });
});

document.querySelectorAll('[data-filter]').forEach((input) => {
  input.addEventListener('input', () => {
    const words = input.value.toLowerCase().trim();
    document.querySelectorAll(input.dataset.filter).forEach((item) => {
      item.hidden = !item.textContent.toLowerCase().includes(words);
    });
  });
});

const dropzone = document.querySelector('[data-dropzone]');
if (dropzone) {
  const input = dropzone.querySelector('input[type=file]');
  const status = dropzone.querySelector('[data-status]');
  const upload = async (files) => {
    const failed = [];
    for (const [i, file] of [...files].entries()) {
      status.textContent = `Uploading ${i + 1} of ${files.length}…`;
      try {
        await uploadPhoto(file);
      } catch (error) {
        failed.push(`${file.name}: ${error.message}`);
      }
    }
    if (failed.length) status.textContent = `Not uploaded: ${failed.join('; ')}`;
    else window.location.reload();
  };
  input.addEventListener('change', () => input.files.length && upload([...input.files]));
  ['dragover', 'dragleave', 'drop'].forEach((type) =>
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.toggle('over', type === 'dragover');
      if (type === 'drop' && event.dataTransfer.files.length) upload([...event.dataTransfer.files]);
    }));
}

const toast = document.querySelector('.toast');
if (toast) setTimeout(() => toast.classList.add('gone'), 4000);
