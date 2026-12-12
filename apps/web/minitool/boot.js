// Classic script, executed before any code that creates the atlas.
(function () {
  'use strict';
  function fallback(target, name, value) {
    if (typeof target[name] !== 'function') {
      Object.defineProperty(target, name, { value, writable: true, configurable: true });
    }
  }
  fallback(Object, 'hasOwn', (obj, key) => Object.prototype.hasOwnProperty.call(obj, key));
  fallback(Object, 'fromEntries', entries => {
    const obj = Object.create(null);
    for (const [key, value] of entries) obj[key] = value;
    return obj;
  });
  fallback(Array.prototype, 'at', function (i) { return this[i < 0 ? this.length + i : i]; });
  fallback(Array.prototype, 'flatMap', function (fn, context) {
    return [].concat(...this.map(fn, context));
  });
  // App data passed here contains only plain JSON objects and arrays.
  fallback(window, 'structuredClone', data => JSON.parse(JSON.stringify(data)));
  fallback(Promise.prototype, 'finally', function (fn) {
    return this.then(v => Promise.resolve(fn()).then(() => v),
      e => Promise.resolve(fn()).then(() => { throw e; }));
  });
  const test = document.createElement('div');
  test.style.cssText = 'display:flex;position:absolute;visibility:hidden;flex-direction:column;row-gap:1px';
  test.appendChild(document.createElement('div'));
  test.appendChild(document.createElement('div'));
  document.body.appendChild(test);
  if (test.scrollHeight !== 1) document.documentElement.classList.add('no-flex-gap');
  test.remove();
  const loading = document.querySelector('#loading p');
  const fail = () => {
    if (document.getElementById('loading')) loading.textContent = '地图未能启动，请退出后重新打开。';
  };
  window.addEventListener('error', fail, true);
  setTimeout(fail, 15000);
})();
