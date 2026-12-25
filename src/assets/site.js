/* Rates Mate – site-wide: share button. Shares the page address only, never an amount. */
(function () {
  'use strict';
  var btn = document.getElementById('share-btn'), toast = document.getElementById('share-toast');
  if (!btn) return;
  var url = location.href.split('#')[0];
  function show(t) { toast.textContent = t; toast.classList.add('show'); setTimeout(function () { toast.classList.remove('show'); }, 2500); }
  btn.addEventListener('click', function () {
    if (navigator.share) navigator.share({ title: document.title, url: url }).catch(function () {});
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { show('Link copied!'); }).catch(function () { show('Copy the link from the address bar'); });
    else show('Copy the link from the address bar');
  });
})();
