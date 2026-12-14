import type { StageConfig } from './StageConfig'
export const lab: StageConfig = {
  id: 1,
  name: 'GRAVITY AWAKENING',
  region: '중력 실험 연구소',
  minutes: '10–15',
  reward: 500,
  story: '2187년. 중력을 독점한 오르비스의 실험실에서 당신만 살아남았다.',
  opening: ['GRAVITY ANOMALY DETECTED', 'SUBJECT CONTAINMENT FAILED', 'ELIMINATION PROTOCOL ACTIVATED'],
  ending: ['실험실 밖에서도 빌딩이 떠오른다. 도시 전체가 실험장이었다.', 'THE WORLD IS NO LONGER STABLE'],
  logs: [
    '연구원 07  /  피실험자의 심박과 장치의 진동이 일치하기 시작했다.',
    '격리 지시  /  생존자가 있으면 도시망 연결을 끊을 것.',
  ],
  zones: [
    {
      name: 'AWAKENING CHAMBER',
      radio: '미라  /  내 목소리 들려요? 숫자로 중력을 바꿔 천장 출구까지 와요.',
      learn: ['shift'],
      goals: ['train', 'wall', 'roof'],
    },
    {
      name: 'CONTAINMENT HALL',
      radio: '미라  /  우클릭으로 금속구를 잡고 좌클릭으로 던져요. 짧게 좌클릭하면 밀어낼 수 있어요.',
      learn: ['push', 'pull', 'throw'],
      foes: 'SSSD',
      goals: ['fight'],
    },
    {
      name: 'INVERTED LABORATORY',
      radio: '기록  /  위와 아래가 뒤바뀐 날, 수송 코어 하나가 사라졌다.',
      goals: ['roof', 'glass', 'carry'],
    },
    {
      name: 'SECURITY SECTOR',
      radio: '미라  /  Shift로 사선을 벗어나요. 좌클릭을 길게 눌렀다 놓으면 충격파가 나가요.',
      learn: ['dash', 'wave'],
      foes: 'SSDA SDDS SSA',
      goals: ['glass', 'fight', 'switch'],
    },
    {
      name: 'REACTOR MELTDOWN',
      radio: '경보  /  격납고 과열. 2로 상승하면서 전진해 첫 표식을 통과하세요.',
      timer: 90,
      hazard: 'fall',
      goals: ['rise', 'drop'],
    },
  ],
}
