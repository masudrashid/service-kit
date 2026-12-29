// Builds the settings and section forms from the schema the server sends (src/blocks.js, src/settings.js),
// and posts the result as JSON in the hidden "body" field. All text goes in through textContent/value.

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
};
const button = (label, onClick, className = 'small') =>
  el('button', { type: 'button', textContent: label, className, onclick: onClick });

let images = [];

/** An item that can be moved and removed. `read()` returns its current value. */
function sortable(title, content, read) {
  const item = el('fieldset', { className: 'card' });
  const move = (sibling, before) => sibling && item.parentNode.insertBefore(item, before ? sibling : sibling.nextSibling);
  item.append(
    el('legend', { textContent: title }),
    el('div', { className: 'tools' },
      button('↑ Up', () => move(item.previousElementSibling, true)),
      button('↓ Down', () => move(item.nextElementSibling, false)),
      button('Remove', () => confirm(`Remove this ${title.toLowerCase()}?`) && item.remove(), 'small danger')),
    content,
  );
  item.read = read;
  return item;
}

function repeatable(addLabel, initial, makeItem) {
  const list = el('div');
  initial.forEach((value) => list.append(makeItem(value)));
  const node = el('div', {}, list, button(addLabel, () => list.append(makeItem())));
  return { node, read: () => [...list.children].map((child) => child.read()) };
}

function imagePicker(value) {
  const preview = el('img', { className: 'preview', alt: '' });
  const select = el('select', {}, el('option', { value: '', textContent: '— no image —' }));
  images.forEach((image) => select.append(el('option', { value: image.id, textContent: image.title })));
  select.value = images.some((image) => image.id === value) ? value : '';
  const show = () => {
    const image = images.find((i) => String(i.id) === select.value);
    preview.hidden = !image;
    if (image) preview.src = `/media/${image.file}-card.webp`;
  };
  select.addEventListener('change', show);
  show();
  return { node: el('span', { className: 'picker' }, preview, select), read: () => Number(select.value) || null };
}

function control(field, value) {
  if (field.type === 'list') {
    return repeatable(`Add ${field.itemLabel.toLowerCase()}`, value ?? [], (item) => {
      const fields = buildFields(field.fields, item ?? {});
      return sortable(field.itemLabel, fields.node, fields.read);
    });
  }
  if (field.type === 'images') {
    return repeatable('Add photo', value ?? [], (id) => {
      const picker = imagePicker(id);
      return sortable('Photo', picker.node, picker.read);
    });
  }
  if (field.type === 'image') return imagePicker(value);
  if (field.type === 'boolean') {
    const input = el('input', { type: 'checkbox', checked: value === true });
    return { node: input, read: () => input.checked };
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

function buildFields(fields, value) {
  const node = el('div');
  const readers = fields.map((field) => {
    const made = control(field, value[field.name] ?? field.default);
    const help = field.help && el('small', { textContent: field.help });
    // Groups cannot sit inside a <label>: clicking it would press their first button.
    const tag = ['list', 'images', 'image'].includes(field.type) ? 'div' : 'label';
    node.append(el(tag, { className: field.type === 'boolean' ? 'field check' : 'field' },
      el('span', { textContent: field.label }), made.node, help));
    return [field.name, made.read];
  });
  return { node, read: () => Object.fromEntries(readers.map(([name, read]) => [name, read()])) };
}

function sectionsEditor(root, { blocks, value }) {
  const list = el('div');
  const add = (block) => {
    const schema = blocks[block.type];
    if (!schema) return;
    const fields = buildFields(schema.fields, block.value ?? {});
    list.append(sortable(schema.label, fields.node, () => ({ type: block.type, value: fields.read() })));
  };
  value.forEach(add);
  const select = el('select');
  Object.entries(blocks).forEach(([type, block]) => select.append(el('option', { value: type, textContent: block.label })));
  root.append(list, el('div', { className: 'tools' }, select, button('Add section', () => add({ type: select.value }))));
  return () => [...list.children].map((child) => child.read());
}

function settingsEditor(root, { groups, value }) {
  const readers = groups.map((group) => {
    const fields = buildFields(group.fields, value);
    root.append(el('fieldset', { className: 'card' }, el('legend', { textContent: group.label }), fields.node));
    return fields.read;
  });
  return () => Object.assign({}, ...readers.map((read) => read()));
}

const form = document.querySelector('[data-editor]');
if (form) {
  const data = JSON.parse(document.getElementById('editor-data').textContent);
  images = data.images;
  const root = form.querySelector('[data-editor-root]');
  const read = data.blocks ? sectionsEditor(root, data) : settingsEditor(root, data);
  const snapshot = () => JSON.stringify([[...new FormData(form)].filter(([name]) => name !== 'body'), read()]);
  const initial = snapshot();
  let saving = false;
  form.addEventListener('submit', () => {
    saving = true;
    form.elements.body.value = JSON.stringify(read());
  });
  window.addEventListener('beforeunload', (event) => {
    if (!saving && snapshot() !== initial) event.preventDefault();
  });
}

document.querySelectorAll('form[data-confirm]').forEach((target) => {
  target.addEventListener('submit', (event) => {
    if (!confirm(target.dataset.confirm)) event.preventDefault();
  });
});
