import type { StageConfig } from './StageConfig'
export const city: StageConfig = {
  id: 2,
  name: 'SHATTERED METROPOLIS',
  region: '붕괴한 미래 도시',
  minutes: '12–18',
  reward: 800,
  story: '공중에 멈춘 차량들. 기업은 시민들의 중력까지 원격으로 통제했다.',
  opening: ['도시망  /  미납 구역의 중력 공급을 중단합니다.'],
  ending: [
    '거리의 차들이 내려앉자 지하에서 두 번째 신호가 잡혔다.',
    'LOCATE THE UNDERGROUND GRAVITY REACTOR',
  ],
  logs: [
    '구역 18  /  12초 동안의 중력 정전. 공식 피해자는 0명으로 수정하라.',
    '신호 분석  /  제어탑은 송신기다. 에너지원은 도로 밑에 있다.',
  ],
  zones: [
    {
      name: 'RUINED STREETS',
      goals: ['glass', 'fight', 'switch'],
      foes: 'SSDA SSD',
      radio: '미라  /  통제기 셋을 끄면 길이 열려요. 도로 옆 건물부터 확인해요.',
    },
    {
      name: 'VERTICAL DISTRICT',
      goals: ['wall', 'tower', 'switch'],
      radio: '미라  /  왼쪽 외벽에 내려서고 건물 꼭대기까지 올라가요. 위쪽에서 1을 눌러 착지하세요.',
    },
    {
      name: 'COLLAPSING CITY',
      goals: ['glass', 'fight'],
      foes: 'GSSD DSSI',
      hazard: 'fall',
      radio: '미라  /  철골 밑으로 유인한 다음 기둥을 부숴 봐요.',
    },
    {
      name: 'GRAVITY CONTROL TOWER',
      goals: ['field', 'carry', 'switch'],
      learn: ['local'],
      radio: '미라  /  코어를 오른쪽으로 보내세요. B+4로 방향을 정하고 구체를 향해 E를 짧게 눌러요.',
    },
    {
      name: 'SKYLINE BATTLE',
      goals: ['fight'],
      foes: 'SSDD SSG SID',
      radio: '도시망  /  제어탑 연결 종료. 지하 연결선으로 증원 요청.',
    },
  ],
}
