import { afterEach, expect, it, vi } from 'vitest';
import { getCatalog, getPresetTrip, planPointToPointRoute } from '@vein-taxi/route-engine';
import { createSimulationModel } from '@vein-taxi/simulation';
import { nextSound, readSound, saveSound, voice, voiceCues } from './voice';
import { SPEED_OPTIONS } from './share';

function cues(id: string, speed = 1, scatter = true) {
  const t = getPresetTrip(id)!;
  const sim = createSimulationModel(t.simulation, t.geometry.totalCm, t.geometry.totalTauS);
  return voiceCues(t, speed, scatter, sim.suggestedRateAtTau);
}
const clips = (id: string, speed = 1, scatter = true) => cues(id, speed, scatter).map(c => c.clip);

it('follows the classic ride and trims commentary at high speeds', () => {
  expect(clips('ibu-temple-v1')).toEqual(['liver','passed','lung','eject','plaque','walk']);
  expect(clips('ibu-temple-v1', 4)).toEqual(['liver']);
  expect(clips('ibu-knee-v1')).not.toContain('plaque');
});

it('limits special prompts to the relevant passenger, direction and branch', () => {
  expect(clips('rbc-renal-v1')).toEqual(['renal']);
  expect(clips('temple-to-kidney-v2')).not.toContain('renal');
  expect(clips('nitro-coronary-v2')).toContain('coronary');
  expect(clips('caffeine-brain-v1')).toContain('brain');
  expect(clips('inhaled-brain-v2')).not.toContain('lung');
  expect(clips('toe-to-finger-v2')).toEqual(['leg','heart','lung','scatter']);
  expect(clips('toe-to-finger-v2', 1, false)).not.toContain('scatter');
  expect(clips('rbc-pulmonary-v1')).toEqual(['lung']);
});

it.each(getCatalog().presets)('$id schedules only forward crossings within the ride', ({id}) => {
  for (const speed of SPEED_OPTIONS) {
    const end = getPresetTrip(id)!.geometry.totalTauS;
    const times = cues(id, speed).map(c => c.at);
    expect(times.every(t => t > 0 && t < end)).toBe(true);
    expect(times).toEqual([...times].sort((a,b) => a-b));
  }
});

it('uses the custom route and never invents a liver or a plaque', () => {
  const trip = planPointToPointRoute({originNodeId: 'right_big_toe', destinationNodeId: 'left_index_finger', substanceId: 'rbc_oxygen'});
  if (trip.status !== 'supported') throw new Error(trip.title);
  expect(voiceCues(trip, 1, true, () => 1).map(c => c.clip)).toEqual(['leg','heart','lung','scatter']);
});

afterEach(() => vi.unstubAllGlobals());
it('cycles, remembers preferences and handles denied storage', async () => {
  const storage = new Map();
  vi.stubGlobal('localStorage', { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) });
  expect(await readSound()).toBe('voice');
  for (const mode of ['effects','mute','voice'] as const) {
    expect(nextSound[await readSound()]).toBe(mode);
    await saveSound(mode);
    expect(await readSound()).toBe(mode);
  }
  vi.stubGlobal('localStorage', undefined);
  await saveSound('mute');
  expect(await readSound()).toBe('voice');
});

it('preloads the departure audio once without playing and reuses it for the first ride', async () => {
  const sources: string[] = [];
  const play = vi.fn().mockResolvedValue(undefined);
  class AudioStub {
    paused = true;
    currentTime = 0;
    set src(value: string) { sources.push(value); }
    getAttribute() { return sources.at(-1); }
    load() {}
    pause() {}
    play = play;
  }
  vi.stubGlobal('window', { setTimeout });
  vi.stubGlobal('Audio', AudioStub);
  vi.stubGlobal('document', { hidden: false });
  voice.preloadStart();
  voice.preloadStart();
  expect(sources).toEqual(['/voice/start.mp3']);
  expect(play).not.toHaveBeenCalled();
  voice.play('start', 'story');
  await Promise.resolve();
  expect(play).toHaveBeenCalledOnce();
  expect(sources).toHaveLength(1);
  voice.stop();
});
