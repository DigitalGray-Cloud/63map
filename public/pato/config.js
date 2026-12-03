// 배포 구성값 (공개값만). 비밀키는 절대 넣지 마세요.
// 63map.com/pato 에서 열리면: 화면 파일은 63맵(Firebase)이, 저장·메일 API는 patox.pages.dev 가 처리.
(function () {
  var on63 = /(^|\.)63map\.com$/.test(location.hostname);
  window.PATO_CONFIG = {
    basePath: location.pathname === '/pato' || location.pathname.indexOf('/pato/') === 0 ? '/pato' : '',
    apiBase: on63 ? 'https://patox.pages.dev' : '',   // 비어 있으면 같은 주소의 /api
    publicUrl: 'https://63map.com/pato',              // 복사·공유·카톡·메일에 쓰는 대표 주소
    kakaoJsKey: '',                                   // 카카오 JavaScript 키(웹 도메인 제한 필수)
  };
})();
