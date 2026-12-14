# 정적 배포 안내

[지금 플레이](https://benochansong.github.io/gravity-shift/) · [V1.0.1 정식 Release](https://github.com/benochansong/gravity-shift/releases/tag/V1.0.1)

표준 GitHub Pages 주소와 상대 경로를 사용한다. 자체 도메인과 DNS 설정은 변경하지 않았다.

## 빌드와 실행

루트에서 아래 명령을 실행한다. dist를 이미 받은 경우에는 해당 폴더를 HTTP 정적 서버의 루트 또는 하위 디렉터리에 놓을 수 있다. 모듈 로딩과 저장소 동작 때문에 HTML 파일을 직접 더블클릭하는 방식은 피한다.

```sh
npm ci
npm run lint
npm run build
node tools/verify.cjs
npm run preview -- --host 127.0.0.1 --port 4173 --base /gravity-shift/ --strictPort
```

브라우저에서 [로컬 미리보기](http://127.0.0.1:4173/gravity-shift/)를 연다. 이 주소는 미리보기 서버가 실행되는 PC에서만 유효하다. 별도 터미널에서 `npm run test:release`를 실행한다. 설치 조건은 [개발 안내](DEVELOPMENT.md)에 있다. 테스트용 새 프로필에서만 저장을 생성한다.

## 로컬 패키지 검증

Windows PowerShell 7에서 빌드와 검사를 마치고 `./tools/package.ps1`을 실행한다. 로컬 artifacts 폴더에 버전별 ZIP과 SHA-256 파일을 생성하고 내부 파일 18개의 해시를 원본과 대조한다. 기존 파일이 있으면 새 `-Suffix`를 지정한다. 패키지는 Git 추적에서 제외한다. 다시 압축하면 타임스탬프로 인해 ZIP 자체의 해시는 달라질 수 있다. 동일한 설치에서 빌드 재현성을 비교할 때는 압축을 푼 파일별 해시를 사용한다.

## V1.0.1 배포 범위

V1.0.1에는 웹 버전에 먼저 적용한 후원 버튼이 포함된다. GitHub Release의 ZIP과 SHA-256 파일을 한 쌍으로 사용한다. 태그와 Release를 발행해도 GitHub Pages와 itch.io의 실행 파일은 자동으로 교체되지 않는다.

## V1.0.0 공개 기록

- 태그 V1.0.0은 커밋 `12ac226aaa159bc84a4b51700ee94cc0edc7e7bc`을 가리킨다. 정식 Release에는 브라우저용 ZIP과 SHA-256 확인 파일이 있다.
- 공개 ZIP은 1,691,540바이트, SHA-256은 `8aaee8e8e66fbe49b32cc13a715b922ef3e70d5436bdc81f0c7595bb86e7deee`이다. Windows에서 압축한 파일과 컨테이너 해시는 다르며 18개 내부 파일은 모두 일치한다.
- [최초 워크플로](https://github.com/benochansong/gravity-shift/actions/runs/49279146175)의 빌드와 Release는 성공했다. Pages 최초 활성화 작업은 권한 문제로 실패해 [gh-pages 브랜치 배포](https://github.com/benochansong/gravity-shift/actions/runs/49279630583)를 사용했다. 공개 파일 18개를 배포본과 대조했다.
- 배포 원본은 `gh-pages` 브랜치 루트다. 정적 빌드와 `.nojekyll`만 포함한다. main에 푸시해도 사이트가 교체되지 않는다. 별도 배포 승인 시에만 검증한 빌드로 gh-pages를 갱신한다. 문제가 있다면 이전 배포본으로 복원한다.
- 후속 검증 워크플로는 V1.0.0 태그와 출시 ZIP의 해시를 확인하고, 실제 사이트의 파일 18개를 현재 `gh-pages` 브랜치와 대조한다.
- itch.io 선택 후원 버튼은 출시 이후 웹 버전에 추가했다. GitHub Pages와 itch.io는 같은 빌드를 사용하며 최초 Release ZIP은 그대로 보존한다. 두 사이트에서 메인 메뉴의 후원 링크가 별도 탭으로 열리고 게임을 계속할 수 있는지 확인한다.
