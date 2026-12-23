// ─────────────────────────────────────────────────────────────
//  곡 + 채보: "Zoo" — Shakira (Zootopia 2 OST)
//  tools/make-song.py 가 음원을 분석해 만든 파일 (직접 고쳐도 됨, 다시 만들면 덮어씀)
//   템포 128.995 BPM (곡 전체 일정) · 첫 마디 시작 0.2655초 · 1마디 1.861초 · 끝 마디 101 (188.2초)
//   rhythm: 마디 하나 = 8글자 (8분음표 칸, 'x' 노트) — 그 마디에서 음이 실제로 강한 칸에 노트를 둠
// ─────────────────────────────────────────────────────────────

const SONG = {
  "id": "zoo",
  "title": "Zoo",
  "artist": "Shakira (Zootopia 2 OST)",
  "audio": {
    "url": "songs/audio/zoo.mp3",
    "offsetSec": 0.2655
  },
  "beatsPerBar": 4,
  "tempo": [
    {
      "bar": 0,
      "bpm": 128.995
    }
  ],
  "endBar": 101,
  "sections": [
    {
      "id": "opening",
      "name": "OPENING",
      "ko": "인트로 · 퍼레이드 출발",
      "startBar": 0,
      "endBar": 24,
      "modeWeights": {
        "solo": 0.7,
        "unison": 0.2,
        "role": 0.1
      },
      "maxCombo": 1,
      "vocab": {
        "solo": [
          [
            "single",
            1
          ]
        ],
        "unison": [
          [
            "single",
            1
          ]
        ],
        "role": [
          [
            "R_ARMS_UP",
            1
          ],
          [
            "R_SPREAD",
            1
          ]
        ]
      }
    },
    {
      "id": "groove",
      "name": "GROOVE",
      "ko": "첫 후렴 · 2절",
      "startBar": 24,
      "endBar": 52,
      "modeWeights": {
        "solo": 0.45,
        "unison": 0.2,
        "role": 0.35
      },
      "maxCombo": 2,
      "vocab": {
        "solo": [
          [
            "single",
            0.5
          ],
          [
            "arms2",
            0.5
          ]
        ],
        "unison": [
          [
            "arms2",
            0.6
          ],
          [
            "single",
            0.4
          ]
        ],
        "role": [
          [
            "R_FOUR",
            1
          ],
          [
            "R_ARMS_UP",
            0.5
          ],
          [
            "R_SPREAD",
            0.5
          ]
        ]
      }
    },
    {
      "id": "challenge",
      "name": "CHALLENGE",
      "ko": "두 번째 후렴 · 브릿지",
      "startBar": 52,
      "endBar": 76,
      "modeWeights": {
        "solo": 0.3,
        "unison": 0.35,
        "role": 0.35
      },
      "maxCombo": 2,
      "vocab": {
        "solo": [
          [
            "armLeg",
            0.45
          ],
          [
            "arms2",
            0.35
          ],
          [
            "single",
            0.2
          ]
        ],
        "unison": [
          [
            "armLeg",
            0.6
          ],
          [
            "arms2",
            0.4
          ]
        ],
        "role": [
          [
            "R_FOUR",
            1
          ],
          [
            "R_MIX",
            1
          ],
          [
            "R_CROSS",
            0.7
          ]
        ]
      }
    },
    {
      "id": "finale",
      "name": "GRAND FINALE",
      "ko": "마지막 후렴 · 모두의 피날레",
      "startBar": 76,
      "endBar": 101,
      "modeWeights": {
        "solo": 0.25,
        "unison": 0.45,
        "role": 0.3
      },
      "maxCombo": 3,
      "vocab": {
        "solo": [
          [
            "armLeg",
            0.45
          ],
          [
            "arms2",
            0.35
          ],
          [
            "single",
            0.2
          ]
        ],
        "unison": [
          [
            "triple",
            0.4
          ],
          [
            "armLeg",
            0.4
          ],
          [
            "arms2",
            0.2
          ]
        ],
        "role": [
          [
            "R_FOUR",
            1
          ],
          [
            "R_MIX",
            1
          ],
          [
            "R_CROSS",
            1
          ]
        ]
      }
    }
  ],
  "rhythm": [
    {
      "from": 8,
      "to": 23,
      "patterns": [
        "x...x...",
        "x...x...",
        "x...x...",
        "x.......",
        "x...x...",
        "x...x...",
        "x...x...",
        "x.......",
        "x...x...",
        "x....x..",
        "x...x...",
        "x.......",
        "x...x...",
        "x...x...",
        "x...x...",
        "x......."
      ]
    },
    {
      "from": 24,
      "to": 51,
      "patterns": [
        "x...x...",
        "x...x...",
        "x..x....",
        "x.......",
        "x...x...",
        "x...x...",
        "x..x....",
        "x.......",
        "x...x...",
        "x...x...",
        "x...x...",
        "x.......",
        "x...x...",
        "x...x...",
        "x....x..",
        "x.......",
        "x...x...",
        "x...x...",
        "x...x...",
        "x.......",
        "x...x...",
        "x...x...",
        "x...x...",
        "x.......",
        "x...x...",
        "x...x...",
        "x.......",
        "x......."
      ]
    },
    {
      "from": 52,
      "to": 75,
      "patterns": [
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x....x..",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x...x...",
        "x.......",
        "x......."
      ]
    },
    {
      "from": 76,
      "to": 98,
      "patterns": [
        "x...x...",
        "x...x...",
        "x...x...",
        "x.......",
        "x...x...",
        "x...x...",
        "x.......",
        "x.......",
        "x...x...",
        "x...x...",
        "x...x...",
        "x.......",
        "x...x...",
        "x...x...",
        "x.......",
        "x.......",
        "x...x...",
        "x...x...",
        "x...x...",
        "x.......",
        "x..x....",
        "x.......",
        "x......."
      ]
    }
  ],
  "intro": [
    {
      "bar": 2,
      "beat": 1,
      "actions": [
        "L-UP"
      ]
    },
    {
      "bar": 2,
      "beat": 3,
      "actions": [
        "R-UP"
      ]
    },
    {
      "bar": 3,
      "beat": 1,
      "actions": [
        "L-UP"
      ]
    },
    {
      "bar": 3,
      "beat": 3,
      "actions": [
        "R-UP"
      ]
    },
    {
      "bar": 4,
      "beat": 1,
      "actions": [
        "L-OUT"
      ]
    },
    {
      "bar": 4,
      "beat": 3,
      "actions": [
        "R-OUT"
      ]
    },
    {
      "bar": 5,
      "beat": 1,
      "actions": [
        "L-OUT"
      ]
    },
    {
      "bar": 5,
      "beat": 3,
      "actions": [
        "R-OUT"
      ]
    },
    {
      "bar": 6,
      "beat": 1,
      "actions": [
        "L-KNEE"
      ]
    },
    {
      "bar": 6,
      "beat": 3,
      "actions": [
        "R-KNEE"
      ]
    },
    {
      "bar": 7,
      "beat": 1,
      "actions": [
        "L-KNEE"
      ]
    },
    {
      "bar": 7,
      "beat": 3,
      "actions": [
        "R-KNEE"
      ]
    }
  ],
  "specials": [
    {
      "bar": 51,
      "beat": 1,
      "mode": "unison",
      "label": "GROOVE MISSION",
      "actions": [
        "L-UP",
        "R-UP"
      ]
    },
    {
      "bar": 75,
      "beat": 1,
      "mode": "role",
      "label": "TEAM SHOW",
      "template": "R_FOUR"
    },
    {
      "bar": 83,
      "beat": 1,
      "mode": "unison",
      "label": "FINALE MISSION",
      "actions": [
        "L-UP",
        "R-UP",
        "L-KNEE"
      ]
    },
    {
      "bar": 91,
      "beat": 1,
      "mode": "role",
      "label": "TEAM SHOW",
      "template": "R_FOUR"
    },
    {
      "bar": 98,
      "beat": 1,
      "mode": "unison",
      "label": "GRAND FINALE!",
      "actions": [
        "L-UP",
        "R-UP"
      ]
    },
    {
      "bar": 99,
      "beat": 1,
      "mode": "unison",
      "label": "GRAND FINALE!",
      "actions": [
        "L-UP",
        "R-UP",
        "R-KNEE"
      ]
    }
  ]
};

export default SONG;
