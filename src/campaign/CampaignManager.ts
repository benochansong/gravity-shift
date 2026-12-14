import { settings as ux, hints as mapped, keyName } from '../input/Bindings'
import { guide } from '../ui/Preferences'
import { Session } from '../progression/Session'
import { Arena } from '../progression/Arena'
import { merge } from '../progression/Modes'
import { log, check, derive } from '../progression/Profile'
import { Vector3 } from 'three'
import type { Game } from '../core/Game'
import { config } from '../config/GameConfig'
import { balance } from '../mastery/CombatBalanceConfig'
import { EncounterManager, ObjectiveManager, HazardManager, type BossPort } from './Objectives'
import { checkpoint, optional, result, save, read, type Stats } from './CampaignSaveSystem'
import type { StageLoader } from './StageLoader'
import { keys, logTypes, type Power } from './StageConfig'
import { settings, stageName } from './StageRegistry'
const el = (id: string) => {
  const node = document.createElement('div')
  node.id = id
  document.body.append(node)
  return node
}
const byId = (id: string) => document.getElementById(id)!
const required: Record<string, Power> = {
  ShiftLeft: 'dash',
  Pull: 'pull',
  Attack: 'push',
  KeyE: 'local',
  KeyC: 'shield',
  KeyX: 'collapse',
  KeyZ: 'zero',
  KeyF: 'hole',
}
export class CampaignManager {
  session: Session
  mode?: Arena
  objective: ObjectiveManager
  hazard: HazardManager
  mission = el('mission')
  compass = el('waypoint')
  radio = el('radio')
  cinema = el('cinema')
  panel = el('outcome')
  warning = el('save-warning')
  performed = new Set<Power>()
  get lesson() {
    if (this.g.cycle || !ux.training || this.objective.skip || this.s.stage.id !== 1) return ''
    const { zone } = this.s.cp
    const steps: Power[] = zone === 1 ? ['push', 'pull', 'throw'] : zone === 3 ? ['dash', 'wave'] : []
    const next = steps.find((k) => !this.performed.has(k))
    if (next) return mapped(keys[next]) + '  ·  H 생략'
    if (zone === 3 && !this.performed.has('throw')) return mapped('Q 전환 → 우클릭 → 잡고 좌클릭')
    return ''
  }
  private hintStep = 0
  looked = false
  time = 0
  lastShift = -5
  private manual = false
  private sequence: string[] = []
  private elapsed = 0
  private callback?: () => void
  private stopped = false
  private message = ''
  private until = 0
  get playing() {
    return !!this.sequence.length
  }
  get opening() {
    return (
      this.playing &&
      this.s.stage.id === 1 &&
      !this.s.cp.zone &&
      !this.over &&
      this.objective.current !== 'exit'
    )
  }
  get ending() {
    return this.playing && this.s.stage.id === 10 && !!this.s.zone.timer && this.objective.current === 'exit'
  }
  get interval() {
    return this.opening
      ? 48 / this.sequence.length
      : this.ending
        ? 63 / this.sequence.length
        : this.g.boss
          ? 15 / this.sequence.length
          : 2.65
  }
  get progress() {
    return this.playing ? Math.min(1, this.elapsed / (this.sequence.length * this.interval)) : 0
  }
  private notice = 0
  private over = false
  private stamp = ''
  private loaded = 0
  private redraw = 0
  private lastHint = -20
  private spoken = -1
  get frozen() {
    return !!this.sequence.length || this.stopped || !!this.mode?.paused
  }
  get loadTime() {
    return this.loaded
  }
  has(p: Power) {
    return this.s.cp.powers.includes(p)
  }
  constructor(
    public g: Game,
    public s: StageLoader,
    boss?: BossPort,
  ) {
    const { cp, stage, data, zone } = s
    this.cinema.hidden = true
    document.body.classList.add('story')
    this.stamp = JSON.stringify(g.disk)
    this.session = new Session(this, g)
    this.objective = new ObjectiveManager(g, s, new EncounterManager(g, s, boss))
    this.objective.skip = !!g.cycle || !ux.training
    this.hazard = new HazardManager(g, s)
    document.querySelector('header small')!.textContent = stageName(stage.id) + '  /  ' + stage.name
    byId('difficulty').parentElement!.hidden = true
    byId('reset').textContent = '체크포인트 재시작'
    byId('training').hidden = true
    byId('reset').insertAdjacentHTML(
      'beforebegin',
      '<p>본편　 /　 H 훈련 생략 · L 콘솔 작동 · Backspace 물체 복구<br>R 체크포인트 · Tab 기술 정보 · Space 연출 생략</p>',
    )
    // The next sector uses the same application bundle. Only its configuration is kept resident.
    g.view.camera.far = 190
    g.view.camera.updateProjectionMatrix()
    for (const k of settings) {
      const node = byId(k) as HTMLInputElement | HTMLSelectElement
      if (!node) continue
      const check = node instanceof HTMLInputElement && node.type === 'checkbox'
      if (data.settings[k] != null) {
        if (check) node.checked = !!data.settings[k]
        else node.value = String(data.settings[k])
        node.dispatchEvent(new Event('input'))
        node.dispatchEvent(new Event('change'))
      }
      node.addEventListener('change', () => {
        data.settings[k] = check ? node.checked : node.value
        this.persist()
      })
    }
    g.physics.gravity.set(cp.gravity)
    g.hud.direction()
    g.player.spawn.set(...(cp.position as [number, number, number]))
    g.player.reset()
    g.view.heading.fromArray(cp.heading)
    if (g.boss) g.view.look(0, -(0.045 + Math.atan2(g.boss.model.altitude - 1.5, 26)) / g.view.sensitivity)
    g.enemies!.damage.health = Math.min(cp.hp, g.upgrades.hp)
    g.battle!.energy.value = Math.min(cp.energy, g.upgrades.energy)
    g.advanced!.gauge.value = zone.learn?.includes('collapse') ? 100 : cp.gauge
    data.powers = [...new Set([...data.powers, ...cp.powers])]
    for (const log of s.logs) log.visible = !g.trial && !data.logs.includes(this.logIndex)
    if (g.trial) {
      this.start()
      this.mode = new Arena(this, g, g.trial)
      this.loaded = performance.now()
      return
    }
    const key = stage.id + '-' + cp.zone + (zone.elite ? '-boss' : '')
    const learned = zone.learn?.map((p) => keys[p]).join('　')
    const lines = [
      ...(!cp.zone ? [stage.story, ...stage.opening] : []),
      this.radioLine,
      ...(g.boss ? [g.boss.spec.id, g.boss.spec.tip] : []),
      ...(zone.elite === 'GRAVITY CORE'
        ? ['GRAVITY IS ORDER.', 'FREEDOM IS CHAOS.', 'YOU ARE THE FINAL ANOMALY.']
        : []),
      ...(learned ? ['능력 개방　 /　 ' + learned] : []),
    ]
    const open = () => {
      data.seen.push(key)
      this.persist()
      this.start()
    }
    if (
      g.cycle ||
      (g.boss?.lab && !new URLSearchParams(location.search).has('intro')) ||
      data.seen.includes(key)
    )
      this.start()
    else
      this.cut(
        stage.id === 1 && !cp.zone
          ? [
              'THE AGE OF GRAVITY　 /　 2187년, 도시는 하늘로 떠올랐다.',
              'ABSOLUTE CONTROL　 /　 모든 중력을 통제하는 하나의 코어.',
              'THE EXPERIMENT　 /　 ' + stage.story,
              'THE ANOMALY　 /　 실험실의 중력이 역전됐다.',
              'THE AWAKENING　 /　 ' + this.radioLine,
              'GRAVITY SHIFT',
            ]
          : lines,
        open,
      )
    this.loaded = performance.now()
  }
  private get radioLine() {
    return this.s.zone.radio.replace('{foes}', String(this.objective.encounter.total))
  }
  private start() {
    this.s.capsule.visible = false
    try {
      const notice = sessionStorage.getItem('gravity.notice')
      if (notice) {
        sessionStorage.removeItem('gravity.notice')
        this.session.notify(notice)
      }
    } catch {}
    this.g.advanced!.effects.flash(new Vector3(0, 2, 20), 0x63ffed, 3)
    this.tell(this.g.boss?.spec.tip ?? this.radioLine, 8)
  }
  get logIndex() {
    return (this.s.stage.id - 1) * 2 + Number(this.s.cp.zone === 2)
  }
  persist() {
    if (this.g.map === 'boss') return true
    try {
      const disk = read()
      if (JSON.stringify(disk) !== this.stamp) {
        this.warning.textContent = '다른 창에서 저장본이 변경되었습니다. 새로고침해 주세요.'
        return false
      }
      if (this.session.tainted) return false
      const next = merge(disk!, this.s.data, this.g.map)
      if (!save(next)) throw Error()
      this.stamp = JSON.stringify(next)
      this.warning.textContent = ''
      this.notice = this.time + 3
      return true
    } catch {
      this.warning.textContent = '저장 실패 · 브라우저 권한과 남은 공간을 확인하세요.'
      return false
    }
  }
  private tell(t: string, n = 4) {
    this.message = t
    this.until = this.time + n
  }
  private cut(lines: string[], next: () => void) {
    this.sequence = lines
    this.elapsed = 0
    this.callback = next
    this.spoken = -1
    this.g.input.clear()
    this.g.combat!.cancel()
    this.g.fields!.cancel()
    this.cinema.hidden = false
    this.g.sound.tone(65, 220, 0.11, 0.7)
  }
  skip() {
    if (!this.sequence.length) return
    this.sequence = []
    this.g.player.model.visible = true
    this.cinema.hidden = true
    const fn = this.callback
    this.callback = undefined
    this.g.input.clear()
    this.g.boss?.restorePreview()
    this.g.view.update(this.g.player.model, this.g.physics.collisions, 1)
    fn?.()
  }
  action(code: string) {
    if (this.mode?.paused) return true
    if (code === 'Backspace' && this.mode?.recover()) return true
    if (this.stopped) {
      if (code === 'KeyR' && !this.over) this.retry()
      return true
    }
    if (this.sequence.length && ['Space', 'Enter', 'Escape'].includes(code)) {
      this.skip()
      return true
    }
    if (['KeyP', 'KeyM'].includes(code)) return false
    if (this.frozen || this.g.boss?.run) return true
    if (code === 'KeyR') {
      this.retry()
      return true
    }
    if (code === 'KeyH') {
      this.objective.skip = true
      return true
    }
    if (code === 'KeyL') {
      this.objective.interacted = true
      return true
    }
    if (
      ((code === 'KeyY' && this.g.input.modifier !== 'KeyY') || code === 'Backspace') &&
      this.s.cores.size
    ) {
      this.g.fields!.clearPlayerFields()
      this.objective.reset()
      this.tell('퍼즐 물체 복구')
      return true
    }
    if (
      [
        'KeyJ',
        'KeyG',
        'KeyU',
        'KeyI',
        'KeyN',
        'Delete',
        'Backspace',
        'PageUp',
        'PageDown',
        'Minus',
        'Equal',
      ].includes(code) ||
      code === 'KeyK'
    )
      return true
    if (required[code] && !this.has(required[code])) {
      this.tell('아직 해금되지 않은 능력입니다.', 1.5)
      return true
    }
    if (code === 'KeyQ') {
      const old = this.g.physics.gravity.index
      this.g.shift(this.g.physics.collisions.aim(this.g.view.camera))
      if (old !== this.g.physics.gravity.index) this.objective.aimed = true
      return true
    }
    return false
  }
  automatic(index: number) {
    this.manual = true
    this.g.shift(index)
    this.manual = false
  }
  shifted(index: number) {
    if (!this.manual) {
      this.lastShift = this.time
      this.objective.directions.add(index)
    }
  }
  before() {
    if (this.sequence.length) {
      this.elapsed += config.step
      if (this.g.input.consumeJump() || this.elapsed >= this.sequence.length * this.interval) this.skip()
      return true
    }
    if (this.stopped || this.mode?.paused) return true
    if (this.s.zone.name === 'OUTER SPACE WALK' && this.s.ambient[0])
      this.s.ambient[0].active = this.g.physics.gravity.index !== 2
    this.time += config.step
    this.session.tick()
    if (this.mode) return this.mode.before()
    if (this.g.cycle && this.s.zone.foes && !this.g.boss) {
      const t = this.time % (27 - this.g.cycle * 2)
      if (t > 10 && t < 12) this.tell('⚠ NG+ · 중력 반전', 1)
      if (t >= 12 && t < 12 + config.step) this.automatic(this.g.physics.gravity.index ^ 1)
    }
    this.objective.prepare()
    if (this.hazard.tick(this.time, this.lastShift)) {
      this.fail('탈출 시간 초과')
      return true
    }
    const e = this.objective.encounter
    e.tick()
    this.g.boss?.tick()
    if (this.g.boss?.run) this.g.input.clear()
    if (e.intro) {
      this.tell(e.intro, 4)
      e.intro = ''
      if (!e.boss) this.persist()
    }
    if (ux.hints && this.time - Math.max(0, this.lastHint) > ux.interval && this.time > this.until) {
      const k = this.objective.current
      const hints: Partial<Record<typeof k, string>> = {
        wall: '왼쪽 벽에 착지하세요. 기둥에 막히면 1로 내려와 뒤쪽으로 돌아가세요.',
        rise: '2로 상승하면서 바로 전진하세요. 천장 가로대 전에 상승 표식을 통과하세요.',
        drop: '회랑 사이 빈 곳에서 1로 내려가세요. 잔해는 옆으로 피하거나 뛰어넘으세요.',
        roof: '2로 천장에 착지하고 마름모 안으로 이동하세요.',
        carry: '금속구는 5초 동안만 잡힙니다. 가까이 다가가 다시 당기세요.',
        field: '바닥 가까이 조준해 오른쪽 방향장을 만드세요. Backspace로 물체를 복구합니다.',
        press: '구체 바로 아래 바닥에 조준하세요. E를 1초 이상 눌렀다 놓으세요.',
        zero: '표식 6m 앞에서 휠로 거리를 맞춰 Z를 놓고 Space로 상승하세요.',
        drift: 'Space로 올라가세요. 중력이 있으면 Z로 무중력장을 만드세요.',
        tower: '천장으로 오른 후 표식 위에서 1을 누르세요.',
        fight:
          this.g.boss?.spec.tip ?? '전환과 투척을 섞어 에너지를 벌고, 적이 떨어뜨린 초록 셀로 회복하세요.',
      }
      this.hintStep = Math.min(3, this.hintStep + 1)
      this.tell(
        this.hintStep === 1
          ? '주변을 살펴보고 ◇ 표식과 거리를 확인하세요'
          : this.hintStep === 2
            ? (hints[k] ?? this.objective.label)
            : '◇ ' +
              this.objective.label +
              ' · ' +
              Math.ceil(this.objective.position().distanceTo(this.g.player.body.position)) +
              ' m',
        5,
      )
      this.lastHint = this.time
    }
    return false
  }
  after() {
    if (this.mode) return this.mode.after()
    const { g, s } = this
    if (g.boss?.run) {
      if (this.objective.encounter.defeated && !this.over) {
        this.objective.completed.add('fight')
        this.transition()
      }
      return
    }
    if (g.enemies!.damage.health <= 0) {
      this.fail('생체 신호 소실')
      return
    }
    if (!this.has('collapse')) g.advanced!.gauge.value = 0
    for (const log of s.logs)
      if (log.visible) {
        log.rotation.y += config.step * 1.2
        if (log.position.distanceTo(g.player.body.position) < 2.8) {
          log.visible = false
          if (!s.data.logs.includes(this.logIndex)) s.data.logs.push(this.logIndex)
          this.tell(
            logTypes[(s.stage.id - 1 + (this.logIndex % 2)) % 5] + '　' + s.stage.logs[this.logIndex % 2],
            8,
          )
          this.persist()
        }
      }
    const prior = this.objective.current
    const exiting = this.objective.tick()
    s.late?.track(g, this.objective, this.time, this.hazard.left)
    if (exiting) {
      this.transition()
      return
    }
    if (prior !== this.objective.current) {
      this.lastHint = this.time
      this.hintStep = 0
    }
    if (prior !== this.objective.current && ['switch', 'data', 'glass', 'uplink'].includes(prior)) {
      const p = new Vector3(...s.points[prior]!)
      g.advanced!.effects.flash(p, 0x64ffce, 5)
      this.tell(prior === 'data' ? 'GRAVITY CORE 좌표 확인 · 지구 중력망 접근 감지' : '회로 차단 · 통로 확보')
    }
  }
  stats(): Stats {
    const { g, s } = this,
      m = g.enemies!,
      c = g.battle!,
      t = s.cp.stats
    return {
      impact: Math.max(t.impact, g.battle!.stats.impact),
      ultimate: t.ultimate + g.battle!.stats.ultimate,
      seconds: t.seconds + this.time,
      score: t.score + m.score,
      kills: t.kills + m.kills,
      combo: Math.max(t.combo, c.combo.max),
      style: Math.max(t.style, c.combo.best),
      taken: t.taken + m.damage.taken,
      blocks: t.blocks + c.stats.blocks,
      dodges: t.dodges + c.stats.dodges,
      environment: t.environment + g.destruction!.combat.score,
      clean:
        t.clean || ((!!s.zone.foes || !!g.boss) && this.objective.encounter.clear && m.damage.taken === 0),
    }
  }
  close() {
    this.stopped = true
    this.g.input.clear()
    this.g.combat!.cancel()
    this.g.advanced!.stop()
    this.g.sound.silence()
    if (document.pointerLockElement) document.exitPointerLock()
  }
  retry() {
    if (this.mode) return this.mode.retry()
    if (!this.over) {
      this.close()
      if (this.s.late) {
        this.s.cp.retries++
        this.persist()
      }
      location.reload()
    }
  }
  fail(reason: string) {
    if (reason === '귀환 신호 감지' && this.mode?.recover()) return
    if (this.mode) return this.mode.finish(false, reason)
    this.close()
    this.panel.innerHTML =
      '<small>CHECKPOINT　 /　 ' +
      this.s.zone.name +
      '</small><h2>' +
      reason +
      '</h2><p>' +
      stageName(this.s.stage.id) +
      '　' +
      mapped(this.objective.label) +
      '</p><button>R　체크포인트로 복귀</button><button id="help-fail">설정 · 난이도</button><a href="./">메인 메뉴</a><details><summary>HOW TO PLAY</summary>' +
      guide() +
      '</details>'
    byId('help-fail').onclick = () => this.g.pause(true, true)
    this.panel.querySelector('button')!.onclick = () => this.retry()
  }
  private transition() {
    const { g, s } = this,
      { cp, zone, stage, data } = s,
      t = this.stats()
    if (g.boss) {
      this.over = true
      g.boss.settle()
    }
    if (s.late) {
      cp.side = s.late.side
      cp.advanced += g.battle!.combo.unique.size
    }
    const next = cp.zone + 1
    if (next < stage.zones.length) {
      this.session.settle()
      const a = derive(data.growth)
      const n = checkpoint(stage.id, next)
      n.stats = t
      n.side = cp.side
      n.advanced = cp.advanced
      n.replay = cp.replay
      if (n.replay) n.powers = [...new Set([...data.powers, ...n.powers])]
      n.completed = [...cp.completed, ...zone.goals.map((k) => cp.zone + '-' + k)]
      n.broken = [...cp.broken, ...g.city!.nodes.filter((o) => o.removed).map((o) => cp.zone + '-' + o.id)]
      n.devices = n.completed.filter((x) =>
        /switch|field|press|zero|data|uplink|network|Seal|portal|links|jammer/.test(x),
      )
      n.hp = Math.min(a.hp, Math.max(75, g.enemies!.damage.health + 30))
      n.energy = Math.min(a.energy, Math.max(70, g.battle!.energy.value + 30))
      n.gauge = g.advanced!.gauge.value
      if (stage.zones[next].elite) {
        n.hp = a.hp
        n.energy = a.energy
      }
      n.formal = stage.id === 10 && !!g.boss?.reward
      data.cp = n
      this.close()
      this.commit(() => {
        if (g.boss) this.bossReport()
        else {
          this.session.report(true)
          location.replace('?map=' + g.map)
        }
      })
    } else
      this.cut(stage.ending, () => {
        this.close()
        this.over = true
        if (stage.id === 10 && this.elapsed >= 63) data.endingSeen = true
        cp.completed.push(...zone.goals.map((k) => cp.zone + '-' + k))
        this.session.settle()
        const r = result(data, t)
        if (g.cycle) {
          if (data.finished) data.growth.cycles++
          log(data, 'NG+ ' + g.cycle, 150 * g.cycle + (t.combo >= 15 + g.cycle * 2 ? 150 : 0), 200)
          check(data)
        }
        const key =
          (g.cycle ? 'NG+' + (g.disk!.growth.cycles + 1) : 'STORY') +
          ' / ' +
          stage.id +
          ' / ' +
          data.difficulty +
          ' / ' +
          (data.growth.ranks.some(Boolean) ? 'TRAINED' : 'BASE')
        const p = data.growth,
          old = p.best[key]
        p.best[key] = {
          time: Math.min(t.seconds, old?.time ?? Infinity),
          score: Math.max(r.score, old?.score ?? 0),
          grade: Math.max(balance.ranks.indexOf(r.grade), old?.grade ?? 0),
          wave: 0,
          combo: Math.max(t.combo, old?.combo ?? 0),
          impact: Math.max(t.impact, old?.impact ?? 0),
          splits: [],
        }
        this.commit(() => this.report(r, t))
      })
  }
  private commit(next: () => void) {
    if (this.persist()) {
      next()
      return
    }
    this.panel.innerHTML = '<h2>진행 저장 실패</h2><button>저장 다시 시도</button><a href="./">메뉴로</a>'
    this.panel.querySelector('button')!.onclick = () => this.commit(next)
  }
  private bossReport() {
    const b = this.g.boss!,
      r = b.run!,
      pay = b.reward
    this.panel.innerHTML =
      '<small>BOSS DEFEATED　 /　' +
      (b.lab ? 'LAB' : this.s.data.difficulty) +
      '</small><h2>' +
      b.spec.id +
      '</h2><strong>' +
      r.seconds.toFixed(1) +
      '초　+' +
      (pay?.gp ?? 0) +
      ' GP</strong><p>' +
      (pay
        ? (pay.first ? '최초 격파' : '반복 격파') + (pay.record ? ' · PERSONAL BEST' : '')
        : '연습 · 저장 안 함') +
      '</p><p>피해 ' +
      r.taken +
      '　최대 ' +
      r.combo +
      ' HIT　스타일 ' +
      balance.ranks[r.style] +
      '　부위 파괴 ' +
      r.broken +
      '/' +
      b.possible +
      '</p><p>완벽 회피 ' +
      r.dodges +
      '　방어 ' +
      r.blocks +
      '　궁극기 ' +
      r.ultimate +
      '</p>' +
      (b.lab
        ? '<button>다시 실험</button>'
        : '<a id="boss-next" href="?map=' + this.g.map + '">탈출 시작 →</a>') +
      this.session.report() +
      '<a href="./#upgrade">강화실</a><a href="./">메인 메뉴</a>'
    if (b.lab) this.panel.querySelector('button')!.onclick = () => location.reload()
  }
  private report(r: ReturnType<typeof result>, t: Stats) {
    const d = this.s.data,
      last = d.finished,
      a = d.totals
    this.panel.innerHTML =
      '<small>' +
      stageName(this.s.stage.id) +
      ' CLEAR　 /　' +
      (r.record ? 'NEW RECORD' : 'REPLAY') +
      '</small><h2>' +
      (last
        ? d.campaignClear
          ? 'GRAVITY SHIFT · CAMPAIGN COMPLETE'
          : 'CHAPTER II COMPLETE · ENDING PREVIEW'
        : this.s.stage.id === 5
          ? 'CHAPTER I COMPLETE'
          : this.s.stage.name) +
      '</h2><strong>' +
      r.grade +
      '　' +
      r.score +
      ' PTS</strong><p>' +
      Math.ceil(t.seconds) +
      '초　처치 ' +
      t.kills +
      '　최대 ' +
      t.combo +
      ' HIT　스타일 ' +
      balance.ranks[t.style] +
      '</p><p>피해 ' +
      t.taken +
      '　완벽 방어 ' +
      t.blocks +
      '　회피 ' +
      t.dodges +
      '　환경 ' +
      t.environment +
      '　최대 충돌 ' +
      t.impact +
      '　궁극기 ' +
      t.ultimate +
      '</p><p>선택 ' +
      r.count +
      '/3　기록 ' +
      r.logs +
      '/2　' +
      (r.first ? '최초' : '반복') +
      ' +' +
      r.gp +
      ' GP　누적 ' +
      this.s.data.gp +
      ' GP</p>' +
      (last
        ? '<p>GRAVITY SHIFT　 /　 Three.js · cannon-es · Web Audio</p><p>누적 ' +
          Math.ceil(a.seconds) +
          '초 · ' +
          a.score +
          ' PTS · ' +
          a.kills +
          ' 처치 · ' +
          a.combo +
          ' HIT · ' +
          balance.ranks[a.style] +
          ' · 환경 ' +
          a.environment +
          ' · 기록 ' +
          d.logs.length +
          '/20</p><p>' +
          Object.entries(d.records)
            .map(
              ([id, r]) =>
                id + ' ' + balance.ranks[r.grade] + ' (' + r.score + ' · ' + Math.ceil(r.time) + '초)',
            )
            .join('　') +
          '</p><p>' +
          (d.campaignClear ? '최종 보스 격파 · 탈출 성공' : '이전 기록 · 최종 보스 도전 가능') +
          '　 /　 스테이지 재도전 가능</p>'
        : '<a href="?map=' + this.g.map + '">다음 스테이지 →</a>') +
      this.session.report() +
      '<a href="./#upgrade">강화실</a><a href="./">메인 메뉴</a>'
  }
  draw() {
    this.session.draw()
    if (this.mode) return this.mode.draw()
    const { g, s, objective: o } = this,
      camera = g.view.camera
    if (this.sequence.length) {
      const u = this.progress
      const opening = s.stage.id === 1 && !s.cp.zone && !this.over && o.current !== 'exit'
      camera.position.set(
        Math.sin(u * 3) * 8,
        opening ? 2 + u * 5 : 5 + 6 * u,
        opening ? 21 + 6 * u : 20 - 12 * u,
      )
      camera.lookAt(0, opening ? 2 : 6, opening ? 13 : -12)
      const ending = s.stage.id === 10 && s.zone.timer && o.current === 'exit'
      if (ending) s.late?.art.dawn(g, u)
      else if (s.late) {
        s.late.art.tick(this.time + this.elapsed)
        const high = s.stage.id === 7 || s.zone.elite === 'GRAVITY CORE'
        camera.position.set(Math.sin(u * 4) * 12, high ? 19 - 13 * u : 4 + 7 * u, 24 - 7 * u)
        camera.lookAt(0, high ? 10 : 7, -9)
      }
      g.boss?.preview(u)
      s.capsule.scale.setScalar(1 + u * 0.1)
      const index = Math.floor(this.elapsed / this.interval)
      if (index !== this.spoken) {
        this.spoken = index
        g.sound.radio()
        if (ending) {
          const note = [196, 247, 294, 392, 440, 494, 392, 294, 196][index] ?? 196
          g.sound.tone(note, note, 0.06, 2.5, 'triangle')
          g.sound.tone(note * 1.5, note * 1.5, 0.033, 2.5)
        } else g.sound.tone(opening ? 880 : 380, opening ? 350 : 600, 0.045, 0.36, 'triangle')
        this.cinema.innerHTML =
          '<small>' +
          stageName(s.stage.id) +
          '　 /　 ' +
          s.zone.name +
          '</small><b>' +
          mapped(this.sequence[index] || '') +
          '</b><small>' +
          keyName('Space') +
          '　건너뛰기</small>'
      }
      return
    }
    if (this.stopped) return
    const p = o.position(),
      d = p.distanceTo(g.player.body.position)
    camera.updateMatrixWorld()
    const v = p.clone().applyMatrix4(camera.matrixWorldInverse)
    const angle = Math.atan2(-v.y, v.x)
    v.applyMatrix4(camera.projectionMatrix)
    const behind = v.z > 1 || v.z < -1
    const x = behind ? Math.cos(angle) * 0.86 : Math.min(0.86, Math.max(-0.86, v.x))
    const y = behind ? Math.sin(angle) * 0.72 : Math.min(0.72, Math.max(-0.72, -v.y))
    // Reserve the two side panels when the beacon projects off camera.
    const edge = y < 0.14 ? Math.max(0.3, 1 - 640 / innerWidth) : 0.84
    this.compass.hidden = !!g.boss && !behind && Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.8
    this.compass.style.left = 50 + Math.max(-edge, Math.min(edge, x)) * 50 + '%'
    this.compass.style.top = 50 + Math.min(0.45, Math.max(-0.48, y)) * 50 + '%'
    const compass = (behind ? '↶ ' : '◇ ') + Math.round(d) + ' m'
    if (this.compass.textContent !== compass) this.compass.textContent = compass
    s.marker.scale.setScalar(ux.hints && this.hintStep === 3 ? 1.5 : 1)
    s.marker.position.copy(p)
    s.marker.quaternion.copy(camera.quaternion)
    s.marker.visible = o.current !== 'fight' && d > 2
    if (this.time < this.redraw) return
    this.redraw = this.time + 0.075
    const opt = s.late?.side ?? optional(s.data, this.stats())
    const timer = s.zone.timer ? '　' + Math.ceil(this.hazard.left) + 's' : ''
    const label = s.zone.parallel
      ? o.tasks
          .filter((t) => !o.completed.has(t))
          .map(
            (k) =>
              (({ field: '방향장', press: '압축', glass: '격벽', fight: '경비' }) as Record<string, string>)[
                k
              ],
          )
          .join(' · ')
      : ''
    this.mission.innerHTML =
      '<small>' +
      stageName(s.stage.id) +
      '  ·  ' +
      'ABCDEFG'[s.cp.zone] +
      '　 /　 ' +
      s.zone.name +
      timer +
      '</small><b>' +
      mapped(o.label) +
      '</b><small>' +
      o.completed.size +
      '/' +
      o.tasks.length +
      '　' +
      label +
      '　' +
      (this.time < this.notice
        ? '✓ 저장됨'
        : g.boss?.lab
          ? 'M 실험 설정 · R 재시작'
          : 'R 재시작 · Y 물체 복구') +
      '</small>' +
      (s.late ? '<small>' + s.late.readout(g, this.time) + '</small>' : '') +
      '<p>선택　' +
      (s.late?.labels ?? ['로그', 4 + s.stage.id * 2 + '타', '무피해 전투'])
        .map((n, i) => (opt[i] ? '✓ ' : '○ ') + n)
        .join('　') +
      '</p>'
    this.radio.textContent = mapped(this.hazard.warning || (this.time < this.until ? this.message : ''))
    document.body.classList.toggle('explore', !g.boss && !g.enemies!.units.size)
  }
}
