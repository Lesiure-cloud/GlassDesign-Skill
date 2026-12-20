import init, { mount_control } from './glass_settings.js';
export { init };

const mounted = new WeakSet();

export function mountSetting(element, kind, props, emit) {
  if (!(element instanceof HTMLElement) || element.ownerDocument !== document ||
      mounted.has(element) || element.childElementCount) {
    throw new TypeError('Provide an empty host in the current document');
  }
  if (kind !== 'switch' && kind !== 'slider') throw new TypeError('Expected switch or slider');
  if (typeof props?.label !== 'string' || !props.label.trim() || typeof emit !== 'function') {
    throw new TypeError('A label and an event callback are required');
  }
  const toggle = kind === 'switch';
  const keys = toggle ? ['checked', 'disabled'] : ['value', 'min', 'max', 'step', 'disabled'];
  function merge(previous, patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new TypeError('Expected a settings object');
    const next = { ...previous };
    for (const [key, value] of Object.entries(patch)) {
      if (!previous && key === 'label') continue;
      if (!keys.includes(key)) throw new TypeError('Unsupported ' + kind + ' property: ' + key);
      if (value == null) continue;
      const flag = key === 'checked' || key === 'disabled';
      if (flag ? typeof value !== 'boolean' : !Number.isFinite(value)) throw new TypeError('Invalid ' + key);
      next[key] = value;
    }
    next.disabled ??= false;
    if (toggle) {
      next.checked ??= false;
    } else {
      next.min ??= 0;
      next.max ??= 100;
      next.step ??= 1;
      const span = next.max - next.min;
      if (!Number.isFinite(span) || span <= 0 || next.step <= 0) throw new TypeError('Invalid slider range');
      next.value = Math.max(next.min, Math.min(next.max, next.value ?? next.min));
    }
    return next;
  }

  let state = merge(null, props);
  let live = true;
  const control = mount_control(element, props.label, toggle, value => {
    if (!live || state.disabled) return;
    if (toggle) state.checked = Boolean(value);
    else state.value = value;
    const message = String(toggle ? state.checked : value);
    queueMicrotask(() => { if (live) emit(message); });
  });
  mounted.add(element);
  function apply() {
    if (toggle) {
      element.querySelector('button.c-switch').disabled = state.disabled;
      control.update(Number(state.checked), 0, 1, 1, state.disabled);
    } else {
      control.update(state.value, state.min, state.max, state.step, state.disabled);
    }
  }
  apply();
  return {
    update(patch) {
      if (!live) throw new Error('Setting has been disposed');
      state = merge(state, patch);
      apply();
    },
    dispose() {
      if (!live) return;
      live = false;
      control.free();
      mounted.delete(element);
    },
  };
}
