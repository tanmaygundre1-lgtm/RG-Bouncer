export function getAtPath(value, path) {
  return path.split('.').reduce((current, key) => current?.[key], value);
}

export function setAtPath(value, path, next) {
  const keys = path.split('.');
  const root = structuredClone(value);
  let cursor = root;
  keys.slice(0, -1).forEach((key) => {
    cursor[key] = Array.isArray(cursor[key]) ? [...cursor[key]] : { ...(cursor[key] || {}) };
    cursor = cursor[key];
  });
  cursor[keys.at(-1)] = next;
  return root;
}

export function moveItem(items, from, to) {
  const result = [...items];
  if (from < 0 || from >= result.length || to < 0 || to >= result.length) return result;
  const [item] = result.splice(from, 1);
  result.splice(to, 0, item);
  return result;
}

export function slugFrom(value) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function editorContent(record) {
  return structuredClone(record?.draft ?? record?.published ?? {});
}
