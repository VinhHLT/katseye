// Cấu hình ứng dụng
const CONFIG = {
  NODES_FILE: 'prop/nodes_simplified.geojson',
  EDGES_FILE: 'prop/edges_dynamic.geojson',
  MAP_CENTER: [21.0065, 105.857],
  MAP_ZOOM: 14,
  DISTRICT_BOUNDS: {
    sw: [20.985, 105.835],
    ne: [21.040, 105.890]
  },
  FETCH_TIMEOUT: 10000,
  COLORS: {
    normal: '#3b82f6',
    oneway: '#22c55e',
    trafficHeavy: '#ef4444',    // Đỏ - Tắc nặng (≥0.7)
    trafficMedium: '#f97316',   // Cam đậm - Tắc vừa (0.4-0.7)
    trafficLight: '#fbbf24',    // Vàng - Tắc nhẹ (0.3-0.4)
    flooded: '#8b5cf6',         // Tím - Ngập
    floodedAndJam: '#92400e',   // Nâu đậm - Ngập + Tắc
    banned: '#dc2626',          // Đỏ đậm - Cấm
    route: '#FFD700',
    selected: '#4ade80'
  },
  MARKER_ICONS: {
    default: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    defaultRetina: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    selected: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
    shadow: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png'
  }
};
