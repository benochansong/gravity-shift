import type { StageConfig } from './StageConfig'
export const forge: StageConfig = {
  id: 3,
  name: 'IRON ABYSS',
  region: '지하 산업 시설',
  minutes: '15–20',
  reward: 1200,
  story: '도시에 공급하는 전력보다 훨씬 많은 에너지가 지하 공장에서 사라지고 있다.',
  opening: ['미라  /  저 배관을 봐요. 전부 하늘을 향해 있어요.'],
  ending: ['끊어진 관로에서 하늘을 찌르는 에너지 기둥이 솟았다.', 'DESTINATION: SKY CITADEL'],
  logs: [
    '용광로 교대조  /  반사 장갑은 뒤쪽 열 배출구를 덮지 않는다.',
    '하역 명세  /  도시 전력의 81%를 상공 중계기에 전송.',
  ],
  zones: [
    {
      name: 'INDUSTRIAL ACCESS',
      goals: ['cross', 'fight'],
      hazard: 'spin',
      foes: 'SSGA SSSD',
      radio: '미라  /  회전 날에 닿으면 위험해요. 벽을 타고 넘어가요.',
    },
    {
      name: 'TITAN MACHINERY',
      goals: ['press'],
      learn: ['crush'],
      hazard: 'press',
      radio: '미라  /  주황 코어의 아래 바닥을 향해 E를 길게 눌러 압축하세요.',
    },
    {
      name: 'GRAVITY FORGE',
      goals: ['fight'],
      learn: ['shield', 'volley'],
      foes: 'GSSR DSGR ISS',
      radio: '미라  /  C로 파편을 모으고 다시 C를 길게 눌러 방어막을 쏘세요.',
    },
    {
      name: 'UNDERGROUND REACTOR',
      parallel: true,
      goals: ['field', 'press', 'glass', 'fight'],
      foes: 'SDAS GSSD',
      radio: '미라  /  세 연결부가 독립적이에요. 방향장, 압축, 경비 섬멸과 격벽 철거. 순서는 자유예요.',
    },
    {
      name: 'IRON WARDEN ARENA',
      goals: ['fight', 'switch'],
      elite: 'IRON WARDEN',
      foes: 'GSS DDGR GSS',
      radio: '보안망  /  엘리트 장갑 부대 전개. 발전 정지를 저지하라.',
    },
    {
      name: 'REACTOR COLLAPSE',
      timer: 120,
      goals: ['rise', 'drop', 'wall'],
      hazard: 'fall',
      radio: '경보  /  발전 정지. 낙하물에 대비하고 지상 승강기로 대피하십시오.',
    },
  ],
}
