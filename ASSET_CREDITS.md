# GRAVITY SHIFT 에셋 출처

## 프로젝트 제작물

별도 유료 에셋, CDN, 음성 합성 API, 외부 폰트, 외부 음악·모델 파일을 사용하지 않습니다. 아래 신규 제작물은 이 프로젝트의 소스 코드로 생성합니다. 자체 제작물에 별도 공개 라이선스를 추가하지 않았습니다.

| 분류 | 제작자 및 출처 | 사용 위치 |
|---|---|---|
| 전투복 6종과 관절 애니메이션 | GRAVITY SHIFT 프로젝트 · `src/player/Suit.ts`, `src/presentation/Armor.ts` | 플레이어, 실험실 A |
| 적, 강화형, 보스 장갑 | 프로젝트 · `src/enemies/EnemyFactory.ts`, `src/boss/BossModel.ts`, `Armor.ts` | 전투, 실험실 B·C |
| 건물·코어·금속·발광 재질 | 프로젝트 · `src/levels/Materials.ts`, `src/utils/mesh.ts`, `src/presentation/Environment.ts`, `Front.ts` | 메뉴, 스테이지, 오프닝, 엔딩 |
| 중력 렌즈, 화면 효과, 불꽃 | 프로젝트 · `src/presentation/Pipeline.ts`, `Presentation.ts`, 기존 능력별 효과 모듈 | 전투 및 연출 |
| 음악, 충돌, 통신, 환경음 | 프로젝트 · `src/audio/ShiftSound.ts`의 주파수·리듬·노이즈 합성 | 메뉴와 게임, 실험실 F. 녹음된 성우 음성은 없음 |
| 로고 및 스테이지 카드 | 프로젝트의 벡터 도형 `public/mark.svg` (92869a3), 게임 장면 `public/sector1.jpg` ~ `sector10.jpg` (72c93c1, d1205ac) | 아이콘 및 스테이지 선택 |
| 비교 스크린샷 | 프로젝트 자체 실행 · `tools/compare.cjs` | `docs/visual` |
| 출시 후보 캡처 | 이 프로젝트의 Chrome 실행 화면 · `tools/gallery.cjs` | `docs/screenshots` |

위 프로젝트 제작물의 상업 이용, 재배포와 저작자 표시 조건은 권리자가 별도 결정합니다. 자체 소스 및 에셋에 신규 공개 라이선스를 부여하지 않았습니다. 시스템 글꼴은 브라우저가 기기에 설치된 서체를 선택하며 배포물에는 폰트 파일이 없습니다. 대사와 자막은 자체 텍스트입니다. 도구와 테스트 의존성은 dist에 포함하지 않습니다.

## 런타임 라이브러리

- [Three.js](https://github.com/mrdoob/three.js)와 동봉된 RoomEnvironment, BufferGeometryUtils, RoundedBoxGeometry, FullScreenQuad 등은 MIT 조건으로 렌더링에 사용합니다.
- [cannon-es](https://github.com/pmndrs/cannon-es)는 MIT 조건으로 물리 시뮬레이션에 사용합니다.

배포물에는 three 0.187.0(three.js authors)과 cannon-es 0.20.0(동봉 고지의 cannon.js Authors)을 포함합니다. 아래 동봉 원문은 사용·판매·수정·재배포를 허용하며 복제물 또는 상당 부분에 저작권과 허가 고지를 유지하도록 명시합니다. 빌드 시 두 원문을 `THIRD_PARTY_NOTICES.txt`에 넣고 CREDITS에서 연결합니다.

버전은 `package-lock.json`에 고정합니다. 배포 시 해당 고지와 함께 제공하세요. 설치된 패키지에 포함된 원문은 다음과 같습니다.

### three/LICENSE

```text
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

### cannon-es/LICENSE

```text
/*
 * Copyright (c) 2015 cannon.js Authors
 *
 * Permission is hereby granted, free of charge, to any person
 * obtaining a copy of this software and associated documentation
 * files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use, copy,
 * modify, merge, publish, distribute, sublicense, and/or sell copies
 * of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be
 * included in all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
 * EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
 * MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
 * NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
 * LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
 * OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
 * WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
```
