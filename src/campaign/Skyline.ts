import type { StageConfig } from './StageConfig'
export const skyline: StageConfig = {
  id: 7,
  name: 'FALLEN SKYLINE',
  region: '무너지는 수직 도시',
  minutes: '20–28',
  reward: 3000,
  story: '지면에서 180미터. 한때 도로였던 곳이 머리 위로 솟는다.',
  opening: ['비상 관제  /  하층부 분리. 외벽으로 대피하십시오.'],
  ending: ['마지막 다리가 폭풍 속으로 사라진다. 그 너머로 육각형 장벽이 드러난다.', 'OMEGA FORTRESS LOCATED'],
  logs: [
    '승강기 기록  /  41층에서 내렸는데 승강기 밖에는 하늘이 있었다.',
    '도시 도면  /  요새로 향하는 교량은 독립 지지대 두 개로 버티고 있다.',
  ],
  zones: [
    {
      name: 'SKYLINE ASCENT',
      goals: ['wall', 'roof', 'rise'],
      radio: '미라  /  외벽을 밟고 천장 표식으로 가요. 위층 연결구가 아직 살아 있어요.',
    },
    {
      name: 'TILTING TOWER',
      moving: true,
      goals: ['ride', 'dock', 'fight'],
      foes: 'DISS DARI SDID',
      radio: '미라  /  움직이는 발판 위에 올라가요. 위쪽 접속 구간에 도착하면 L을 눌러요.',
    },
    {
      name: 'VERTICAL WARFARE',
      goals: ['fight', 'data'],
      foes: 'DAIR CDDI RADI ICDR ADDC',
      radio: '미라  /  경비를 정리하고 상층 데이터 단말에서 요새 진입 코드를 복사해요.',
    },
    {
      name: 'CHAIN COLLAPSE',
      hazard: 'fall',
      rebuild: true,
      goals: ['reroute', 'fight'],
      foes: 'SIDD GDRS ASDD',
      radio: '경보  /  외벽 붕괴. 새 회랑의 녹색 신호에 맞춰 L로 경로를 고정하십시오.',
    },
    {
      name: 'FREE FALL BATTLE',
      falling: true,
      goals: ['fight'],
      foes: 'DIDI DDDC DRDI',
      radio: '미라  /  낙하층 아래의 반발장이 받쳐 줄 거예요. 드론을 놓치지 마세요.',
    },
    {
      name: 'LAST SKYBRIDGE',
      timer: 150,
      hazard: 'fall',
      moving: true,
      goals: ['rise', 'drop', 'fight'],
      foes: 'DADS',
      radio: '미라  /  떠오르는 발판 위로 넘어가세요. 마지막 다리에는 경비가 남았어요.',
    },
  ],
}
