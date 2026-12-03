// 기본은 흰 바탕. 사용자가 버튼으로 고른 경우에만 다크모드(브라우저에 기억).
(function () {
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem('pato:theme'); } catch (e) {}
  function apply(t) {
    root.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'dark' ? '#17170F' : '#FFF7E7');
    var b = document.getElementById('theme-btn');
    if (b) { b.setAttribute('aria-pressed', String(t === 'dark')); b.setAttribute('aria-label', t === 'dark' ? '흰 바탕으로 바꾸기' : '다크모드 켜기'); }
  }
  apply(saved === 'dark' ? 'dark' : 'light');
  document.addEventListener('DOMContentLoaded', function () {
    apply(root.getAttribute('data-theme'));
    document.getElementById('theme-btn').addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      apply(next);
      try { localStorage.setItem('pato:theme', next); } catch (e) {}
    });
  });
})();
