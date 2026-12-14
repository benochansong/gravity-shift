# GRAVITY SHIFT 개발 안내

## 재현 환경

Windows PC에서 Node.js 24.14.0, npm 11.9.0, TypeScript 7.0.2, Vite 8.4.2, Playwright 1.66.0을 사용했다. npm ci로 잠금 파일을 설치한다. 기본 브라우저 검사는 설치된 Chrome 채널을 실행한다. 배포본 교차 검사는 Edge 및 Playwright Firefox도 필요하다. Firefox가 없으면 `npx playwright install firefox`로 준비한다. 테스트용 저장소는 별도 브라우저 컨텍스트 또는 임시 프로필을 쓴다.

```sh
npm ci
npm run lint
npm run typecheck
npm test -- --workers=3
npm run build
node tools/verify.cjs
```

- lint는 src에 Oxlint 경고도 실패로 처리한다. strict 타입 검사는 src가 대상이며 도구와 시험은 실제 Node와 Playwright로 실행한다. 빌드에는 타입 검사가 포함된다.
- Playwright가 로컬 5174 포트에서 개발 서버를 자동 실행하거나 재사용한다. 단일 시험은 `npm test -- tests/release15.spec.ts`로 지정한다. 실행 중 코드를 변경하면 개발 서버의 갱신으로 세션이 초기화될 수 있다.
- 프로덕션 실행은 [배포 안내](DEPLOYMENT.md)를 따른다. 배포본에 개발용 window.game이 없는지 확인한다. verify는 버전, 잠금 파일, 문서 링크, 정적 경로, 카드 사본, 라이브러리 고지와 일반적인 인증정보 패턴을 점검한다. 정밀 보안 감사나 법률 검토를 대신하지 않는다.
- 독립 측정과 캡처는 `npm run dev -- --host 127.0.0.1 --port 5174 --strictPort --bypass-lock`을 켜고 별도 터미널에서 실행한다. `node tools/gallery.cjs`는 docs/screenshots의 JPEG를 갱신한다. `node tools/battle.cjs --release --stages`, `node tools/battle.cjs --release --quality`, `node tools/battle.cjs --release --1080`은 docs/release에 각각 JSON을 쓴다. 측정 중 다른 브라우저 테스트는 중지한다.

## 구조와 변경 순서

|진입점|역할과 주의점|
|---|---|
|src/main.ts, campaign/Menu.ts|쿼리와 세이브에 따라 메뉴·본편·회차·도전·실험실 진입을 결정한다. 하위 경로 배포를 위해 메뉴 복귀는 상대 경로를 쓴다.|
|core/Game.ts, GameLoop.ts|입력, 고정 물리 단계, 그리기와 정지·정리를 연결한다. 시간 단위는 초이며 물리 주기는 1/120초다. 초기화 시 만든 이벤트와 GPU 자원은 dispose 경로까지 확인한다.|
|physics, player, input|cannon-es 월드, 이동과 접지, 시점 보정, 키 매핑을 담당한다. 축 변경은 6방향과 반대편 180도 회전을 함께 검사한다.|
|combat, fields, advanced, mastery|능력과 충돌 출처, 장 우선순위, 궁극기, 비용과 등급을 처리한다. 피해를 추가할 때 같은 충돌의 중복 정산과 에너지 소진을 시험한다.|
|destruction, enemies, boss|구조물 지지 관계, 잔해, 적 분대, 약점·페이즈와 보상. BossConfig를 바꾸면 보스 시험과 본편 보상 경로를 함께 확인한다.|
|campaign, progression|StageRegistry → StageLoader → Objectives → CampaignManager 순으로 구역을 구성하고 정산한다. Profile은 성장 원장, Modes는 본편과 회차의 투영·병합, Arena는 반복 모드, Session은 정산과 연습 기록 제외를 담당한다.|
|presentation, audio, ui|렌더 패스와 품질, 합성음, HUD와 접근성. 낮은 품질과 창 크기 변경 후에도 목표와 약점을 확인한다.|

## 호환성과 기록

본편 저장 키는 `gravity-shift.campaign.v1`이고 내부 데이터 버전은 4다. 접미사 previous는 직전 정상본이다. 가져오기와 수동 복구 시 별도 시각별 백업을 둘 수 있다. v1~3은 decode에서 순차 이전한다. 새 필드를 추가할 때 이전 형식의 기본값, 잘못된 입력 거부, 내보내기와 재가져오기, 두 탭의 변경 충돌, 본편과 NG+ 분리를 검사한다. 파일 제한은 3,000,000바이트다. 로컬 기록은 사용자가 수정할 수 있어 온라인 순위의 신뢰 근거로 사용할 수 없다.

버전의 기준은 package.json이다. `npm version <버전> --no-git-tag-version`으로 잠금 파일도 맞춘 뒤 README·변경 기록·출시 노트·체크리스트를 함께 갱신하고 verify를 실행한다. 배포 파일, 로컬 환경설정, 시험용 기록과 로그는 커밋하지 않는다.

## 추가 검증

5174 개발 서버를 띄우고 별도의 콘솔에서 실행한다. 도구마다 임시 프로필을 사용한다. 성능 측정 중에는 다른 부하 시험을 종료한다. 아래 도구는 측정 파일을 갱신하므로 기준 데이터를 보관한 뒤 실행한다.

```sh
node tools/pilot.cjs EASY
node tools/pilot.cjs NORMAL --evade
node tools/pilot.cjs NORMAL --evade --sweep
node tools/soak.cjs 10
node tools/battle.cjs --trace
node tools/battle.cjs --portal
```

- pilot은 조준 방향과 전진·횡이동, 중력 전환, 충전·밀기와 궁극기를 자동화한다. 스테이지별 해금 상태를 사용한다. 무적이나 피해량을 주입하지 않는다. 결과는 playwright-report 아래에 생성한다. 패배한 전투가 있으면 종료 코드 1을 반환한다. --sweep은 첫 보스만 대상으로 전진을 멈추는 거리를 변경하며 첫 승리에서 중단한다.
- soak은 전투를 끊지 않도록 55웨이브에 적을 보충하며 게이지와 무적을 사용한다. 30초마다 GC 후 메모리와 그래픽 객체 생성·삭제 차이를 기록한다. 30초 시료 대비 마지막 시료의 힙 증가 16MiB 미만, 이벤트 리스너 증가 8개 이하, 종류별 WebGL 객체 증가 32개 이하를 점검한다. 이 기준은 회귀 탐지용이다.
- battle의 before·bounded·after는 각 코드 상태에서 얻은 파일명이다. 인수만 변경해서 이전 코드를 재현할 수 없다. trace는 현재 빌드에서 가장 긴 프레임이 발생한 시점과 능력 요청 순서를 기록한다. portal은 두 관문 입구에 플레이어를 배치한다.
- 프로덕션 미리보기에서 `npm run test:release`에 이어 `node tools/tabs.cjs`와 `node tools/window.cjs --headed`를 실행한다. tabs는 기본 설치 경로의 Chromium 계열 브라우저를 임시 프로필과 파이프로 연결해 실제 hidden과 visible 순서를 확인한다. window는 격리된 Chrome과 Edge 창을 열며 Windows WebKit 비교에는 `npx playwright install webkit`이 필요하다. 이는 macOS Safari 인증을 의미하지 않는다.
- 최종 기록을 생성한 후 `node tools/verify.cjs --release`로 버전별 프로덕션 결과와 19개 페이즈, 자원 추적 및 관문 통과 기록을 검사한다. 이 명령은 기존 JSON을 확인한다. 새 시험은 위의 도구를 별도로 실행한다.
