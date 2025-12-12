// Render bản đồ và các thành phần

let map = null;
let markersLayer = null;
let edgesLayer = null;
let routeLayer = null;

function initMap() {
  // Khởi tạo bản đồ Leaflet
  map = L.map('map', {
    zoomControl: false,
    maxBounds: [CONFIG.DISTRICT_BOUNDS.sw, CONFIG.DISTRICT_BOUNDS.ne],
    maxBoundsViscosity: 0.7
  }).setView(CONFIG.MAP_CENTER, CONFIG.MAP_ZOOM);
  
  // Thêm tile layer
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© OpenStreetMap'
  }).addTo(map);
  
  // Thêm zoom control
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  
  // Tạo layers
  edgesLayer = L.layerGroup().addTo(map);
  markersLayer = L.layerGroup().addTo(map);
  routeLayer = L.layerGroup().addTo(map);
  
  console.log('✓ Bản đồ đã được khởi tạo');
}

function renderEdges(edges) {
  edgesLayer.clearLayers();
  
  edges.forEach(edge => {
    const coords = edge.geometry.coordinates.map(c => [c[1], c[0]]);
    const props = edge.properties;
    
    // Chọn màu và style dựa trên trạng thái
    let color = CONFIG.COLORS.normal;
    let weight = 3;
    let opacity = 0.6;
    let className = '';
    let dashArray = null;
    
    if (props.banned) {
      color = CONFIG.COLORS.banned;
      weight = 5;
      opacity = 0.9;
    } else if (props.flooded) {
      color = CONFIG.COLORS.flooded;
      weight = 5;
      opacity = 0.9;
      className = 'flooded-line';
      dashArray = '10, 5';
    } else if (props.traffic >= 0.6) {
      color = CONFIG.COLORS.traffic;
      weight = 4;
      opacity = 0.9;
      className = 'traffic-line';
    } else if (props.oneway) {
      color = CONFIG.COLORS.oneway;
    }
    
    const options = {
      color: color,
      weight: weight,
      opacity: opacity,
      className: className
    };
    
    if (dashArray) {
      options.dashArray = dashArray;
    }
    
    const polyline = L.polyline(coords, options);
    
    // Popup thông tin
    const info = `
      <strong>Đường ${props.highway || 'N/A'}</strong><br>
      Dài: ${props.length?.toFixed(0) || 'N/A'} m<br>
      Traffic: ${((props.traffic || 0) * 100).toFixed(0)}%<br>
      ${props.oneway ? '🔄 Một chiều' : '↔️ Hai chiều'}<br>
      ${props.flooded ? '💧 Ngập nước' : ''}<br>
      ${props.banned ? '🚫 Bị cấm' : ''}
    `;
    polyline.bindPopup(info);
    
    edgesLayer.addLayer(polyline);
  });
  
  console.log(`✓ Đã vẽ ${edges.length} đoạn đường`);
}

function renderNodes(nodes, onNodeClick) {
  markersLayer.clearLayers();
  
  const defaultIcon = L.icon({
    iconUrl: CONFIG.MARKER_ICONS.default,
    iconRetinaUrl: CONFIG.MARKER_ICONS.defaultRetina,
    shadowUrl: CONFIG.MARKER_ICONS.shadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -28]
  });
  
  // Chỉ hiển thị một số nodes để tránh quá tải
  const step = Math.max(1, Math.floor(nodes.length / 200)); // Hiển thị ~200 nodes
  
  nodes.forEach((node, index) => {
    if (index % step !== 0) return; // Skip để giảm số marker
    
    const coords = [node.properties.lat, node.properties.lon];
    const marker = L.marker(coords, { icon: defaultIcon });
    
    marker.bindPopup(`
      <strong>Node ${node.properties.osmid}</strong><br>
      Click để chọn làm điểm đi/đến
    `);
    
    marker.on('click', () => {
      if (onNodeClick) onNodeClick(node);
    });
    
    markersLayer.addLayer(marker);
  });
  
  console.log(`✓ Đã vẽ ~${Math.ceil(nodes.length / step)} nodes`);
}

function renderRoute(pathNodes, pathEdges) {
  routeLayer.clearLayers();
  
  if (!pathNodes || pathNodes.length === 0) return;
  
  const { nodeMap } = getGraphData();
  
  // Vẽ các edges trên đường đi với animation xanh biển lấp lánh
  pathEdges.forEach((edge, idx) => {
    const coords = edge.geometry.coordinates.map(c => [c[1], c[0]]);
    const polyline = L.polyline(coords, {
      color: CONFIG.COLORS.route,
      weight: 7,
      opacity: 1,
      className: 'route-line'
    });
    
    polyline.bindPopup(`🛣️ Đoạn ${idx + 1}/${pathEdges.length}`);
    routeLayer.addLayer(polyline);
  });
  
  // Highlight nodes đầu và cuối
  const selectedIcon = L.icon({
    iconUrl: CONFIG.MARKER_ICONS.selected,
    shadowUrl: CONFIG.MARKER_ICONS.shadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
  });
  
  const startNode = nodeMap.get(pathNodes[0]);
  const endNode = nodeMap.get(pathNodes[pathNodes.length - 1]);
  
  if (startNode) {
    const marker = L.marker(
      [startNode.properties.lat, startNode.properties.lon],
      { icon: selectedIcon }
    ).bindPopup('Điểm bắt đầu');
    routeLayer.addLayer(marker);
  }
  
  if (endNode) {
    const marker = L.marker(
      [endNode.properties.lat, endNode.properties.lon],
      { icon: selectedIcon }
    ).bindPopup('Điểm kết thúc');
    routeLayer.addLayer(marker);
  }
  
  // Fit bounds
  const allCoords = pathEdges.flatMap(e => 
    e.geometry.coordinates.map(c => [c[1], c[0]])
  );
  if (allCoords.length > 0) {
    map.fitBounds(allCoords, { padding: [50, 50] });
  }
  
  console.log(`✓ Đã vẽ route với ${pathNodes.length} nodes`);
}

function clearRoute() {
  routeLayer.clearLayers();
}
