import { version } from '../../package.json'
import { guide, preferences, applyOptions } from '../ui/Preferences'
import { tr } from '../input/Bindings'
import { decode } from './CampaignSaveSystem'
import { front } from '../presentation/Front'
import { dashboard, extra } from '../progression/Dashboard'
import { derive } from '../progression/Profile'
import { fresh, read, save, key, selectStage, type CampaignProgress } from './CampaignSaveSystem'
import { stages, levels, stageName } from './StageRegistry'
import { logTypes } from './StageConfig'
import { balance } from '../mastery/CombatBalanceConfig'

function supportLink() {
  const label = tr('itch.io 후원하기|Support on itch.io')
  const hint = tr('선택 후원 · 새 탭에서 열기|Optional donation · Opens in a new tab')
  return `<a class="support-link" href="https://benochansong.itch.io/gravity-shift/donate"
    target="_blank" rel="noopener noreferrer" title="${hint}">
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 21 3 12C-2 6 6-1 12 5 18-1 26 6 21 12Z"/>
    </svg>
    ${label}
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2">
      <path d="M2 14 14 2M4 2h10v10"/>
    </svg>
  </a>`
}

export function menu() {
  document.body.className = 'home'
  const root = document.createElement('section')
  root.id = 'campaign-menu'
  document.body.append(root)
  front(root)
  applyOptions()
  let d: CampaignProgress | null = null
  try {
    d = read()
  } catch {
    root.innerHTML =
      '<h2>저장본을 열 수 없습니다</h2><p>저장소 권한을 확인하고 다시 시도하세요. 복구를 선택하면 기존 데이터를 별도로 보관하고 최근 정상본으로 복구합니다. 정상본이 없으면 JSON 파일을 선택하거나 백업 후 새 게임을 시작하세요.</p><button>백업 후 복구</button> <label>파일로 복구 <input type="file" accept=".json"></label> <a href="?map=chamber">실험실</a>'
    try {
      const original = localStorage.getItem(key)
      const recover = (replacement: string | null) => {
        if (localStorage.getItem(key) !== original) throw Error()
        localStorage.setItem(key + '.backup.' + Date.now(), original ?? '')
        if (replacement !== null) localStorage.setItem(key, replacement)
        else localStorage.removeItem(key)
        location.reload()
      }
      root.querySelector('button')!.onclick = () => {
        try {
          let previous = localStorage.getItem(key + '.previous')
          if (previous !== null) {
            try {
              decode(previous)
            } catch {
              previous = null
            }
          }
          if (
            previous !== null ||
            confirm('정상 백업이 없습니다. 현재 데이터를 별도 보관하고 새로 시작할까요?')
          )
            recover(previous)
        } catch {
          alert('백업 실패 또는 다른 창의 변경으로 복구하지 않았습니다.')
        }
      }
      const input = root.querySelector('input')!
      input.onchange = async () => {
        try {
          const file = input.files?.[0]
          if (!file || file.size > 3000000) throw Error()
          const loaded = decode(await file.text())
          loaded.run = null
          if (confirm('현재 데이터를 백업하고 파일로 복구할까요?')) recover(JSON.stringify(loaded))
        } catch {
          alert('파일 또는 저장소 오류로 복구하지 않았습니다.')
        } finally {
          input.value = ''
        }
      }
    } catch {
      root.querySelector('button')!.textContent = '저장소 권한 확인 후 새로고침'
      root.querySelector('button')!.onclick = () => location.reload()
    }
    return
  }
  let stamp = JSON.stringify(d)
  let level = d?.difficulty || 'NORMAL'
  const store = (p: CampaignProgress) => {
    let current
    try {
      current = JSON.stringify(read())
    } catch {
      alert('저장본 읽기 오류 · 변경하지 않았습니다.')
      return false
    }
    if (current !== stamp) {
      alert('저장본이 다른 창에서 변경되었습니다. 새로고침하세요.')
      return false
    }
    if (!save(p)) {
      alert('저장에 실패했습니다. 브라우저 저장 권한과 여유 공간을 확인하세요.')
      return false
    }
    stamp = JSON.stringify(p)
    d = p
    return true
  }
  const launch = (p: CampaignProgress) => {
    p.difficulty = level
    p.run = null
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
    ...extra,
  ]
  let tab = 0
  const groups = [
    [0, 1, 2, 8],
    [9, 10, 11],
    [12, 13, 14, 15, 16],
    [3, 17, 18, 5, 19, 6, 7],
  ]
  const open = (i = -1) => {
    const links =
      '<button data-cmd="4">CHALLENGES</button>' +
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
          ' style="background-image:linear-gradient(90deg,#040c19f7,#09132677),url(./sector' +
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
          '기획 ' +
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
      '<h2>GRAVITY SHIFT</h2><p>중력의 반역자　/　2187</p><p>Three.js · cannon-es · Web Audio · TypeScript</p><p>절차식 모델과 게임 엔진 연출로 제작한 싱글 플레이 캠페인</p>' +
        (import.meta.env.PROD ? '<a href="./THIRD_PARTY_NOTICES.txt">오픈소스 고지</a>' : '') +
        '',
    ]
    root.innerHTML =
      '<div class="menu-copy"><small>ORBITAL ARCHIVE　 /　 2187　　 CH. ' +
      ((d?.open ?? 1) > 5 ? '02' : '01') +
      '</small><h1>GRAVITY <em>SHIFT</em></h1><p>중력의 반역자　　' +
      (i < 0 && tab === 0
        ? '<select id="difficulty" aria-label="캠페인 난이도">' +
          levels.map((x) => '<option ' + (x === level ? 'selected' : '') + '>' + x + '</option>').join('') +
          '</select>'
        : level) +
      '　 /　' +
      (d?.gp ?? 0) +
      ' GP　 /　 LV ' +
      (d?.growth.level ?? 1) +
      '</p></div>' +
      (i < 0
        ? '<div class="flight"><div class="tabs">' +
          ['STORY CAMPAIGN', 'BATTLE MODES', 'PROGRESSION', 'EXTRAS']
            .map(
              (name, k) =>
                '<button data-tab="' + k + '" aria-pressed="' + (k === tab) + '">' + name + '</button>',
            )
            .join('') +
          '</div><div class="commands">' +
          [groups[tab]]
            .map(
              (group) =>
                '<section class="command-list"><h3>' +
                ['STORY CAMPAIGN', 'BATTLE MODES', 'PROGRESSION', 'EXTRAS'][tab] +
                '</h3>' +
                group
                  .map(
                    (k) =>
                      '<button data-cmd="' +
                      k +
                      '" ' +
                      (k === 1 && (!d || d.finished) ? 'disabled' : '') +
                      '>' +
                      commands[k] +
                      (tr('ko|en') === 'ko'
                        ? '<span>' +
                          [
                            '새 게임',
                            '이어하기',
                            '스테이지 선택',
                            '실험실',
                            '도전',
                            '기록 보관소',
                            '설정',
                            '제작진',
                            '회차 플레이',
                            '보스 연전',
                            '무한 생존',
                            '특별 도전',
                            '강화실',
                            '스킬 트리',
                            '마스터 기술',
                            '전투 빌드',
                            '전투복',
                            '업적',
                            '개인 기록',
                            '조작법',
                          ][k] +
                          '</span>'
                        : '') +
                      (k === 1 && d && !d.finished
                        ? '<small> ' + stageName(d.cp.stage) + ' / ' + 'ABCDEFG'[d.cp.zone] + '</small>'
                        : k >= 8 && k <= 11 && !d?.campaignClear
                          ? '<small> ◇ ' + tr('최종 탈출 후|Finish campaign') + '</small>'
                          : '') +
                      '</button>',
                  )
                  .join('') +
                '</section>',
            )
            .join('') +
          '</div></div>' +
          supportLink() +
          '<div class="build-info">PC　 /　 V ' +
          version +
          '　　 ↑ ↓　 /　 ENTER　 /　 ESC</div>'
        : '<div class="sub-menu"><button id="back">← MENU</button><h2>' +
          commands[i] +
          '</h2>' +
          (pages[i] || '') +
          '</div>')
    root.scrollTop = 0
    root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(
      (b) =>
        (b.onclick = () => {
          tab = Number(b.dataset.tab)
          open()
          root.querySelector<HTMLButtonElement>('[data-tab][aria-pressed=true]')!.focus()
        }),
    )
    if (i === 19) root.querySelector('.sub-menu')!.insertAdjacentHTML('beforeend', guide())
    const panelData = d ?? fresh()
    if (i >= 8 || i === 6) dashboard(root, panelData, i, store, open)
    root.querySelectorAll<HTMLButtonElement>('[data-cmd]').forEach(
      (b) =>
        (b.onclick = () => {
          const k = Number(b.dataset.cmd)
          if (k === 0) {
            if (!d || confirm('성장과 기록을 유지하고 본편 체크포인트를 교체할까요?')) {
              const a = structuredClone(d ?? fresh())
              selectStage(a, 1)
              a.seen = []
              const mods = derive(a.growth)
              a.cp.hp = mods.hp
              a.cp.energy = mods.energy
              launch(a)
            }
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
          ) {
            const a = derive(p.growth)
            p.cp.hp = a.hp
            p.cp.energy = a.energy
            launch(p)
          }
        }),
    )
    const back = root.querySelector<HTMLButtonElement>('#back')
    if (back) back.onclick = () => open()
    const select = i === 6 || i < 0 ? root.querySelector('select') : null
    if (i === 6) {
      const host = document.createElement('div')
      root.querySelector('.sub-menu')!.append(host)
      preferences(host)
    }
    if (select)
      select.onchange = () => {
        level = select.value
        if (!d) panelData.difficulty = level
        if (d) {
          const next = structuredClone(d)
          next.difficulty = level
          if (store(next)) {
            panelData.difficulty = level
          } else {
            level = d.difficulty
            select.value = level
          }
        }
      }
  }
  open(location.hash === '#upgrade' ? 12 : -1)
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || (e.target instanceof HTMLSelectElement && e.key !== 'Escape')) return
    if (e.key === 'Escape') open()
    if (
      root.querySelector('.flight') &&
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
    ) {
      e.preventDefault()
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        tab = (tab + (e.key === 'ArrowLeft' ? 3 : 1)) % 4
        open()
      }
      const items = Array.from(root.querySelectorAll<HTMLElement>('[data-cmd]:enabled, .support-link'))
      const k = items.indexOf(document.activeElement as HTMLElement)
      items[k < 0 ? 0 : (k + (e.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length].focus()
    }
  })
}
