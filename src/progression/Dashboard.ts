import { hints } from '../input/Bindings'
import { checkpoint, decode, key, type CampaignProgress as Data } from '../campaign/CampaignSaveSystem'
import { balance } from '../mastery/CombatBalanceConfig'
import { keys } from '../campaign/StageConfig'
import {
  branches,
  colors,
  builds,
  skills,
  effect,
  costs,
  requires,
  locked,
  need,
  sum,
  derive,
  equip,
  respec,
  buy,
  suits,
  conditions,
  trophies,
} from './Profile'
import { names, goals, grades, start, clear, plusReady, type Mode } from './Modes'
import './progression.css'

export const extra = [
  'NEW GAME+',
  'BOSS RUSH',
  'ENDLESS SURVIVAL',
  'GRAVITY MASTER',
  'UPGRADE LAB',
  'SKILL TREE',
  'MASTER SKILLS',
  'COMBAT BUILDS',
  'CHARACTER CUSTOMIZATION',
  'ACHIEVEMENTS',
  'PERSONAL RECORDS',
  'HOW TO PLAY',
  'RESPEC',
  'UPGRADE HISTORY',
]
const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const btn = (act: string, title: string, off = false) =>
  '<button data-action="' + act + '" ' + (off ? 'disabled' : '') + '>' + title + '</button>'
const bar = (n: number, max: number) => '<progress value="' + n + '" max="' + max + '"></progress>'
const summary = (d: Data) => {
  const a = derive(d.growth)
  return (
    'HP ' +
    a.hp +
    '　ENERGY ' +
    a.energy +
    '　속도 ×' +
    a.speed.toFixed(2) +
    '　충돌 ×' +
    a.kinetic.toFixed(2) +
    '　회복 ×' +
    a.regen.toFixed(2) +
    '　비용 ×' +
    a.cost.toFixed(2) +
    '　궤도 ' +
    a.slots +
    '　궁극기 ×' +
    a.ultimate.toFixed(2)
  )
}
export function dashboard(
  root: HTMLElement,
  d: Data,
  page: number,
  save: (data: Data) => boolean,
  open: (i: number) => void,
) {
  const p = d.growth
  let selected = 0
  const pane = document.createElement('section')
  pane.className = 'dashboard'
  root.querySelector('.sub-menu')!.append(pane)
  function draw() {
    const l = p.level,
      t = trophies(d),
      net = sum(p.paid),
      fee = p.resets ? 500 : 0
    let html = ''
    if (page >= 12 && page !== 17 && page !== 18) {
      html =
        '<nav>' +
        [12, 13, 14, 15, 19, 20, 21]
          .map((k) => btn('page' + k, k === 12 ? 'PLAYER STATS' : extra[k - 8], k === page))
          .join('') +
        '</nav><p>LV ' +
        l +
        '　' +
        (l === 30 ? 'MAX' : p.xp + ' / ' + need(l) + ' XP　' + bar(p.xp, need(l))) +
        '　' +
        d.gp +
        ' GP</p>'
    }
    if (page === 8)
      html = plusReady(d)
        ? '<p>일반 진행 유지 · 전체 능력 · 강화 부대와 중력 폭풍 · NG+' +
          (p.cycles + 1) +
          '</p>' +
          btn('plus', d.ng && !d.ng.finished ? '이어하기　STAGE ' + d.ng.cp.stage : '새 회차 시작')
        : '◇ LOCKED　본편 10개 스테이지와 정식 엔딩을 완료하세요.'
    if (page >= 9 && page <= 11) {
      const mode = (['rush', 'endless', 'master'] as Mode[])[page - 9]
      html =
        (clear(d) ? '' : '<p>◇ LOCKED　GRAVITY CORE 격파 후 최종 탈출을 완료하세요.</p>') +
        '<p>' +
        [
          '다섯 보스 연속 격파 · 준비 중 회복 · CLASSIC은 기본 능력치 · NIGHTMARE는 회복 제한',
          '10웨이브마다 보스 · 3웨이브마다 임시 강화 선택 · 패배 시 정산',
          '첫 등급은 하위 보상 포함 · 100 / 200 / 300 / 500 / 800 GP · 반복은 등급당 20 GP',
        ][page - 9] +
        '</p><div class="stage-grid">' +
        names[mode]
          .map((name, i) =>
            btn(
              mode + i,
              name +
                '<small>' +
                (mode === 'master' ? '<br>' + goals[i] + '　' + grades[p.grades[i]] : '　→') +
                '<br>' +
                d.difficulty +
                ' · ' +
                (mode === 'rush' && i === 1 ? 'BASE' : 'TRAINED') +
                Object.entries(p.best)
                  .filter(([id]) => id.startsWith(mode + ' / ' + name + ' / ' + d.difficulty + ' / '))
                  .map(
                    ([, v]) =>
                      '<br>BEST　' +
                      (mode === 'endless' ? v.wave + ' WAVE' : v.time.toFixed(1) + 's') +
                      ' · ' +
                      v.score +
                      ' PTS',
                  )
                  .join('') +
                '</small>',
              !clear(d),
            ),
          )
          .join('') +
        '</div>'
    }
    if (page === 12)
      html +=
        '<h3>' +
        suits[p.skin] +
        '</h3><p>' +
        summary(d) +
        '</p><p>누적 획득 ' +
        p.earned +
        ' GP　사용 ' +
        p.spent +
        '　환급 ' +
        p.refunds +
        '</p>' +
        branches
          .map(
            (x, i) =>
              '<p style="color:' +
              colors[i] +
              '">' +
              x +
              '　' +
              bar(sum(p.ranks.slice(i * 5, i * 5 + 5)), 13) +
              '　' +
              sum(p.ranks.slice(i * 5, i * 5 + 5)) +
              '/13</p>',
          )
          .join('')
    if (page === 13) {
      const i = selected,
        j = Math.floor(i / 5),
        n = p.ranks[i],
        tier = i % 5,
        cost = costs[tier][n],
        reason = locked(d, i)
      const preview = structuredClone(d)
      if (cost) preview.growth.ranks[i]++
      html +=
        '<div class="branches">' +
        branches
          .map((name, b) =>
            btn(
              'node' + b * 5,
              '<span style="color:' +
                colors[b] +
                '">' +
                (j === b ? '◆ ' : '◇ ') +
                name +
                ' · ' +
                p.ranks.slice(b * 5, b * 5 + 5).reduce((a, v) => a + v, 0) +
                '/13</span>',
            ),
          )
          .join('') +
        '</div><div class="tree" style="--accent:' +
        colors[j] +
        '"><div>' +
        skills
          .slice(j * 5, j * 5 + 5)
          .map((name, k) => {
            const id = j * 5 + k,
              rank = p.ranks[id]
            return btn(
              'node' + id,
              '<span class="' +
                (rank ? 'trained' : '') +
                '">' +
                (id === i ? '› ' : '') +
                ['◈', '⬡', '△', '✧', '★'][k] +
                '　' +
                name +
                '<br><small>' +
                rank +
                ' / ' +
                costs[k].length +
                '　' +
                (locked(d, id) || '구매 가능') +
                '</small></span>',
            )
          })
          .join('') +
        '</div><article><small>' +
        builds[j] +
        '　 /　' +
        (tier === 4 ? 'MASTER' : 'TIER ' + (tier + 1)) +
        '</small><h2>' +
        skills[i] +
        '</h2><p>현재　' +
        effect(i, n) +
        '</p><p>다음　' +
        (cost ? effect(i, n + 1) : 'MAX') +
        '</p><p>선행　' +
        (tier === 4 ? '일반 기술 4종 MAX' : tier ? skills[i - 1] + ' LV 1' : '기본') +
        '　' +
        (requires[i] || '') +
        '</p>' +
        btn('buy', cost ? cost + ' GP · ' + (reason || '강화') : 'MAX', !!reason) +
        '<p>' +
        summary(d) +
        '</p>' +
        (cost ? '<small>→ ' + summary(preview) + '</small>' : '') +
        '</article></div>'
    }
    if (page === 14 || page === 15)
      html +=
        '<p>일반 강화는 항상 적용됩니다. 마스터 ' +
        p.masters.length +
        ' / 2　' +
        p.masters.map((i) => skills[i]).join(' · ') +
        '</p>' +
        builds
          .map((name, j) => {
            const id = j * 5 + 4
            return (
              '<p>' +
              btn(
                'masterEquip' + id,
                (p.masters.includes(id) ? '◆ 해제　' : p.ranks[id] ? '◇ 장착　' : '잠김　') + skills[id],
                !p.ranks[id] || (!p.masters.includes(id) && p.masters.length >= 2),
              ) +
              '　' +
              name +
              '　' +
              effect(id, 1) +
              '</p>'
            )
          })
          .join('') +
        p.presets
          .map(
            (a, i) =>
              '<p>' +
              btn('save' + i, 'PRESET 0' + (i + 1) + ' 저장') +
              btn('load' + i, '적용') +
              '　' +
              (a.map((n) => skills[n]).join(' + ') || '비어 있음') +
              '</p>',
          )
          .join('')
    if (page === 16)
      html +=
        '<div class="stage-grid">' +
        suits
          .map((name, i) =>
            btn(
              'suit' + i,
              '<span style="color:' +
                ['cyan', 'salmon', 'violet', 'lightblue', 'mediumpurple', 'gold'][i] +
                '">◉</span>　' +
                name +
                '<br><small>' +
                (p.skin === i ? '장착 중' : p.skins.includes(i) ? '선택' : conditions[i]) +
                '</small>',
              !p.skins.includes(i),
            ),
          )
          .join('') +
        '</div>'
    if (page === 17)
      html =
        '<p>' +
        p.trophies.length +
        ' / ' +
        t.length +
        '　' +
        bar(p.trophies.length, t.length) +
        '　각 25 GP · 20 XP</p><div class="stage-grid">' +
        t
          .map(
            ([name, desc, v, max]) =>
              '<article><strong>' +
              (p.trophies.includes(name) ? '★ ' : '◇ ') +
              name +
              '</strong><br>' +
              desc +
              '　' +
              Math.floor(v || 0) +
              ' / ' +
              max +
              '　' +
              bar(p.trophies.includes(name) ? max : v || 0, max) +
              '</article>',
          )
          .join('') +
        '</div>'
    if (page === 18)
      html =
        '<p>LOCAL　 /　 NG+ ' +
        p.cycles +
        '　로그 ' +
        d.logs.length +
        '/20　업적 ' +
        p.trophies.length +
        '/' +
        t.length +
        '　도전 ' +
        p.grades.filter(Boolean).length +
        '/10</p>' +
        Object.entries(p.stats)
          .map(([k, v]) => esc(k) + ' ' + Math.floor(v))
          .join('　') +
        Object.entries(p.best)
          .map(
            ([k, v]) =>
              '<p><small>' +
              esc(k) +
              '</small>　' +
              v.time.toFixed(2) +
              '초　' +
              v.score +
              ' PTS　' +
              (k.startsWith('master') ? grades[v.grade] : balance.ranks[v.grade]) +
              '　W ' +
              v.wave +
              '　충돌 ' +
              v.impact +
              '　콤보 ' +
              v.combo +
              '　' +
              v.splits.map((t) => t.toFixed(1) + 's').join(' / ') +
              '</p>',
          )
          .join('') +
        Object.entries(d.bossRecords)
          .map(([k, v]) => '<p>' + esc(k) + '　' + v.kills + '회　' + v.fastest.toFixed(2) + '초</p>')
          .join('') +
        btn('page2', '스테이지 기록')
    if (page === 19)
      html += Object.entries(keys)
        .map(
          ([k, v]) =>
            '<p>' +
            k.toUpperCase() +
            '　' +
            hints(v) +
            '　' +
            (d.powers.some((x) => x === k) ? '✓' : '본편 해금 필요') +
            '</p>',
        )
        .join('')
    if (page === 20)
      html +=
        '<p>환급 ' +
        net +
        ' GP　수수료 ' +
        fee +
        ' GP　예상 잔액 ' +
        (d.gp + net - fee) +
        ' GP</p>' +
        btn('reset', '전체 강화 초기화', !net || net + d.gp < fee)
    if (page === 21)
      html += p.ledger
        .map((v) => '<p>#' + v.id + '　' + esc(v.event) + '　' + v.gp + ' GP　' + v.xp + ' XP</p>')
        .join('')
    if (page === 6)
      html =
        '<h3>SAVE DATA</h3>' +
        btn('export', '내보내기') +
        '<label>가져오기 <input type="file" accept=".json"></label>'
    pane.innerHTML = html
  }
  draw()
  pane.onclick = (e) => {
    const action = (e.target as Element).closest('button')?.dataset.action
    if (!action) return
    const cmd = action.replace(/\d+$/, ''),
      id = Number(action.slice(cmd.length)),
      a = structuredClone(d),
      q = a.growth
    if (cmd === 'page') return open(id)
    if (cmd === 'node') {
      selected = id
      draw()
      return
    }
    if (cmd === 'export') {
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: 'application/json' }))
      link.download = 'gravity-shift-v4.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 500)
      return
    }
    if (cmd === 'plus' && plusReady(a)) {
      if (!a.ng || a.ng.finished) {
        const mods = derive(q)
        a.ng = {
          cp: { ...checkpoint(), hp: mods.hp, energy: mods.energy },
          seen: [],
          open: 1,
          finished: false,
        }
      }
      a.run = null
      if (save(a)) location.assign('?map=plus')
      return
    }
    if (['rush', 'endless', 'master'].includes(cmd) && clear(a)) {
      a.run = start(cmd as Mode, id)
      if (save(a)) location.assign('?map=run&ticket=' + a.run.token)
      return
    }
    if (cmd === 'buy') {
      if (!buy(a, selected)) return
    } else if (cmd === 'masterEquip') {
      if (!equip(q, q.masters.includes(id) ? q.masters.filter((x) => x !== id) : [...q.masters, id])) return
    } else if (cmd === 'save') q.presets[id] = [...q.masters]
    else if (cmd === 'load') {
      if (!equip(q, q.presets[id])) return
    } else if (cmd === 'suit' && q.skins.includes(id)) q.skin = id
    else if (cmd === 'reset') {
      if (!confirm('모든 강화와 프리셋을 초기화할까요?') || !respec(a)) return
    } else return
    if (!save(a)) return
    Object.assign(p, q)
    d.gp = a.gp
    root.querySelector('.menu-copy p')!.textContent =
      d.difficulty + '　 /　 LV ' + p.level + '　 /　 ' + d.gp + ' GP'
    draw()
    if (q.trophies.length > 0 && cmd === 'buy')
      pane.insertAdjacentHTML(
        'afterbegin',
        '<small>✓ ' + skills[selected] + ' LV ' + q.ranks[selected] + '</small>',
      )
  }
  const input = pane.querySelector('input')
  if (input)
    input.onchange = async () => {
      try {
        const f = input.files?.[0]
        if (!f || f.size > 3000000) throw Error()
        const a = decode(await f.text())
        a.run = null
        if (!confirm('기존 저장본을 백업하고 교체할까요?')) return
        localStorage.setItem(key + '.backup.' + Date.now(), JSON.stringify(d))
        if (save(a)) location.reload()
      } catch {
        alert('가져올 수 없는 저장본입니다. 기존 데이터는 보존됩니다.')
      }
    }
}
