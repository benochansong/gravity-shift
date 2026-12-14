# GRAVITY SHIFT — 중력의 반역자

**[GitHub Pages에서 플레이](https://benochansong.github.io/gravity-shift/) · [itch.io에서 플레이](https://benochansong.itch.io/gravity-shift) · [V1.0.1 정식 Release](https://github.com/benochansong/gravity-shift/releases/tag/V1.0.1)**

**V1.0.1 · Windows PC 브라우저용 싱글 플레이**　[시작하기](GAME_GUIDE.md) · [검증 결과](QA_REPORT.md) · [출시 판정](RELEASE_CHECKLIST.md)

게임은 무료입니다. 메인 메뉴에서 **itch.io 후원하기**를 선택하면 [후원 페이지](https://benochansong.itch.io/gravity-shift/donate)가 새 탭에서 열립니다.

중력의 방향을 바꾸고, 공간을 지배하며, 무너지는 세계를 무기로 활용하라.

바닥과 벽, 천장의 경계를 넘어 자유롭게 이동하고, 블랙홀과 중력 방어막, 압도적인 궁극기를 활용하여 거대한 중력 병기들과 싸우는 3D 물리 기반 액션 게임.

**DEFY GRAVITY. BREAK REALITY.**

![SKY DEVOURER 전투](docs/screenshots/boss.jpg)

## 지원 환경

Windows에서 Chrome 158, Edge 159, Firefox 162로 배포본을 검사했습니다. 키보드와 마우스를 사용합니다. Radeon 880M, Chrome, 1920×1080 창의 MEDIUM 설정을 권장합니다. 대규모 붕괴와 블랙홀이 겹치는 순간 일시적으로 끊길 수 있습니다. [성능 기록](PERFORMANCE_REPORT.md)에서 측정 조건을 확인하세요. Safari와 모바일은 지원 확인 대상에서 제외합니다.

## 처음 실행하기

Node.js 24와 npm, WebGL 2를 지원하는 데스크톱 브라우저를 준비하세요. 프로젝트 루트에서 실행합니다.

```sh
npm ci
npm run dev
```

터미널에 표시되는 주소에서 STORY CAMPAIGN → 난이도 → NEW GAME을 선택하세요. 화면 클릭 후 마우스로 조준합니다. 처음에는 Windows Chrome, MEDIUM과 자동 해상도 배율을 권합니다. 건물이 무너질 때 끊기면 LOW와 낮은 배율을 사용하세요. 저장은 같은 브라우저 프로필과 주소에 남습니다. 다른 환경으로 옮기기 전 EXTRAS → SETTINGS에서 내보내세요.

|기본 입력|행동|
|---|---|
|WASD · Space · Ctrl · Shift|이동 · 점프/추가 점프 · 질주 · 대시|
|Q · 1~6|조준면 전환 · 아래/위/왼쪽/오른쪽/전방/후방|
|좌클릭 · 길게|밀기 · 충격파|
|우클릭 유지 → 좌클릭|끌어당기기 → 투척|
|Z · E 짧게/길게 · B 또는 Alt + 1~6 · 휠|무중력 · 방향장/압축 · 국소 방향 선택 · 거리|
|F · C · 방어 중 C 길게 · X|블랙홀 · 방어막 · 일제 발사 · 중력 붕괴|
|L · H · Backspace · Space|상호작용 · 훈련 생략 · 퍼즐 복구 · 연출 생략|
|V · Tab · O · P/Esc · M · R|시점 · 전투 상세 · HUD · 정지 · 설정 · 재시작|

## 플레이할 수 있는 콘텐츠

- 두 개의 챕터, 스테이지 10개, 보스 5종과 19개 페이즈. 일반 적 8종과 강화형, 파괴 가능한 지지부와 재활용 가능한 잔해가 등장합니다.
- 레벨 30, 강화 5계열과 마스터 포함 기술 25개, 마스터 장착 2칸, 빌드 3세트, 전투복 6종과 업적.
- 본편 탈출 후 BOSS RUSH, ENDLESS SURVIVAL, GRAVITY MASTER와 별도 회차 NEW GAME+에 도전하세요. 해금 조건은 [플레이 가이드](GAME_GUIDE.md)에 있습니다. 처음부터 EXTRAS → GRAVITY LAB에서 능력을 연습할 수 있습니다.

|중력 실험|최종 보스 경기장 · 보스 러시|
|---|---|
|![블랙홀](docs/screenshots/hole.jpg)|![보스 러시](docs/screenshots/rush.jpg)|

[실제 플레이 화면 24장](docs/screenshots/README.md) · [메인 메뉴](docs/screenshots/menu.jpg)

## 개발과 배포

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --base /gravity-shift/ --strictPort
```

마지막 명령은 dist를 로컬에서 제공합니다. 별도 터미널에서 `npm run test:release`로 Chrome, Edge, Firefox 호환성을 검사합니다. 설치 조건과 절차는 [개발 문서](DEVELOPMENT.md)와 [배포 문서](DEPLOYMENT.md)를 참고하세요.

TypeScript와 Vite를 사용합니다. Three.js로 WebGL 장면을 그리고 cannon-es로 물리 시뮬레이션을 진행합니다. Web Audio로 음악과 효과음을 합성합니다. `src/core`는 게임 루프, `src/physics`와 `src/player`는 이동, `src/campaign`과 `src/boss`는 본편, `src/progression`은 성장과 반복 모드를 담당합니다.

[출시 노트](RELEASE_NOTES.md) · [변경 이력](CHANGELOG.md) · [성능](PERFORMANCE_REPORT.md) · [밸런스](BALANCE_CHANGES.md) · [알려진 문제](KNOWN_ISSUES.md) · [에셋 고지](ASSET_CREDITS.md) · [향후 계획](ROADMAP.md)

[1~14단계 개발 기록](docs/HISTORY.md)은 각 단계 당시의 수치와 시험 방법을 보존합니다. 현재 조작과 진행 방법은 플레이 가이드를 기준으로 합니다.
