/* 행사 일정에 따라 보이는 요소를 바꾼다.
   data-until="시각": 그 시각부터 숨긴다. data-from="시각": 그 시각부터 보인다(HTML에는 hidden으로 둔다).
   스크립트가 돌지 않으면 HTML에 적힌 상태(신청 받는 중) 그대로 보인다. */
(function () {
  var now = Date.now();
  document.querySelectorAll('[data-until], [data-from]').forEach(function (el) {
    var until = el.dataset.until, from = el.dataset.from;
    el.hidden = Boolean((until && now >= Date.parse(until)) || (from && now < Date.parse(from)));
  });
  /* 좁은 화면에서는 다음 행사의 구역(참여 방식, 시간표, 전시 예정작)을 접어 두고 제목만 보인다 */
  if (matchMedia('(max-width: 820px)').matches) {
    document.querySelectorAll('details.fold').forEach(function (d) { d.open = false; });
  }
})();
