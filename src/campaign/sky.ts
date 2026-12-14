import type { StageConfig } from './StageConfig'
export const sky: StageConfig = {
  id: 4,
  name: 'SKY CITADEL',
  region: '공중 부유 도시',
  minutes: '15–20',
  reward: 1600,
  story: '지상의 전력 없이도 요새는 떨어지지 않는다. 구름 위에 독립 중력망이 있다.',
  opening: ['상승로  /  고도 12,000 m. 추락 시 귀환 신호를 송출합니다.'],
  ending: [
    '수송선의 창에 도시가 점으로 작아진다. 궤도 위 정거장이 응답한다.',
    'NEXT DESTINATION: ORBITAL STATION',
  ],
  logs: [
    '승객 명단  /  본사 임원과 가족은 실험 48시간 전 전원 대피했다.',
    '정비 메모  /  부유섬 아래의 보라색 불빛은 궤도 정거장의 시계와 동기화된다.',
  ],
  zones: [
    {
      name: 'SKY ASCENT',
      goals: ['wall', 'rise', 'drop'],
      radio: '미라  /  측벽으로 떨어졌다가 상승로로 진입해요. 공중에서 Shift를 두 번 쓸 수 있어요.',
    },
    {
      name: 'FLOATING DISTRICT',
      goals: ['zero', 'fight'],
      learn: ['zero'],
      foes: 'DSAI DDSS DDIS',
      radio: '미라  /  Z로 무중력장을 만들고 통로 안에서 Space로 떠오르세요.',
    },
    {
      name: 'AERIAL WARFARE',
      goals: ['fight'],
      learn: ['hole'],
      foes: 'DDIR DDCD RIDD DDC',
      radio: '미라  /  드론 편대를 F로 모으세요. 2초 뒤 다시 누르면 폭발해요.',
    },
    {
      name: 'SKY GRAVITY NETWORK',
      goals: ['rise', 'field', 'zero'],
      radio: '미라  /  3개 부유 노드를 끄세요. 흰색 발판은 제어망에서 분리돼 있어요.',
    },
    {
      name: 'SKY DEVOURER ARENA',
      goals: ['fight', 'switch'],
      elite: 'SKY DEVOURER',
      foes: 'DIDI DDSS IDDC DRID',
      radio: '보안망  /  엘리트 비행 부대 출격. 중앙 운송로 봉쇄.',
    },
    {
      name: 'FALLING CITY',
      timer: 105,
      hazard: 'fall',
      goals: ['cross', 'rise', 'drop', 'drift'],
      radio: '미라  /  교량이 내려앉아요. 바깥쪽 발판으로 돌아가 수송선을 잡아요!',
    },
  ],
}
