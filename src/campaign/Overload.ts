import type { StageConfig } from './StageConfig'
export const overload: StageConfig = {
  id: 6,
  name: 'GRAVITY OVERLOAD',
  region: '행성 중력 발전소',
  minutes: '18–25',
  reward: 2500,
  story: '정거장에서 빼낸 좌표는 지상의 발전소를 가리켰다. 지구 전체가 한 장치에 연결되고 있다.',
  opening: [
    'CHAPTER II — THE COLLAPSE OF REALITY',
    '미라  /  귀환 신호 확인. 폭풍이 오기 전에 지상 배전망을 끊어요.',
  ],
  ending: ['전력은 끊겼지만 축적된 에너지가 마천루를 들어 올린다.', 'PLANETARY GRAVITY INSTABILITY DETECTED'],
  logs: [
    '부하 시험  /  제어권을 중앙에 모은 뒤부터 전력 소비가 매분 두 배씩 증가했다.',
    '개발자 음성  /  코어는 재난의 원인을 인간의 자유 의지라고 판정했다.',
  ],
  zones: [
    {
      name: 'OVERLOAD ENTRANCE',
      storm: true,
      goals: ['glass', 'fight'],
      foes: 'SSAG SCSS ASCG',
      radio: '미라  /  붉은 터빈 아래 격벽을 부수세요. 경고가 뜨면 다음 중력 방향을 확인해요.',
    },
    {
      name: 'GRAVITY STORM CHAMBER',
      storm: true,
      goals: ['tune', 'fight'],
      foes: 'SDSC GDSN DCIS RDSA',
      radio: '미라  /  고중력과 저중력 단자에서 표시된 방향으로 전환하고 L로 조율해요.',
    },
    {
      name: 'REACTOR NETWORK',
      goals: ['network', 'fight'],
      foes: 'CASD GSRI NSAD RCGS',
      radio:
        '미라  /  네 발전 코어에 맞는 장을 걸어요. 순서는 상관없어요. 남은 경비까지 처리해야 차단됩니다.',
    },
    {
      name: 'GRAVITY TITAN ARENA',
      elite: 'GRAVITY TITAN',
      goals: ['fight', 'switch'],
      foes: 'GNCS GDRC NSGC',
      radio: '통제망  /  중앙 터빈 보호. 강화 장갑 분대 출격.',
    },
    {
      name: 'PLANETARY OVERLOAD',
      storm: true,
      hazard: 'fall',
      timer: 120,
      goals: ['vacate', 'rise', 'drop'],
      radio: '미라  /  F로 붉은 장애물에 흡인장을 열고 위, 아래 순서로 빠져나와요.',
    },
  ],
}
