// Normalized coordinates (0.0 - 1.0) so levels scale cleanly on desktop & mobile
// Angles in degrees: 0 = Right, 90 = Down, 180 = Left, 270 = Up (45-deg steps)

const LEVELS = [
  {
    id: 1,
    name: "Gentle Awakening (Tutorial)",
    maxMoves: 10,
    targetTemp: 50,
    holdDuration: 2.0,
    hint: "Tutorial: Guide the seed into the basin & keep the hearth at 50°C for 2s to unlock Level 2!",
    bonsai: { x: 0.20, y: 0.84, scale: 1.0 },
    seeds: [
      { x: 0.22, y: 0.36 }
    ],
    basins: [
      { x: 0.76, y: 0.62, r: 0.06 }
    ],
    bellows: [
      { x: 0.28, y: 0.62, angle: 0 }
    ],
    forges: [
      { x: 0.52, y: 0.72 }
    ],
    knots: [],
    rocks: [],
    chimes: [],
    gates: []
  },
  {
    id: 2,
    name: "Three Hearths",
    maxMoves: 9,
    targetTemp: 40,
    holdDuration: 1.5,
    requireAllHearths: true,
    hint: "Medium: 9 moves! Sequence your air bladders around branch knots to keep all 3 hearths at 40°C!",
    bonsai: { x: 0.16, y: 0.85, scale: 0.95 },
    seeds: [
      { x: 0.18, y: 0.28 }
    ],
    basins: [
      { x: 0.84, y: 0.76, r: 0.052 }
    ],
    bellows: [
      { x: 0.30, y: 0.56, angle: 0 },
      { x: 0.54, y: 0.44, angle: 45 },
      { x: 0.68, y: 0.64, angle: 0 }
    ],
    forges: [
      { x: 0.42, y: 0.68 },
      { x: 0.56, y: 0.28 },
      { x: 0.76, y: 0.48 }
    ],
    knots: [
      { x: 0.44, y: 0.46, r: 0.045 },
      { x: 0.66, y: 0.44, r: 0.045 }
    ],
    rocks: [],
    chimes: [],
    gates: []
  },
  {
    id: 3,
    name: "First Breeze",
    hint: "Drag the bellows under the blossom, tap to aim right, then press Puff!",
    bonsai: { x: 0.22, y: 0.84, scale: 1.0 },
    seeds: [
      { x: 0.24, y: 0.34 }
    ],
    basins: [
      { x: 0.78, y: 0.78, r: 0.055 }
    ],
    bellows: [
      { x: 0.45, y: 0.62, angle: 0 }
    ],
    forges: [
      { x: 0.62, y: 0.68 }
    ],
    rocks: [],
    chimes: [],
    gates: []
  },
  {
    id: 4,
    name: "Twin Gusts",
    hint: "Chain two bellows together to carry the seed over the mossy boulder.",
    bonsai: { x: 0.18, y: 0.85, scale: 0.95 },
    seeds: [
      { x: 0.20, y: 0.30 }
    ],
    basins: [
      { x: 0.82, y: 0.34, r: 0.052 }
    ],
    bellows: [
      { x: 0.32, y: 0.65, angle: 0 },
      { x: 0.58, y: 0.60, angle: 315 }
    ],
    forges: [
      { x: 0.72, y: 0.56 }
    ],
    knots: [
      { x: 0.48, y: 0.62, r: 0.048 }
    ],
    rocks: [
      { x: 0.50, y: 0.40, r: 0.075 }
    ],
    chimes: [],
    gates: []
  },
  {
    id: 5,
    name: "Brass Chime",
    hint: "Ring the brass wind chime to open the bamboo gate!",
    bonsai: { x: 0.20, y: 0.85, scale: 0.95 },
    seeds: [
      { x: 0.22, y: 0.28 }
    ],
    basins: [
      { x: 0.82, y: 0.76, r: 0.052 }
    ],
    bellows: [
      { x: 0.34, y: 0.54, angle: 0 },
      { x: 0.56, y: 0.30, angle: 45 }
    ],
    forges: [
      { x: 0.72, y: 0.38 }
    ],
    knots: [
      { x: 0.46, y: 0.42, r: 0.048 }
    ],
    rocks: [],
    chimes: [
      { id: "c1", x: 0.50, y: 0.26, r: 0.042 }
    ],
    gates: [
      { id: "g1", chimeId: "c1", x: 0.68, y: 0.55, w: 0.03, h: 0.26 }
    ]
  },
  {
    id: 6,
    name: "Stone Ricochet",
    hint: "Seeds bounce gently off garden stones. Use them to your advantage!",
    bonsai: { x: 0.16, y: 0.86, scale: 0.9 },
    seeds: [
      { x: 0.18, y: 0.26 }
    ],
    basins: [
      { x: 0.80, y: 0.80, r: 0.052 }
    ],
    bellows: [
      { x: 0.30, y: 0.50, angle: 0 },
      { x: 0.66, y: 0.46, angle: 90 }
    ],
    rocks: [
      { x: 0.50, y: 0.70, r: 0.08 },
      { x: 0.50, y: 0.26, r: 0.065 }
    ],
    knots: [
      { x: 0.48, y: 0.48, r: 0.05 }
    ],
    chimes: [],
    gates: []
  },
  {
    id: 7,
    name: "Twin Blossoms",
    hint: "Guide both blossom seeds into the two offering basins.",
    bonsai: { x: 0.50, y: 0.88, scale: 1.0 },
    seeds: [
      { x: 0.42, y: 0.28 },
      { x: 0.58, y: 0.28 }
    ],
    basins: [
      { x: 0.16, y: 0.74, r: 0.05 },
      { x: 0.84, y: 0.74, r: 0.05 }
    ],
    bellows: [
      { x: 0.36, y: 0.54, angle: 225 },
      { x: 0.64, y: 0.54, angle: 315 },
      { x: 0.50, y: 0.42, angle: 270 }
    ],
    rocks: [
      { x: 0.30, y: 0.36, r: 0.055 },
      { x: 0.70, y: 0.36, r: 0.055 }
    ],
    chimes: [],
    gates: []
  },
  {
    id: 8,
    name: "Master's Courtyard",
    maxMoves: 9,
    targetTemp: 48,
    holdDuration: 2.0,
    requireAllHearths: true,
    hint: "Final Challenge (9 moves): Link bellows networks around 5 branch knots to keep all 4 hearths at 48°C for 2s!",
    bonsai: { x: 0.16, y: 0.86, scale: 0.92 },
    seeds: [
      { x: 0.18, y: 0.26 },
      { x: 0.26, y: 0.36 }
    ],
    basins: [
      { x: 0.84, y: 0.28, r: 0.05 },
      { x: 0.84, y: 0.78, r: 0.05 }
    ],
    bellows: [
      { x: 0.32, y: 0.60, angle: 0 },
      { x: 0.54, y: 0.58, angle: 315 },
      { x: 0.60, y: 0.28, angle: 45 },
      { x: 0.74, y: 0.54, angle: 90 }
    ],
    forges: [
      { x: 0.42, y: 0.72 },
      { x: 0.46, y: 0.38 },
      { x: 0.68, y: 0.72 },
      { x: 0.72, y: 0.36 }
    ],
    knots: [
      { x: 0.44, y: 0.54, r: 0.045 },
      { x: 0.56, y: 0.44, r: 0.042 },
      { x: 0.64, y: 0.62, r: 0.045 },
      { x: 0.70, y: 0.46, r: 0.042 },
      { x: 0.52, y: 0.72, r: 0.040 }
    ],
    rocks: [
      { x: 0.36, y: 0.80, r: 0.055 }
    ],
    chimes: [
      { id: "c1", x: 0.48, y: 0.24, r: 0.04 }
    ],
    gates: [
      { id: "g1", chimeId: "c1", x: 0.78, y: 0.54, w: 0.03, h: 0.46 }
    ]
  }
];
