import { fresh, read, save, key, selectStage, type CampaignProgress } from './CampaignSaveSystem'
import { stages, levels, stageName } from './StageRegistry'
import { logTypes } from './StageConfig'
import { balance } from '../mastery/CombatBalanceConfig'
export function menu() {
  document.body.className = 'home'
  const root = document.createElement('section')
  root.id = 'campaign-menu'
  document.body.append(root)
  let d: CampaignProgress | null = null
  try {
    d = read()
  } catch {
    root.innerHTML =
      '<h2>저장본을 열 수 없습니다</h2><p>저장소 권한을 확인하고 다시 시도하세요. 복구를 선택하면 기존 데이터를 별도로 보관하고 본편만 초기화합니다.</p><button>백업 후 복구</button> <a href="?map=chamber">실험실</a>'
    root.querySelector('button')!.onclick = () => {
      try {
        localStorage.setItem(key + '.backup.' + Date.now(), localStorage.getItem(key) || '')
        localStorage.removeItem(key)
        location.reload()
      } catch {
        alert('백업에 실패해 초기화하지 않았습니다.')
      }
    }
    return
  }
  let level = d?.difficulty || 'NORMAL'
  const store = (p: CampaignProgress) => {
    if (!save(p)) {
      alert('저장에 실패했습니다. 브라우저 저장 권한과 여유 공간을 확인하세요.')
      return false
    }
    return true
  }
  const launch = (p: CampaignProgress) => {
    p.difficulty = level
    if (store(p)) location.assign('?map=campaign')
  }
  const commands = [
    'NEW GAME',
    'CONTINUE',
    'STAGE SELECT',
    'GRAVITY LAB',
    'CHALLENGES',
    'STORY ARCHIVE',
    'SETTINGS',
    'CREDITS',
  ]
  const open = (i = -1) => {
    const links =
      '<a href="?map=boss&stage=3">GRAVITY BOSS LAB · M 설정</a>' +
      document.querySelector('dialog nav')!.innerHTML
    const cards = stages
      .map((s) => {
        const id = s.zones.find((z) => z.elite)?.elite,
          record = id && d?.bossRecords[id]
        const r = d?.records[s.id],
          active = d && !d.finished && s.id === d.cp.stage,
          locked = s.id > (d?.open ?? 1)
        return (
          '<button class="stage-card" data-stage="' +
          s.id +
          '" ' +
          (locked ? 'disabled' : '') +
          ' style="background-image:linear-gradient(90deg,#040c19f7,#09132677),url(/sector' +
          s.id +
          '.jpg)"><small>' +
          stageName(s.id) +
          '　 /　' +
          (locked ? 'LOCKED' : active ? '진행 중' : r ? '완료 · 기록 도전' : '해금') +
          '</small><strong>' +
          s.name +
          '</strong>' +
          s.region +
          '　' +
          s.minutes +
          '분<p>' +
          s.story +
          '</p>' +
          (r ? balance.ranks[r.grade] + '　' + r.score + ' PTS　' + Math.ceil(r.time) + '초' : '기록 없음') +
          '　기록 ' +
          (d?.logs.filter((n) => Math.floor(n / 2) === s.id - 1).length || 0) +
          '/2　선택 ' +
          (r?.bonus.filter(Boolean).length || 0) +
          '/3' +
          (id && !locked
            ? '<small>' +
              id +
              '　' +
              (record ? record.kills + '회 · 최고 ' + Math.ceil(record.fastest) + '초' : '미격파') +
              '</small>'
            : '') +
          '</button>'
        )
      })
      .join('')
    const pages = [
      '',
      '',
      '<label><input type="checkbox" id="replay"> 재도전 시 누적 능력 사용</label><div class="stage-grid">' +
        cards +
        '</div><p>CHAPTER II　 /　 THE COLLAPSE OF REALITY</p>',
      links,
      [
        ['parkour', '파쿠르'],
        ['combat', '전투'],
        ['field', '중력장'],
        ['apocalypse', '아포칼립스'],
        ['city', '환경 파괴'],
        ['warzone', '워존'],
        ['mastery', 'GRAVITY GOD'],
      ]
        .map(
          ([m, n]) => '<a href="?map=' + m + '&zone=' + (m === 'apocalypse' ? 'E' : 'F') + '">' + n + '</a>',
        )
        .join(''),
      stages
        .map(
          (s) =>
            '<h3>' +
            s.name +
            '</h3>' +
            s.logs
              .map(
                (t, j) =>
                  '<p>' +
                  logTypes[(s.id - 1 + j) % 5] +
                  '　' +
                  (d?.logs.includes((s.id - 1) * 2 + j) ? t : '미수집') +
                  '</p>',
              )
              .join(''),
        )
        .join(''),
      '<label>캠페인 난이도　<select>' +
        levels.map((x) => '<option ' + (x === level ? 'selected' : '') + '>' + x + '</option>').join('') +
        '</select></label><p>게임에서 M을 누르면 그래픽, 음향과 카메라를 변경할 수 있습니다.</p>',
      '<h2>GRAVITY SHIFT</h2><p>중력의 반역자　/　2187</p><p>Three.js · cannon-es · Web Audio · TypeScript</p><p>절차식 모델과 게임 엔진 연출로 제작한 싱글 플레이 캠페인</p>',
    ]
    root.innerHTML =
      '<div class="menu-copy"><small>ORBITAL ARCHIVE　 /　 2187　　 CH. ' +
      ((d?.open ?? 1) > 5 ? '02' : '01') +
      '</small><h1>GRAVITY <em>SHIFT</em></h1><p>중력의 반역자　　' +
      level +
      '　 /　' +
      (d?.gp ?? 0) +
      ' GP</p></div>' +
      (i < 0
        ? '<div class="command-list">' +
          commands
            .map(
              (n, k) =>
                '<button data-cmd="' +
                k +
                '" ' +
                (k === 1 && (!d || d.finished) ? 'disabled' : '') +
                '><small>0' +
                (k + 1) +
                '</small>' +
                n +
                (k === 1 && d && !d.finished
                  ? '　<small>' + stageName(d.cp.stage) + ' / ' + 'ABCDEFG'[d.cp.zone] + '</small>'
                  : '') +
                '</button>',
            )
            .join('') +
          '</div>'
        : '<div class="sub-menu"><button id="back">← MENU</button><h2>' +
          commands[i] +
          '</h2>' +
          pages[i] +
          '</div>')
    root.querySelectorAll<HTMLButtonElement>('[data-cmd]').forEach(
      (b, k) =>
        (b.onclick = () => {
          if (k === 0) {
            if (!d || confirm('기존 캠페인의 체크포인트, 기록, 본편 GP를 초기화할까요?'))
              launch({ ...fresh(), settings: d?.settings ?? {} })
          } else if (k === 1 && d) launch(d)
          else open(k)
        }),
    )
    root.querySelectorAll<HTMLButtonElement>('[data-stage]').forEach(
      (b) =>
        (b.onclick = () => {
          if (d && !d.finished && !confirm('현재 체크포인트를 교체하고 선택한 스테이지 처음부터 시작할까요?'))
            return
          const p = structuredClone(d ?? fresh())
          if (
            selectStage(
              p,
              Number(b.dataset.stage),
              (root.querySelector('#replay') as HTMLInputElement).checked,
            )
          )
            launch(p)
        }),
    )
    const back = root.querySelector<HTMLButtonElement>('#back')
    if (back) back.onclick = () => open()
    const select = root.querySelector('select')
    if (select)
      select.onchange = () => {
        level = select.value
        if (d) {
          d.difficulty = level
          store(d)
        }
      }
  }
  open()
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') open()
  })
}
