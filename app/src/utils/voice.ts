import { lines } from '../minitool/express';
import type { DisplayMode, ResolvedTrip } from '@vein-taxi/contracts';
import { isMini, readMiniSound, saveMiniSound } from '../minitool/platform';

export const soundLabels = { voice: '语音和音效', effects: '仅音效', mute: '静音' };
export type SoundMode = keyof typeof soundLabels;
export const nextSound = { voice: 'effects', effects: 'mute', mute: 'voice' } as const;
const key = 'veinroutex.sound';

export async function readSound(): Promise<SoundMode> {
  try {
    let value: unknown;
    if (isMini) value = await readMiniSound(key);
    else value = localStorage.getItem(key);
    if (value === 'mute' || value === 'effects') return value;
  } catch { /* Storage may be disabled. */ }
  return 'voice';
}

export async function saveSound(value: SoundMode) {
  try {
    if (isMini) await saveMiniSound(key, value);
    else localStorage.setItem(key, value);
  } catch { /* Keep the choice for this session. */ }
}

// Seconds of recorded speech, independent of the simulation speed.
const durations = {
  inflammation:3.45, detour:3, blockage:2.9, narrowing:2.8,
  insulin:3.6, neutrophil:3.65, lymphocyte:3, urea:3, igg:3.8, virus_model:3.6,
  oxygen:2.8, caffeine:3.05, glucose:3.1,
  liver: 2.4, passed: 0.92, heart: 1.85, lung: 2.22, eject: 1.58, plaque: 1.78, walk: 2.45,
  leg: 3.08, renal: 3.49, brain: 2.71, coronary: 2.36, scatter: 2.5,
};
type Cue = keyof typeof durations;
type Clip = Cue | 'pool' | 'pickup' | 'start' | 'arrive' | 'night' | 'urge';

// Schedule at route milestones. Keep short routes and fast rides quiet enough
// to finish a sentence before the arrival chime.
export function voiceCues(trip: ResolvedTrip, speed: number, showScatter: boolean,
  rateAt: (tau: number) => number) {
  const cues: { at: number; clip: Cue }[] = [];
  const total = trip.geometry.totalTauS;
  const event = (id: string) => trip.events.find(e => e.id === id);
  const station = (id: string) => trip.stations.find(s => s.nodeId === id)?.tau;
  function add(clip: Cue, at: number, maxSpeed = 1) {
    if (speed > maxSpeed || at <= 0) return;
    let t = at;
    for (let i = 0; i < durations[clip] + 0.15; i += 0.05) t += rateAt(t) * speed * 0.05;
    if (t < total) cues.push({ at, clip });
  }
  const liver = event('first-pass');
  if (liver) {
    add('liver', Math.max(liver.startTau, 1.45 * speed), 4);
    add('passed', liver.endTau - 0.5);
  }
  const leg = event('leg-return');
  if (leg && trip.stations.some(s => s.nodeId.endsWith('_saphenous_vein'))) {
    const at = Math.max(2, speed * 1.65, leg.startTau);
    if (at < leg.endTau) add('leg', at, 2);
  }
  const atrium = station('right_atrium');
  if (!liver && atrium && atrium > 1.8) add('heart', atrium - 1);
  const gas = event('gas');
  if (gas) add('lung', gas.startTau, liver ? 2 : 4);
  const coronary = trip.segments.find(s => ['left_coronary_artery', 'right_coronary_artery'].includes(s.toNodeId));
  const eject = station('left_ventricle');
  const scatter = event('scatter');
  if (coronary) add('coronary', coronary.tau0, 2);
  else if (showScatter && scatter && leg) add('scatter', scatter.startTau, 1);
  else if (eject && station('eject') !== undefined) add('eject', eject);
  const plaque = event('plaque');
  if (plaque) add('plaque', plaque.startTau, 2);
  const renal = event('renal');
  if (renal && trip.substanceId === 'rbc_oxygen') add('renal', renal.startTau - 0.6, 2);
  const brain = event('bbb');
  if (brain) add('brain', brain.startTau - 1, 2);
  const walk = event('walk');
  if (walk && trip.substanceId === 'ibuprofen') add('walk', walk.startTau, 2);
  // Reserve time for traffic before fitting passenger lines and ordinary directions.
  const reserved: Array<[number,number]> = [];
  const earliest = (trip.poolWith && speed<=1 ? 3 : 1.4)*speed;
  function finish(at:number,clip:Cue) {
    let t=at;
    for(let i=0;i<durations[clip]+.48;i+=.05)t+=rateAt(t)*speed*.05;
    return t;
  }
  function reserve(clip:Cue, at:number) {
    const end=finish(at,clip);
    if(at<earliest || end>=total || reserved.some(([a,b])=>a<end && b>at))return false;
    reserved.push([at,end]);
    return true;
  }
  const extra: typeof cues=[];
  const issue=trip.incident;
  if(issue) {
    const clip=issue.detour?'detour':issue.road==='thrombus'?'blockage':issue.road==='plaque'?'narrowing':'inflammation';
    const eta=event('traffic')?.startTau ?? earliest;
    const at=Math.max(earliest,Math.min(eta-speed,total-(durations[clip]+.65)*speed));
    if(reserve(clip,at))extra.push({clip,at});
  }
  const x=trip.express;
  // Prefer organ-specific narration to a generic heartbeat or ejection cue.
  const landmark = (c: typeof cues[number]) => ['brain','renal','leg','lung','heart','scatter'].includes(c.clip);
  const directions = x ? [] : cues.filter(c => landmark(c) && reserve(c.clip, c.at));
  const id=trip.substanceId;
  const passenger = x && (x.passenger==='virus_model' || trip.destinationNodeId===lines[x.passenger].to) ? x.passenger :
    id==='glucose'||id==='caffeine'?id:id==='rbc_oxygen'?'oxygen':null;
  if(passenger && speed<=1) {
    const early=['virus_model','caffeine','glucose','oxygen'].includes(passenger);
    const at=early ? earliest : total - durations[passenger] - 1.25;
    for(const t of [at,earliest,earliest+4]) {
      if(reserve(passenger,t)){extra.push({clip:passenger,at:t});break;}
    }
  }
  directions.push(...cues.filter(c => (x || !landmark(c)) && reserve(c.clip, c.at)));
  return [...extra, ...directions].sort((a,b)=>a.at-b.at);
}

// Reuse one media element across gestures, including delayed dispatch on iOS.
// Relative package files also work in the offline container without fetch.
class NavigatorVoice {
  private audio?: HTMLAudioElement;
  private timeout?: number;
  private quietUntil = 0;
  private generation = 0;
  enabled = true;
  onSpeaking?: (playing: boolean) => void;
  get speaking() { return this.audio?.paused === false; }

  private url(id: Clip) { return import.meta.env.BASE_URL + 'voice/' + id + '.mp3'; }

  // Loading the small departure clip also lets the browser start its media
  // service asynchronously before the first Web Audio cue. No autoplay.
  preloadStart() {
    if (this.audio || typeof Audio === 'undefined') return;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = this.url('start');
    audio.load();
    this.audio = audio;
  }

  private prepare(clip: Clip) {
    const audio = this.audio ??= new Audio();
    const src = this.url(clip);
    if (audio.getAttribute('src') !== src || audio.error || audio.currentTime > 0) audio.src = src;
    return audio;
  }

  prime() {
    if (!this.enabled || typeof Audio === 'undefined') return;
    const audio = this.prepare('start');
    void audio.play().catch(() => {});
    audio.pause();
  }

  stop() {
    this.generation++;
    clearTimeout(this.timeout);
    this.quietUntil = 0;
    if (!this.audio) return;
    this.audio.onended = null;
    this.audio.pause();
    this.onSpeaking?.(false);
  }

  play(clip: Clip, mode: DisplayMode) {
    if (!this.enabled || typeof Audio === 'undefined' || document.hidden) return;
    if (mode === 'anatomy' && clip !== 'start' && clip !== 'arrive') return;
    if (clip !== 'arrive' && (this.speaking || performance.now() < this.quietUntil)) return;
    this.stop();
    const audio = this.prepare(clip);
    const generation = this.generation;
    audio.onerror = () => { if (generation === this.generation) this.stop(); };
    this.onSpeaking?.(true);
    audio.onended = () => {
      this.onSpeaking?.(false);
      if (clip === 'arrive' && mode === 'story' && new Date().getHours() === 2) this.play('night', mode);
      else this.quietUntil = performance.now() + 350;
    };
    // A late network response must not announce a station already behind us.
    this.timeout = window.setTimeout(() => this.stop(), clip === 'arrive' ? 2500 : 950);
    void audio.play().then(() => {
      if (generation === this.generation) clearTimeout(this.timeout);
    }, () => {
      if (generation === this.generation) this.stop();
    });
  }
}

export const voice = new NavigatorVoice();
