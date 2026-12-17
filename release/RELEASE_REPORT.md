# 15단계 한국어판 · 업로드 후보 검증 완료

2026-12-17 · b8e0962 기반 KO-15 · Windows, Node 24.22.3, Vite 7.3.8, Chrome 159.0.8154.108 헤드리스. 확인된 미해결 P0·P1 0건.

[COLOSSAL_ENGINE_itchio.zip](COLOSSAL_ENGINE_itchio.zip) · 3,992,356바이트 · 4파일 · SHA-256 `4d64983fc827be7fc0d883dba1aa211ef2bb3f3ca2b62cda1c28ae921bd572cb`. [동일 해시의 완주 기록](verified.json)

## 재현

- 이 버전의 소스에서 npm run check, npm test, npm run build를 수정 전후 실행했다. 타입, 87개 테스트와 빌드를 통과했다. 별도 린트 명령은 없다. npm은 로컬 node .tools/package/bin/npm-cli.js로 호출했다.
- npm run package와 npm run test:zip을 실행했다. ZIP은 소문자 index.html과 Three.js MIT, Anton과 Noto Sans KR의 글꼴 라이선스 3개다. CSS·글꼴·스크립트를 인라인으로 묶고 도형과 음향을 자체 생성한다. 허용 목록과 순서, 압축 해제 후 결정적 재압축의 바이트 일치를 검사했다.
- 빈 임시 폴더로 추출 후 해당 파일만 제공했다. 별도 iframe 호스트 이외에 없는 경로는 404로 처리했다. 빈 프로필, 외부 요청 차단, 캐시 비활성 상태에서 루트 메뉴와 /games/colossal-engine/ 완주, 960×540 iframe과 전체 화면, 1024×576 복귀, 우클릭과 휠, 키보드, A2 설치, 오디오 실행 상태, 음소거, 저장·새로고침·이어서 새 원정까지 통과했다. HTTP·콘솔 오류 및 외부 요청 0건.
- 표준 무한궤도 직행형의 화면 입력과 표시 시계만 재생했다. 강제 진행·상태 주입 없이 세 지역 101.2/101.3/80.0초, 코어 52/40/36, 침수 지름길, 부력판, 점유 4/5/6초, 엄폐 2회와 차단 1회, 자연 엔딩과 두 보상, 최근 결산을 확인했다. [평원](salt.jpg) · [방류 예고](port.jpg) · [북부](north.jpg)
- 별도 개발 브라우저에서 npm run test:browser의 각 스크립트, node tests/flight.mjs standard explore challenge, node tests/stability.mjs stability15를 실행했다. [조합별 기록](../reports/OBSERVATION.md)과 같은 결과다. 모의 교전 적 3종 × 구동계 3종 9승, 두 경로 × 구동계 3종 6승, 북부 무한궤도·8륜·6족 모두 승리했다. 별도 지역 시험은 연속 완주에 합산하지 않았다.
- 좌우 방어와 패배, 출력 저하와 Q, 수리, 복합 제작, 인벤토리 교체와 분해, 보급 중복 방지, 점유와 보상, 엔딩 생략, 원정 초기화와 훈련 격리, 재도전, 탭·브라우저 재개, 구버전·백업·다른 프로필 복원, 손상·저장 실패와 탭 충돌을 자동 검사했다.
- [안정성](../reports/stability15.json) 재도전 10회 뒤 활성 루프 1, 주기 타이머 1, 이벤트 191, 음원 0, 입자 108, 지오메트리 297, 텍스처 19, 힙 26.03 MB였다. [14단계](../reports/PERFORMANCE.md)와 같은 조건으로 npm run bench:build 후 node tests/bench.mjs .tools/bench release 1을 실행했다. [15단계 단회 표본](../reports/release.json) 평원·방류·폭풍 P95는 720p 낮음 4.5/4.4/4.3에서 모두 4.3ms, 1080p 보통은 4.3ms 유지다. 측정 전용 빌드에서 5초 예열 후 20초씩 측정했다.
- 누락된 제목 조작 안내를 추가했다. 입력칸·메뉴·포커스 밖의 휠 처리와 전체 화면 Esc 충돌을 수정하고 초기화 실패 재시도, 작은 화면 스크롤을 보완했다. 설정 버튼에 차고 레이아웃이 적용되는 경미한 ID 중복은 통합판에서 수정 대상으로 남겼다.
- Firefox 미설치, 실제 itch.io·다른 출처 iframe 저장 정책, 청음과 사용자 관찰, 실제 탭 숨김 일부는 미검증이다. 저장소 제한과 숨김 이벤트 일부는 모사했다. 업로드·공개·원격 푸시 없이 로컬에서 검증했다.
