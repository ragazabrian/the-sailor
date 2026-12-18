export interface DialogueLine {
  speaker: string;
  text: string;
  duration: number;
  isCallum?: boolean;
}

export interface LogEntry {
  id: string;
  title: string;
  body: string;
}

export interface EndingData {
  id: string;
  kicker: string;
  title: string;
  epilogue: string;
}

export const LOG_ENTRIES: Record<string, LogEntry> = {
  note_galley: {
    id: 'note_galley',
    title: 'Galley Note · Callum',
    body: 'Ellis — Kettle is on. Check 156.800 before midnight. Do NOT ignore the return echo. — C.',
  },
  tea_poured: {
    id: 'tea_poured',
    title: '16:42 · Two for Tea',
    body: 'Poured two mugs on the port stove. The sea under the caisson has shifted to a heavy northwesterly swell.',
  },
  radio_echo: {
    id: 'radio_echo',
    title: '19:18 · 156.800 MHz Echo',
    body: 'Captured a ghostly carrier repeating Kestrel Reef’s own callsign — 14 years out of phase. Morse decoded: "HOLD THE LIGHT".',
  },
  beacons_sighted: {
    id: 'beacons_sighted',
    title: '23:54 · Three Phantom Bearings',
    body: 'Sighted all three fog-line beacons through the alidade optic while a dark freighter silhouette drifted past between lightning flashes.',
  },
  chart_note: {
    id: 'chart_note',
    title: 'Chart 09 · Margin Pencil',
    body: 'Last manned relief scheduled Thursday morning. If the breaker transfers to auto early, nobody hears Channel 16 from the tower.',
  },
};

export const INTRO_DIALOGUE: DialogueLine[] = [
  { speaker: 'CALLUM', text: 'Ellis. Have you got a minute?', duration: 3.1, isCallum: true },
  { speaker: 'CALLUM', text: 'Pour two mugs while the kettle still holds heat. The automated rig takes over Thursday morning.', duration: 4.6, isCallum: true },
  { speaker: 'CALLUM', text: 'After you set the mugs, meet me on the shortwave. Something odd is riding 156.800.', duration: 4.4, isCallum: true },
];

export const ACT2_DIALOGUE: DialogueLine[] = [
  { speaker: 'CALLUM', text: 'Hear that hum in the bulkhead? That’s not wind.', duration: 3.4, isCallum: true },
  { speaker: 'CALLUM', text: 'Use the radio console on the east wall. Turn the dial until the beat whistle drops out.', duration: 4.5, isCallum: true },
];

export const ACT2_COMPLETE_DIALOGUE: DialogueLine[] = [
  { speaker: 'RADIO', text: '…Kestrel Reef Zero-Nine… if anyone still has hands on the switch… hold the light…', duration: 5.0 },
  { speaker: 'ELLIS', text: 'That’s my voice. No — that’s Callum’s callsign from fourteen years ago.', duration: 4.4 },
  { speaker: 'CALLUM', text: 'Don’t look at the tape reel, Ellis. Open the north bulkhead hatch. Count the beacons on the water.', duration: 4.8, isCallum: true },
];

export const ACT3_COMPLETE_DIALOGUE: DialogueLine[] = [
  { speaker: 'ELLIS', text: 'Three bearings locked. Wait — did you see that hull between the flashes?', duration: 4.4 },
  { speaker: 'CALLUM', text: 'She’s been circling this reef since the last time they tried to turn us automatic.', duration: 4.6, isCallum: true },
  { speaker: 'CALLUM', text: 'The dawn breaker bay is on the west bulkhead. Go make the call.', duration: 4.2, isCallum: true },
];

export const ENDINGS: Record<string, EndingData> = {
  manual: {
    id: 'manual',
    kicker: 'ENDING I OF III · THE KEEPER’S OATH',
    title: 'HOLD THE MANUAL WATCH',
    epilogue:
      'You throw the interlock to MANUAL and bolt the transfer panel shut. By 06:00 the storm fractures into pale Atlantic grey. The relief boat never sees the freighter on radar — only Kestrel Reef’s lantern, steady and unmistakably human, cutting clean through the fog.',
  },
  auto: {
    id: 'auto',
    kicker: 'ENDING II OF III · THURSDAY MORNING',
    title: 'SWITCH TO AUTOMATIC',
    epilogue:
      'You pull the master breaker down. One by one, the incandescent galley bulbs yield to cold amber LEDs driven by a clockwork relay. On the launch back to port, you swear the shortwave crackles once with your own voice: "Relief never came."',
  },
  signal: {
    id: 'signal',
    kicker: 'ENDING III OF III · CHANNEL 16',
    title: 'ANSWER THE ECHO',
    epilogue:
      'Instead of choosing the machine or the watch, you key the microphone on 156.800 MHz and answer the ghost bearing zero-two. The freighter’s foghorn answers from half a mile out, then fades into silence. The automatic light turns on by itself — and for the first time in fourteen years, the reef is quiet.',
  },
};
