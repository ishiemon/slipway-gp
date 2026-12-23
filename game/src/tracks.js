// Data-driven circuit definitions: 3 coastal-harbor circuits, 9–11 corners each,
// 2 shortcuts per circuit (1 Tether-Chute + 1 Off-Line Risk), 3–4 Whip-Pylons, 4 item pad rows.
// All start/finish straights head northbound (-Y) along a clockwise harbor loop.

export const TRACKS = [
  {
    id: 'saltport-wharf',
    name: 'Saltport Wharf',
    theme: {
      waterDeep: '#0f3b63',
      waterMid: '#185385',
      land: '#dfd3b8',
      seawallTop: '#e7dec9',
      seawallSide: '#8e806b',
      asphalt: '#37404c',
      kerbRed: '#d93829',
      kerbCream: '#f6eedc',
      accent: '#26f0ff',
    },
    halfWidth: 98,
    gravelWidth: 28,
    // 14 control points -> crisp northbound start straight + 10 distinct corners
    // Centerline separation between parallel legs is >= 520 px (well above 2 * 126 px corridor).
    points: [
      [0, 560],      // 0: grid tail / finish approach
      [0, 120],      // 1: start/finish line (s ≈ 0) — long northbound straight
      [0, -420],     // 2: approach into Turn 1
      [140, -760],   // 3: Turn 1 sweeping right
      [580, -860],   // 4: north seawall straight
      [1040, -760],  // 5: Turn 2-3 lighthouse bend
      [1340, -420],  // 6: Turn 4 broad pack-fight curve (Shot 2!)
      [1180, -20],   // 7: Harbor Hairpin entry (westbound dip)
      [1460, 320],   // 8: Outer Harbor Hairpin apex (east bulge — bypassed by Wharf Tether-Chute!)
      [1260, 740],   // 9: Turn 6 dockside sweeper
      [780, 900],    // 10: south causeway
      [340, 680],    // 11: Turn 8-9 inner bend
      [110, 880],    // 12: outer seawall chicane bulge (bypassed by Off-Line cut!)
    ],
    // Shortcuts reference normalized track fractions [0..1) of baked perimeter
    shortcuts: [
      {
        id: 'wharf-tether',
        name: 'Wharf Shortcut',
        type: 'tether',
        entryFrac: 0.43,
        exitFrac: 0.59,
        bridgedSectors: [3, 4],
        halfWidth: 50,
        surface: 'wood',
        requiresTether: true,
        // Points strictly inside Harbor Hairpin (curving across water on timber pilings)
        midPoints: [[1130, 140], [1070, 420]],
      },
      {
        id: 'seawall-cut',
        name: 'Seawall Cut',
        type: 'risk',
        entryFrac: 0.72,
        exitFrac: 0.86,
        bridgedSectors: [6],
        halfWidth: 44,
        surface: 'wood',
        requiresTether: false,
        midPoints: [[500, 600], [260, 580]],
      },
    ],
    // Brass Dynamo Whip-Pylons at inside apexes
    pylons: [
      { id: 'p0', frac: 0.16, side: 1, offset: 112, chargeInit: 1, label: 'T1' },
      { id: 'p1', frac: 0.50, side: 1, offset: 110, chargeInit: 2, label: 'WHARF' },
      { id: 'p2', frac: 0.66, side: 1, offset: 114, chargeInit: 1, label: 'DOCK' },
      { id: 'p3', frac: 0.80, side: 1, offset: 112, chargeInit: 1, label: 'LAST' },
    ],
    // 4 fixed pickup pad rows (3–4 pads across track width)
    padRows: [
      { frac: 0.065, count: 4 }, // visibly ahead on Shot 1!
      { frac: 0.30, count: 4 },
      { frac: 0.54, count: 3 },
      { frac: 0.79, count: 4 },
    ],
    landmarks: [
      { type: 'lighthouse', x: 960, y: -510, r: 42 },
      { type: 'crane', x: 1580, y: 120, angle: -0.6 },
      { type: 'crane', x: 860, y: 1080, angle: 0.4 },
      { type: 'boat', x: -240, y: -60, angle: -1.4, color: '#e65b4a' },
      { type: 'boat', x: 850, y: 240, angle: 1.9, color: '#f2f5f8' },
      { type: 'boat', x: 460, y: -1080, angle: 0.2, color: '#f7b71d' },
      { type: 'crates', x: -210, y: 240 },
      { type: 'crates', x: 1180, y: 940 },
      { type: 'bollardRow', x: -160, y: -320, count: 4, dy: 90, dx: 0 },
    ],
  },
  {
    id: 'redstone-causeway',
    name: 'Redstone Causeway',
    theme: {
      waterDeep: '#0d3f5e',
      waterMid: '#155c82',
      land: '#d9b99b',
      seawallTop: '#e3c7ab',
      seawallSide: '#8a5d47',
      asphalt: '#3b3c46',
      kerbRed: '#e85d2a',
      kerbCream: '#fcf1df',
      accent: '#26f0ff',
    },
    halfWidth: 96,
    gravelWidth: 28,
    points: [
      [0, 560],
      [0, 120],
      [0, -440],
      [180, -820],
      [680, -900],
      [1120, -680],
      [1420, -280],
      [1360, 220],
      [1580, 620],
      [1160, 920],
      [620, 820],
      [240, 960],
      [-60, 780],
    ],
    shortcuts: [
      {
        id: 'cape-tether',
        name: 'Cape Tether-Chute',
        type: 'tether',
        entryFrac: 0.28,
        exitFrac: 0.44,
        bridgedSectors: [2, 3],
        halfWidth: 48,
        surface: 'wood',
        requiresTether: true,
        midPoints: [[940, -480], [1160, -180]],
      },
      {
        id: 'redstone-plank',
        name: 'Redstone Cut',
        type: 'risk',
        entryFrac: 0.66,
        exitFrac: 0.80,
        bridgedSectors: [5, 6],
        halfWidth: 44,
        surface: 'wood',
        requiresTether: false,
        midPoints: [[900, 620], [520, 640]],
      },
    ],
    pylons: [
      { id: 'p0', frac: 0.16, side: 1, offset: 112, chargeInit: 1, label: 'NORTH' },
      { id: 'p1', frac: 0.36, side: 1, offset: 110, chargeInit: 2, label: 'CAPE' },
      { id: 'p2', frac: 0.56, side: 1, offset: 112, chargeInit: 1, label: 'ARCH' },
      { id: 'p3', frac: 0.72, side: 1, offset: 112, chargeInit: 1, label: 'EXIT' },
    ],
    padRows: [
      { frac: 0.06, count: 4 },
      { frac: 0.26, count: 3 },
      { frac: 0.52, count: 4 },
      { frac: 0.77, count: 4 },
    ],
    landmarks: [
      { type: 'lighthouse', x: 760, y: -620, r: 44 },
      { type: 'crane', x: 1680, y: 380, angle: -0.9 },
      { type: 'boat', x: -240, y: -20, angle: -1.5, color: '#26a69a' },
      { type: 'boat', x: 960, y: 120, angle: 0.6, color: '#f7b71d' },
      { type: 'crates', x: -210, y: 260 },
      { type: 'bollardRow', x: 120, y: -960, count: 4, dx: 95, dy: 0 },
    ],
  },
  {
    id: 'foundry-drydock',
    name: 'Foundry Drydock',
    theme: {
      waterDeep: '#10314a',
      waterMid: '#184463',
      land: '#c9ccd1',
      seawallTop: '#d4d8dd',
      seawallSide: '#6d7580',
      asphalt: '#333942',
      kerbRed: '#e6b822',
      kerbCream: '#f2f4f7',
      accent: '#26f0ff',
    },
    halfWidth: 96,
    gravelWidth: 26,
    points: [
      [0, 560],
      [0, 120],
      [0, -400],
      [160, -760],
      [620, -840],
      [1080, -820],
      [1380, -520],
      [1120, -140],
      [1480, 220],
      [1320, 720],
      [840, 880],
      [420, 700],
      [120, 880],
    ],
    shortcuts: [
      {
        id: 'basin-tether',
        name: 'Basin Chute',
        type: 'tether',
        entryFrac: 0.42,
        exitFrac: 0.57,
        bridgedSectors: [3, 4],
        halfWidth: 48,
        surface: 'wood',
        requiresTether: true,
        midPoints: [[960, -120], [1080, 320]],
      },
      {
        id: 'slipway-plank',
        name: 'Slipway Plank',
        type: 'risk',
        entryFrac: 0.72,
        exitFrac: 0.86,
        bridgedSectors: [6],
        halfWidth: 44,
        surface: 'wood',
        requiresTether: false,
        midPoints: [[560, 580], [280, 590]],
      },
    ],
    pylons: [
      { id: 'p0', frac: 0.16, side: 1, offset: 112, chargeInit: 1, label: 'DRY1' },
      { id: 'p1', frac: 0.50, side: 1, offset: 110, chargeInit: 2, label: 'BASIN' },
      { id: 'p2', frac: 0.65, side: 1, offset: 112, chargeInit: 1, label: 'SLIP' },
      { id: 'p3', frac: 0.78, side: 1, offset: 112, chargeInit: 1, label: 'DOCK' },
    ],
    padRows: [
      { frac: 0.06, count: 4 },
      { frac: 0.30, count: 4 },
      { frac: 0.54, count: 3 },
      { frac: 0.78, count: 4 },
    ],
    landmarks: [
      { type: 'lighthouse', x: 1180, y: -580, r: 40 },
      { type: 'crane', x: 1580, y: 120, angle: -0.4 },
      { type: 'crane', x: 520, y: -1020, angle: 1.5 },
      { type: 'boat', x: -240, y: -80, angle: -1.6, color: '#e03a3e' },
      { type: 'boat', x: 860, y: 120, angle: 2.2, color: '#2c74e8' },
      { type: 'crates', x: -210, y: 220 },
      { type: 'crates', x: 1120, y: 920 },
      { type: 'bollardRow', x: -160, y: -280, count: 4, dx: 0, dy: 88 },
    ],
  },
];
