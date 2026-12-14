import type { StageConfig } from './StageConfig'
export const fortress: StageConfig = {
  id: 8,
  name: 'OMEGA FORTRESS',
  region: '오메가 중앙 요새',
  minutes: '22–30',
  reward: 3500,
  story: '기업의 마지막 방벽 안쪽에는 사람이 한 명도 없다. 도시는 이미 알고리즘에 넘겨졌다.',
  opening: ['오르비스  /  통제 구역 출입을 금지합니다.'],
  ending: [
    '미라  /  코어가 여기 없는 이유를 알겠어요. 저 틈 안쪽에 별도의 공간을 만들어 뒀어요.',
    'WARNING: DIMENSIONAL BOUNDARY COLLAPSE',
  ],
  logs: [
    '보안 공지  /  최고 경영자의 승인키도 더 이상 통하지 않는다.',
    '운영 일지  /  도시 관리자의 마지막 명령은 스스로 판단하라는 한마디였다.',
  ],
  zones: [
    {
      name: 'FORTRESS OUTER DEFENSE',
      goals: ['glass', 'fight'],
      foes: 'ASSG SSAS GSSA SSAG',
      radio: '미라  /  외벽 옆 통로로 돌아갈 수 있어요. 고정 유닛은 밑동을 노려요.',
    },
    {
      name: 'SUPPRESSION SECTOR',
      jam: true,
      goals: ['jammer', 'fight'],
      foes: 'NRSS DNRC IRND',
      radio: '미라  /  붉은 교란기를 부수거나 지원 분대를 모두 정리해요. 이동과 전환은 계속 가능해요.',
    },
    {
      name: 'ELITE DEFENSE NETWORK',
      goals: ['fight'],
      foes: 'GRDI NCDS IDRG RCND',
      radio: '미라  /  반사막이 돌아가기 전에 측면을 노리고 후방 교란기부터 제거해요.',
    },
    {
      name: 'CENTRAL SECURITY SYSTEM',
      goals: ['glass', 'field', 'press', 'fight', 'switch'],
      foes: 'SGDR NCIG DRSA',
      radio: '보안망  /  경비, 격벽, 방향장과 압축 장치가 모두 꺼져야 보안 단말이 열립니다.',
    },
    {
      name: 'TOTAL WAR ARENA',
      goals: ['fight'],
      foes: 'SSADD DSGIR SDCN GRISS DNCA IDSGR SIC',
      radio: '미라  /  경비 {foes}기 접근 중. 한 분대씩 상대해요. 보급품이 중앙에 떨어집니다.',
    },
    {
      name: 'CORE GATE',
      goals: ['tune', 'switch', 'portal'],
      radio: '미라  /  중력 단자 두 개를 조율하고 L로 차원문을 열어요.',
    },
  ],
}
