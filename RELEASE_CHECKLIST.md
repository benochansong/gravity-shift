# GRAVITY SHIFT · V1.0.0 출시 체크리스트

**GO** · 2026-12-14 · Windows PC 키보드·마우스용 정식 빌드

체크는 [QA 보고서](QA_REPORT.md)에 명시한 자동화 범위에서 통과했다는 뜻이다. 전투·보스·스테이지·모드는 고정 시간 진행, 준비된 저장, 자동 조준, 피해나 목표 보조를 포함한다. 모든 난이도 무보조 완주와 개별 업적의 실제 획득은 검증하지 않았다. 전체 중력 능력은 13종의 대표 기능 경로를 뜻한다.

### 핵심 시스템

- [x] 게임 정상 실행
- [x] 6방향 중력 전환
- [x] 플레이어 이동 및 카메라
- [x] 모든 중력 능력
- [x] 블랙홀
- [x] 중력 방어막
- [x] 궁극기
- [x] 환경 파괴
- [x] 잔해 재활용
- [x] 적 AI
- [x] 피해량 및 에너지
- [x] 전투 콤보

### 본편 콘텐츠

- [x] STAGE 01
- [x] STAGE 02
- [x] STAGE 03
- [x] STAGE 04
- [x] STAGE 05
- [x] STAGE 06
- [x] STAGE 07
- [x] STAGE 08
- [x] STAGE 09
- [x] STAGE 10
- [x] IRON WARDEN
- [x] SKY DEVOURER
- [x] GRAVITY TITAN
- [x] EVENT HORIZON
- [x] GRAVITY CORE
- [x] 최종 탈출
- [x] 정식 엔딩

### 성장 및 추가 콘텐츠

- [x] 레벨 및 경험치
- [x] GRAVITY POINT
- [x] 스킬트리 25개
- [x] 마스터 기술 5종
- [x] 전투복 6종
- [x] 보스 러시
- [x] 무한 서바이벌
- [x] NEW GAME+
- [x] 특별 도전 10종
- [x] 업적 50개 이상
- [x] 개인 최고 기록

### 품질 및 안정성

- [x] 메인 메뉴
- [x] 전투 HUD
- [x] 해상도 대응
- [x] 조작키 변경
- [x] 카메라 안정성
- [ ] 멀미 방지 효과에 대한 사용자 평가
- [x] 그래픽 설정
- [x] 음향 설정
- [x] 체크포인트
- [x] 저장 및 이어서 플레이
- [x] 메모리 누수 검증 · 20회 전환과 10분 연속 전투의 관찰 범위
- [x] 실제 성능 측정
- [x] 브라우저 호환성 · Windows Chrome, Edge, Firefox

### 출시 준비

- [x] TypeScript 타입 검사
- [x] 자동화 테스트
- [x] 실제 브라우저 테스트
- [x] 프로덕션 빌드
- [x] 프로덕션 빌드 실행
- [x] 에셋 라이선스 검토
- [x] 비밀정보 노출 검사
- [x] GitHub 저장소 정리
- [x] README 작성
- [x] 게임 설명서 작성
- [x] 출시 문서 작성
- [x] 알려진 문제 기록
- [x] V1.0.0 출시 조건 검증

## 정식판 판단

- 빌드, 타입 검사, 설치와 실행, 저장 이전 및 복구, UI와 성장의 주요 흐름은 자동화 근거를 확보했다. 10개 스테이지의 전환과 보스 19개 페이즈, 코어 격파 후 탈출과 엔딩은 보조 검증했다. 이번 실행에서 남은 P0나 재현된 필수 진행 차단 P1은 확인되지 않았다.
- [고부하 파괴와 연속 전투](PERFORMANCE_REPORT.md)에서 프레임 지연이 줄었고 10분 동안 중단이나 심각한 자원 누적이 없었다. 권장 Windows Chrome, Radeon 880M, 1080p MEDIUM은 세 번 모두 평균 60 FPS를 넘었다. 첫 동시 파괴와 블랙홀 사용 시 순간 지연은 여전히 관측됐다. 반복적인 진행 차단은 없었다.
- [프로덕션](docs/release/production-1.0.0.json)과 [탭 복귀](docs/release/tabs-1.0.0.json), [음향과 포인터](docs/release/window-1.0.0.json)를 확인했다. Windows WebKit은 비교 실험이며 macOS와 Safari는 미검증이다. 터치 조작은 지원하지 않는다.
- [검증 상세](QA_REPORT.md)에서 자동 조작으로 EASY·NORMAL 각 보스의 격파를 확인했다. 사람의 전체 캠페인 완주, 게임성, 피로도와 멀미는 평가하지 않았다. 이번 판정은 지원 환경의 기술적 출시 준비 범위다.
- 런타임 원문 고지와 에셋 목록을 확인했다. 자체 코드·제작물의 외부 이용 허락과 공개 배포는 권리자 결정 사항이다. 공개 배포·태그·GitHub Release를 완료했다. [지금 플레이](https://benochansong.github.io/gravity-shift/) · [V1.0.0 정식 Release](https://github.com/benochansong/gravity-shift/releases/tag/V1.0.0)
