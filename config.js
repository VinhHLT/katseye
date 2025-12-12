// Cấu hình ứng dụng
const CONFIG = {
  NODES_FILE: 'prop/prop2/nodes_simplified.geojson',
  EDGES_FILE: 'prop/prop2/edges_simplified.geojson',
  MAP_CENTER: [21.0065, 105.857],
  MAP_ZOOM: 14,
  DISTRICT_BOUNDS: {
    sw: [20.985, 105.835],
    ne: [21.040, 105.890]
  },
  FETCH_TIMEOUT: 10000,
  COLORS: {
    normal: '#b0deff',          // Xanh biển sáng pastel
    oneway: '#b0deff',
    trafficLight: '#ffd966',    // Vàng pastel - Tắc nhẹ (0.3-0.4)
    trafficMedium: '#ffb366',   // Cam pastel - Tắc vừa (0.4-0.7)
    trafficHeavy: '#ffb366',    // Cam pastel - Tắc nặng (≥0.7)
    flooded: '#a8d8ff',         // Xanh nhạt - Ngập
    floodedAndJam: '#ff9999',   // Đỏ nhạt - Ngập + Tắc
    banned: '#ff6b6b',          // Đỏ pastel - Cấm
    route: '#00d4ff',           // Xanh biển neon - Đường tối ưu (Astar)
    selected: '#4ade80'
  },
  MARKER_ICONS: {
    default: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
    defaultRetina: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
    selected: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-green.png',
    shadow: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png'
  }
};
