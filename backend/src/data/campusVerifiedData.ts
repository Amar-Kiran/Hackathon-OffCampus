// Verified OpenStreetMap boundary & internal pedestrian pathways for IIIT RGUKT RK Valley (way/829050695)
export const CAMPUS_BOUNDS = {
  minLat: 14.329112,
  minLng: 78.52536,
  maxLat: 14.340666,
  maxLng: 78.545482,
};

export const CAMPUS_BOUNDARY_POLYGON: Array<[number, number]> = [[14.329112, 78.527495], [14.332501, 78.527849], [14.332698, 78.526733], [14.333821, 78.526443], [14.333946, 78.526121], [14.33537, 78.526486], [14.336648, 78.52654], [14.336721, 78.52536], [14.338467, 78.525542], [14.338291, 78.52684], [14.33854, 78.52757], [14.339944, 78.527731], [14.340297, 78.528299], [14.339912, 78.530273], [14.339169, 78.530971], [14.33879, 78.531893], [14.339715, 78.534265], [14.339871, 78.534501], [14.340105, 78.535488], [14.340666, 78.538867], [14.340084, 78.5392], [14.33986, 78.539929], [14.339684, 78.54236], [14.339174, 78.544398], [14.33642, 78.544403], [14.336248, 78.545482], [14.334637, 78.545455], [14.334128, 78.543899], [14.334053, 78.543661], [14.333894, 78.543137], [14.333577, 78.542526], [14.333047, 78.541732], [14.332953, 78.541195], [14.333067, 78.540423], [14.333229, 78.539908], [14.333234, 78.539409], [14.333, 78.538862], [14.332735, 78.538701], [14.331638, 78.538513], [14.331155, 78.538181], [14.3309, 78.53788], [14.330313, 78.536491], [14.330089, 78.53589], [14.329907, 78.535021], [14.329949, 78.531888], [14.330001, 78.529866], [14.329809, 78.528863], [14.32933, 78.528176], [14.329143, 78.527725], [14.329112, 78.527495]];

function distToSegmentMeters(pLat: number, pLng: number, aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dx = bLat - aLat;
  const dy = bLng - aLng;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((pLat - aLat) * dx + (pLng - aLng) * dy) / lenSq));
  const projLat = aLat + t * dx;
  const projLng = aLng + t * dy;
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(projLat - pLat);
  const dLng = toRad(projLng - pLng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(pLat)) * Math.cos(toRad(projLat)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isPointInsideCampus(lat: number, lng: number): boolean {
  let inside = false;
  let minEdgeDist = Infinity;
  for (let i = 0, j = CAMPUS_BOUNDARY_POLYGON.length - 1; i < CAMPUS_BOUNDARY_POLYGON.length; j = i++) {
    const [yi, xi] = CAMPUS_BOUNDARY_POLYGON[i];
    const [yj, xj] = CAMPUS_BOUNDARY_POLYGON[j];
    const intersect = (yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
    const edgeDist = distToSegmentMeters(lat, lng, yi, xi, yj, xj);
    if (edgeDist < minEdgeDist) minEdgeDist = edgeDist;
  }
  return inside || minEdgeDist <= 25;
}

export interface CampusPathwayRecord {
  id: string;
  name: string;
  points: Array<[number, number]>;
  isVerified: boolean;
}

export const demoCampusPathways: CampusPathwayRecord[] = [
  {
    "id": "path-368451874",
    "name": "Campus Pathway #368451874",
    "points": [
      [
        14.330016,
        78.53631
      ],
      [
        14.333172,
        78.536161
      ],
      [
        14.334691,
        78.536089
      ],
      [
        14.337013,
        78.535933
      ],
      [
        14.337677,
        78.535888
      ],
      [
        14.338569,
        78.535884
      ],
      [
        14.339448,
        78.53584
      ],
      [
        14.339744,
        78.535825
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-368451875",
    "name": "Campus Pathway #368451875",
    "points": [
      [
        14.333455,
        78.541182
      ],
      [
        14.334986,
        78.541096
      ],
      [
        14.335774,
        78.541062
      ],
      [
        14.336618,
        78.541012
      ],
      [
        14.337977,
        78.540925
      ],
      [
        14.337801,
        78.537789
      ],
      [
        14.337677,
        78.535888
      ],
      [
        14.337406,
        78.530766
      ],
      [
        14.33727,
        78.528618
      ],
      [
        14.337116,
        78.525723
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-858011054",
    "name": "Campus Pathway #858011054",
    "points": [
      [
        14.334986,
        78.541096
      ],
      [
        14.334886,
        78.539805
      ],
      [
        14.334884,
        78.539772
      ],
      [
        14.33481,
        78.538485
      ],
      [
        14.334802,
        78.538342
      ],
      [
        14.334739,
        78.537213
      ],
      [
        14.334699,
        78.536277
      ],
      [
        14.334691,
        78.536089
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-858011055",
    "name": "Campus Pathway #858011055",
    "points": [
      [
        14.333172,
        78.536161
      ],
      [
        14.333198,
        78.536644
      ],
      [
        14.333229,
        78.537274
      ],
      [
        14.333296,
        78.538576
      ],
      [
        14.333359,
        78.5396
      ],
      [
        14.333373,
        78.539846
      ],
      [
        14.333405,
        78.540411
      ],
      [
        14.333455,
        78.541182
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-858011056",
    "name": "GUEST HOUSE ROAD",
    "points": [
      [
        14.332024,
        78.536697
      ],
      [
        14.333198,
        78.536644
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-858011057",
    "name": "Campus Pathway #858011057",
    "points": [
      [
        14.333229,
        78.537274
      ],
      [
        14.333986,
        78.537238
      ],
      [
        14.334739,
        78.537213
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-858011058",
    "name": "Campus Pathway #858011058",
    "points": [
      [
        14.33481,
        78.538485
      ],
      [
        14.334057,
        78.538528
      ],
      [
        14.333296,
        78.538576
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-858011059",
    "name": "Campus Pathway #858011059",
    "points": [
      [
        14.334884,
        78.539772
      ],
      [
        14.334114,
        78.539798
      ],
      [
        14.333373,
        78.539846
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-858011063",
    "name": "Campus Pathway #858011063",
    "points": [
      [
        14.335664,
        78.538989
      ],
      [
        14.335694,
        78.539745
      ],
      [
        14.335544,
        78.539742
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-858011064",
    "name": "Campus Pathway #858011064",
    "points": [
      [
        14.334802,
        78.538342
      ],
      [
        14.335257,
        78.538323
      ],
      [
        14.335262,
        78.538113
      ],
      [
        14.335335,
        78.537884
      ],
      [
        14.335447,
        78.537821
      ],
      [
        14.335616,
        78.537775
      ],
      [
        14.335899,
        78.537871
      ],
      [
        14.335957,
        78.538041
      ],
      [
        14.336023,
        78.538468
      ],
      [
        14.335964,
        78.538761
      ],
      [
        14.335854,
        78.538926
      ],
      [
        14.335664,
        78.538989
      ],
      [
        14.335492,
        78.538946
      ],
      [
        14.335357,
        78.538833
      ],
      [
        14.335273,
        78.538601
      ],
      [
        14.335257,
        78.538323
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-858011065",
    "name": "Campus Pathway #858011065",
    "points": [
      [
        14.334699,
        78.536277
      ],
      [
        14.335415,
        78.536254
      ],
      [
        14.335616,
        78.537775
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-858020959",
    "name": "Campus Pathway #858020959",
    "points": [
      [
        14.338569,
        78.535884
      ],
      [
        14.338602,
        78.536531
      ],
      [
        14.338664,
        78.537726
      ],
      [
        14.338698,
        78.538388
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-858020960",
    "name": "Campus Pathway #858020960",
    "points": [
      [
        14.338664,
        78.537726
      ],
      [
        14.337801,
        78.537789
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-1377973667",
    "name": "Campus Pathway #1377973667",
    "points": [
      [
        14.334986,
        78.541096
      ],
      [
        14.335131,
        78.54214
      ],
      [
        14.334643,
        78.542204
      ],
      [
        14.334665,
        78.543271
      ],
      [
        14.33467,
        78.543377
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-1377973952",
    "name": "Campus Pathway #1377973952",
    "points": [
      [
        14.335694,
        78.539745
      ],
      [
        14.335774,
        78.541062
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-1377974629",
    "name": "Campus Pathway #1377974629",
    "points": [
      [
        14.336618,
        78.541012
      ],
      [
        14.336677,
        78.542071
      ],
      [
        14.336705,
        78.542294
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-1377974630",
    "name": "Campus Pathway #1377974630",
    "points": [
      [
        14.335131,
        78.54214
      ],
      [
        14.336119,
        78.54211
      ],
      [
        14.336211,
        78.543225
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-1377974631",
    "name": "Campus Pathway #1377974631",
    "points": [
      [
        14.336677,
        78.542071
      ],
      [
        14.336119,
        78.54211
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-1377974632",
    "name": "Campus Pathway #1377974632",
    "points": [
      [
        14.336075,
        78.53974
      ],
      [
        14.335694,
        78.539745
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-1377974633",
    "name": "Campus Pathway #1377974633",
    "points": [
      [
        14.336163,
        78.538429
      ],
      [
        14.336023,
        78.538468
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-1378018833",
    "name": "Campus Pathway #1378018833",
    "points": [
      [
        14.335899,
        78.537871
      ],
      [
        14.336373,
        78.537895
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-1378019027",
    "name": "Campus Pathway #1378019027",
    "points": [
      [
        14.338698,
        78.538388
      ],
      [
        14.338816,
        78.539186
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-1378305364",
    "name": "Campus Pathway #1378305364",
    "points": [
      [
        14.336163,
        78.538429
      ],
      [
        14.337331,
        78.538006
      ],
      [
        14.336373,
        78.537895
      ]
    ],
    "isVerified": true
  },
  {
    "id": "path-1378834520",
    "name": "Campus Pathway #1378834520",
    "points": [
      [
        14.337331,
        78.538006
      ],
      [
        14.337801,
        78.537789
      ]
    ],
    "isVerified": true
  }
];
