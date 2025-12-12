// Ứng dụng bản đồ Hai Bà Trưng với A*

let selectedNodes = [];
let currentRoute = null;
let isFloodEnabled = false;
let isBanEnabled = false; // đang ở chế độ cấm (cho phép click)
let isJamEnabled = false;
let isPeakHour = false; // giờ cao điểm (true) hay thấp điểm (false)
let map, markersLayer, nodesLayer, edgesLayer, routeLayer, warningsLayer, highlightLayer;
let currentTab = 'user';
let nodesData, edgesData, graphData;

// Chế độ click tự động tìm đường (MẶC ĐỊNH BẬT)
let isAutoRouteMode = true;
let autoClickCount = 0;
let autoClickMarkers = [];

// Load Leaflet
async function loadLeaflet() {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
  document.head.appendChild(css);
  
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = resolve;
    script.onerror = reject;
    document.body.appendChild(script);
  });
}

// Load dữ liệu
async function loadData() {
  console.log('Đang tải dữ liệu...');
  
  const nodesResponse = await fetchWithTimeout(CONFIG.NODES_FILE);
  const nodesJson = await nodesResponse.json();
  nodesData = nodesJson.features;
  console.log(`✓ Đã tải ${nodesData.length} nodes`);
  
  const edgesResponse = await fetchWithTimeout(CONFIG.EDGES_FILE);
  const edgesJson = await edgesResponse.json();
  edgesData = edgesJson.features;
  
  // Reset sạch trạng thái ban đầu: không cấm, không ngập, không tắc
  edgesData.forEach(edge => {
    edge.properties.banned = false;
    edge.properties.isManualBan = false;
    edge.properties.flooded = false;
    edge.properties.traffic = 0;
    edge.properties.isManualJam = false;
  });
  
  console.log(`✓ Đã tải ${edgesData.length} edges (reset: banned/flooded/tắc = 0)`);
  
  graphData = buildGraph(nodesData, edgesData);
  console.log(`✓ Đã xây dựng graph với ${graphData.graph.size} nodes`);
}

// Khởi tạo bản đồ
function initMap() {
  map = L.map('map', {
    zoomControl: false,
    maxBounds: [CONFIG.DISTRICT_BOUNDS.sw, CONFIG.DISTRICT_BOUNDS.ne],
    maxBoundsViscosity: 0.7
  }).setView(CONFIG.MAP_CENTER, CONFIG.MAP_ZOOM);
  
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© OpenStreetMap'
  }).addTo(map);
  
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  
  edgesLayer = L.layerGroup().addTo(map);
  markersLayer = L.layerGroup().addTo(map);
  nodesLayer = L.layerGroup().addTo(map);
  routeLayer = L.layerGroup().addTo(map);
  warningsLayer = L.layerGroup().addTo(map);
  highlightLayer = L.layerGroup().addTo(map);
  
  // Thêm click handler cho chế độ tự động
  map.on('click', handleAutoRouteClick);
  
  console.log('✓ Bản đồ đã khởi tạo');
}

// Vẽ edges; mặc định ẩn các đường bình thường để chỉ hiển thị đường cấm/lụt/tắc
function renderEdges(edges, showNormalEdges = false, enableBanClick = false) {
  edgesLayer.clearLayers();
  warningsLayer.clearLayers();
  
  let renderedCount = 0;
  let skippedCount = 0;
  
  edges.forEach(edge => {
    const coords = edge.geometry.coordinates.map(c => [c[1], c[0]]);
    const props = edge.properties;
    
    let color = CONFIG.COLORS.normal;
    let weight = 3;
    let opacity = 0.6;
    let className = '';
    let dashArray = null;
    
    const isBanned = props.banned || props.isManualBan;
    const isFlooded = props.flooded;
    const traffic = props.traffic || 0;
    const isJammed = traffic >= 0.3;

    const isSpecial = isBanned || isFlooded || isJammed;

    // Ẩn đường thường khi không ở chế độ cấm
    if (!showNormalEdges && !enableBanClick && !isSpecial) {
      skippedCount++;
      return; // bỏ qua đường thường
    }
    
    renderedCount++;

    if (isBanned) {
      color = CONFIG.COLORS.banned;
      weight = 6;
      opacity = 1;
    } else if (isFlooded && isJammed) {
      // Vừa ngập vừa tắc
      color = CONFIG.COLORS.floodedAndJam;
      weight = 6;
      opacity = 0.95;
      className = 'flooded-line';
      dashArray = '10, 5';
    } else if (isFlooded) {
      color = CONFIG.COLORS.flooded;
      weight = 5;
      opacity = 0.9;
      className = 'flooded-line';
      dashArray = '10, 5';
    } else if (traffic >= 0.7) {
      // Tắc nặng
      color = CONFIG.COLORS.trafficHeavy;
      weight = 5;
      opacity = 0.95;
      className = 'traffic-line';
    } else if (traffic >= 0.4) {
      // Tắc vừa
      color = CONFIG.COLORS.trafficMedium;
      weight = 4;
      opacity = 0.9;
      className = 'traffic-line';
    } else if (traffic >= 0.3) {
      // Tắc nhẹ
      color = CONFIG.COLORS.trafficLight;
      weight = 3;
      opacity = 0.85;
    } else if (props.oneway) {
      color = CONFIG.COLORS.oneway;
    }
    
    const options = { color, weight, opacity, className };
    if (dashArray) options.dashArray = dashArray;
    
    const polyline = L.polyline(coords, options);
    
    // Popup
    const banStatus = isBanned ? '🚫 Bị cấm' : '';
    let jamStatus = '';
    if (traffic >= 0.7) {
      jamStatus = '🔴 Tắc nặng';
    } else if (traffic >= 0.4) {
      jamStatus = '🟠 Tắc vừa';
    } else if (traffic >= 0.3) {
      jamStatus = '🟡 Tắc nhẹ';
    }
    
    const lanesInfo = props.lanes ? `🛳 ${props.lanes} làn` : '';
    const maxspeedInfo = props.maxspeed ? `🚗 ${props.maxspeed} km/h` : '';
    
    polyline.bindPopup(`
      <strong>Đường ${props.highway || 'N/A'}</strong><br>
      ${props.name ? `📍 ${props.name}<br>` : ''}
      Dài: ${props.length?.toFixed(0) || 'N/A'} m | ${lanesInfo} ${maxspeedInfo}<br>
      ${props.oneway ? '🔄 Một chiều' : '↔️ Hai chiều'}<br>
      ${props.flooded ? '💧 Ngập nước' : ''}<br>
      ${banStatus}<br>
      ${jamStatus}
    `);
    
    // Click để toggle cấm
    if (enableBanClick) {
      polyline.on('click', () => {
        toggleEdgeBan(edge);
      });
    }
    
    edgesLayer.addLayer(polyline);
  });
  console.log(`✓ Đã vẽ ${renderedCount}/${edges.length} edges (bỏ qua ${skippedCount})`);
}

// Vẽ nodes - hiển thị toàn bộ để chọn (~700 nodes)
function renderNodes(nodes, onNodeClick) {
  // Chỉ hiển thị node khi đang ở tab admin và không trong chế độ cấm
  if (currentTab !== 'admin') {
    nodesLayer.clearLayers();
    return;
  }

  nodesLayer.clearLayers();

  // Khi đang ở chế độ cấm đường, không vẽ node để tránh click nhầm
  if (isBanEnabled) {
    return;
  }
  
  const selectedIcon = L.icon({
    iconUrl: CONFIG.MARKER_ICONS.selected,
    shadowUrl: CONFIG.MARKER_ICONS.shadow,
    iconSize: [32, 48],
    iconAnchor: [16, 48],
    popupAnchor: [1, -34]
  });
  
  // CHỈ hiển thị các node đã chọn
  selectedNodes.forEach(node => {
    const coords = [node.properties.lat, node.properties.lon];
    const marker = L.marker(coords, { icon: selectedIcon });
    marker.bindPopup(`<strong>✓ Đã chọn</strong><br>Node ${node.properties.osmid}`);
    nodesLayer.addLayer(marker);
  });
  
  // Thêm markers để có thể click chọn (hiển thị toàn bộ)
  nodes.forEach(node => {
    const coords = [node.properties.lat, node.properties.lon];
    const marker = L.circleMarker(coords, {
      radius: 8,
      fillColor: '#4ade80',
      color: '#fff',
      weight: 2,
      opacity: 0.7,
      fillOpacity: 0.5
    });
    
    marker.bindPopup(`<strong>Chọn điểm này?</strong><br>Node ${node.properties.osmid}`);
    marker.on('click', () => { 
      console.log('Clicked node:', node.properties.osmid);
      if (onNodeClick) onNodeClick(node); 
    });
    nodesLayer.addLayer(marker);
  });

  console.log(`✓ Hiển thị ${selectedNodes.length} điểm đã chọn + ${nodes.length} điểm có thể chọn`);
}

// Vẽ route
function renderRoute(pathNodes, pathEdges) {
  routeLayer.clearLayers();
  
  console.log('=== RENDER ROUTE ===');
  console.log('Path nodes:', pathNodes.length);
  console.log('Path edges:', pathEdges.length);
  
  if (!pathNodes || pathNodes.length === 0) {
    console.warn('Không có nodes để vẽ');
    return;
  }
  
  if (pathEdges && pathEdges.length > 0) {
    pathEdges.forEach((edge, idx) => {
      // Chuyển đổi [lon, lat] -> [lat, lon] cho Leaflet
      const coords = edge.geometry.coordinates.map(coord => {
        if (Array.isArray(coord[0])) {
          return [coord[0][1], coord[0][0]];
        }
        return [coord[1], coord[0]];
      });
      
      // Tạo polyline với màu xanh biển và hiệu ứng lấp lánh
      const polyline = L.polyline(coords, { 
        color: CONFIG.COLORS.route,
        weight: 7, 
        opacity: 1,
        className: 'route-line'
      });
      polyline.bindPopup(`🛣️ Đoạn ${idx + 1}/${pathEdges.length}`);
      routeLayer.addLayer(polyline);
    });
    
    console.log('✓ Đã thêm', pathEdges.length, 'polylines với hiệu ứng lấp lánh');
  }
  
  const selectedIcon = L.icon({
    iconUrl: CONFIG.MARKER_ICONS.selected,
    shadowUrl: CONFIG.MARKER_ICONS.shadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
  });
  
  const startNode = graphData.nodeMap.get(pathNodes[0]);
  const endNode = graphData.nodeMap.get(pathNodes[pathNodes.length - 1]);
  
  if (startNode) {
    const marker = L.marker([startNode.properties.lat, startNode.properties.lon], { icon: selectedIcon });
    marker.bindPopup('🟢 Điểm bắt đầu');
    routeLayer.addLayer(marker);
  }
  
  if (endNode) {
    const marker = L.marker([endNode.properties.lat, endNode.properties.lon], { icon: selectedIcon });
    marker.bindPopup('🔴 Điểm kết thúc');
    routeLayer.addLayer(marker);
  }
  
  if (pathEdges && pathEdges.length > 0) {
    const allCoords = pathEdges.flatMap(e => e.geometry.coordinates.map(c => [c[1], c[0]]));
    if (allCoords.length > 0) {
      map.fitBounds(allCoords, { padding: [50, 50] });
    }
  }
  
  console.log(`✓ Đã vẽ route`);
}

function clearRoute() {
  routeLayer.clearLayers();
}

// Xử lý chọn node
function handleNodeClick(node) {
  if (isBanEnabled) return; // tránh click nhầm node khi đang cấm đường

  const osmid = node.properties.osmid;
  const index = selectedNodes.findIndex(n => n.properties.osmid === osmid);
  
  console.log('handleNodeClick:', osmid);
  
  if (index >= 0) {
    selectedNodes.splice(index, 1);
  } else {
    if (selectedNodes.length >= 2) {
      selectedNodes.shift();
    }
    selectedNodes.push(node);
  }
  
  console.log('Selected:', selectedNodes.map(n => n.properties.osmid));
  
  renderNodes(nodesData, handleNodeClick);
  updateUI();
  
  if (selectedNodes.length === 2) {
    findRoute();
  } else {
    clearRoute();
  }
}

// Tìm đường bằng A*
function findRoute() {
  if (selectedNodes.length !== 2) return;
  
  const startNode = selectedNodes[0];
  const endNode = selectedNodes[1];
  
  console.log('=== TÌM ĐƯỜNG ===');
  console.log('From:', startNode.properties.osmid);
  console.log('To:', endNode.properties.osmid);
  console.log('Conditions:', { flood: isFloodEnabled, ban: isBanEnabled, jam: isJamEnabled });
  
  updateStatus('⏳ Đang tính đường bằng A*...');
  
  let result = astar(
    startNode.properties.osmid,
    endNode.properties.osmid,
    graphData.graph,
    graphData.nodeMap
  );
  
  console.log('A* result:', result);
  
  if (!result) {
    const msg = '❌ Không tìm thấy đường đi! Có thể do đường cấm/đang ngập hoặc không có kết nối.';
    updateStatus(msg);
    clearRoute();
    alert(msg);
    return;
  }

  // Phòng hờ: nếu kết quả vẫn chứa đường cấm, coi như không hợp lệ
  const blockedInRoute = result.edges.filter(e => e.properties.banned || e.properties.isManualBan);
  if (blockedInRoute.length > 0) {
    console.warn('Kết quả chứa đường cấm, coi như không có đường hợp lệ.', blockedInRoute.length);
    const msg = '❌ Không tìm thấy đường hợp lệ vì đi qua đường cấm.';
    updateStatus(msg);
    clearRoute();
    alert(msg);
    return;
  }
  
  // Logic cho traffic jam - Tìm đường vòng nếu có
  if (isJamEnabled) {
    console.log('🚗 Kiểm tra đường tắc...');
    
    // Kiểm tra xem đường đi có đi qua đường tắc không
    const jammedEdgesInRoute = result.edges.filter(edge => edge.properties.traffic >= 0.6);
    
    if (jammedEdgesInRoute.length > 0) {
      console.log(`⚠️ Phát hiện ${jammedEdgesInRoute.length} đoạn đường tắc trong route!`);
      jammedEdgesInRoute.forEach(e => {
        console.log('  - Đường tắc:', e.properties.highway || e.properties.osmid);
      });
      
      console.log('🔄 Tìm đường vòng tránh tắc...');
      
      // Backup cost_factor
      const backupCosts = new Map();
      edgesData.forEach(edge => {
        backupCosts.set(edge, edge.properties.cost_factor);
        // Tăng trọng số đường tắc x50
        if (edge.properties.traffic >= 0.6) {
          edge.properties.cost_factor = (edge.properties.cost_factor || 1) * 50;
        }
      });
      
      // Rebuild và tính lại
      graphData = buildGraph(nodesData, edgesData, false);
      
      const newResult = astar(
        startNode.properties.osmid,
        endNode.properties.osmid,
        graphData.graph,
        graphData.nodeMap
      );
      
      if (newResult) {
        const stillHasJam = newResult.edges.some(e => e.properties.traffic >= 0.6);
        if (!stillHasJam) {
          console.log('✅ Tìm thấy đường vòng (tránh tắc)!');
          console.log(`  Đường cũ (qua tắc): ${result.distance.toFixed(0)}m`);
          console.log(`  Đường vòng: ${newResult.distance.toFixed(0)}m`);
          console.log(`  Tăng thêm: +${(newResult.distance - result.distance).toFixed(0)}m`);
          const oldDist = result.distance;
          result = newResult;
          updateStatus(`🔄 Đã tìm đường vòng\n⚠️ Tránh ${jammedEdgesInRoute.length} đoạn tắc\n📏 Tăng thêm: +${formatDistance(newResult.distance - oldDist)}`);
        } else {
          console.log('⚠️ Không tránh được, giữ đường cũ');
          updateStatus('⚠️ Có tắc nhưng không có đường vòng tốt hơn');
        }
      }
      
      // Restore cost_factor
      edgesData.forEach(edge => {
        edge.properties.cost_factor = backupCosts.get(edge);
      });
      graphData = buildGraph(nodesData, edgesData, false);
    } else {
      console.log('✓ Không có đường tắc trên route này');
    }
  }
  
  currentRoute = result;
  
  console.log('Path:', result.path.length, 'nodes');
  console.log('Edges:', result.edges.length);
  console.log('Distance:', result.distance, 'meters');
  
  // Tính travel time dựa trên maxspeed và traffic
  let totalTime = 0; // phút
  result.edges.forEach(edge => {
    const length = edge.properties.length || 0; // mét
    const maxspeed = parseFloat(edge.properties.maxspeed) || 30; // km/h, mặc định 30
    const traffic = edge.properties.traffic || 0;
    
    // Tốc độ thực tế = maxspeed × (1 - traffic×0.7)
    // Ví dụ: traffic=0.8 → giảm 56% tốc độ
    const actualSpeed = maxspeed * (1 - traffic * 0.7);
    const timeHours = (length / 1000) / actualSpeed; // giờ
    totalTime += timeHours * 60; // chuyển sang phút
  });
  
  renderRoute(result.path, result.edges);
  
  const distance = formatDistance(result.distance);
  const duration = formatDuration(totalTime * 60); // formatDuration nhận giây
  const avgSpeed = (result.distance / 1000) / (totalTime / 60); // km/h
  const msg = `✅ Thành công!\n📏 Khoảng cách: ${distance}\n⏱️ Thời gian: ${duration} (${avgSpeed.toFixed(1)} km/h)\n📍 Qua ${result.path.length} điểm`;
  updateStatus(msg);
  
  console.log('=== HOÀN THÀNH ===');
  console.log(`Travel time: ${totalTime.toFixed(1)} phút (avg ${avgSpeed.toFixed(1)} km/h)`);
  
  // Nếu đang ở chế độ tự động, reset để click tiếp
  if (isAutoRouteMode) {
    console.log('🔄 Reset auto-route mode cho lần tìm tiếp theo');
    // Xóa markers cũ
    autoClickMarkers.forEach(m => {
      try { markersLayer.removeLayer(m); } catch(e) {}
    });
    autoClickMarkers = [];
    selectedNodes = [];
    autoClickCount = 0;
  }
}

// Cập nhật UI
function updateUI() {
  const badge = document.getElementById('selectionBadge');
  const text = document.getElementById('selectionText');
  
  if (selectedNodes.length === 0) {
    badge.textContent = '⭕ 0/2 điểm';
    badge.className = 'badge';
    text.textContent = 'Click vào bất kỳ điểm xanh nào trên bản đồ để bắt đầu';
  } else if (selectedNodes.length === 1) {
    badge.textContent = '🎯 1/2 điểm';
    badge.className = 'badge';
    text.textContent = `✓ Điểm A: #${selectedNodes[0].properties.osmid}\n🔍 Chọn điểm B để tìm đường`;
    text.style.whiteSpace = 'pre-line';
  } else {
    badge.textContent = '✅ 2/2 điểm';
    badge.className = 'badge success';
    text.textContent = `🅰️ Điểm A: #${selectedNodes[0].properties.osmid}\n🅱️ Điểm B: #${selectedNodes[1].properties.osmid}`;
    text.style.whiteSpace = 'pre-line';
  }
}

function updateStatus(message) {
  const elem = document.getElementById('distanceText');
  elem.textContent = message;
  elem.style.whiteSpace = 'pre-line';
  elem.style.lineHeight = '1.6';
  elem.style.color = message.includes('✅') ? '#4ade80' : (message.includes('⚠️') ? '#fbbf24' : '#9fb0c6');
  
  // Cập nhật floating info nếu là thông tin đường
  if (message.includes('📏')) {
    const floatingInfo = document.getElementById('floatingInfo');
    floatingInfo.classList.add('active');
    
    // Parse thông tin từ message
    const distMatch = message.match(/📏 Khoảng cách: ([^\n]+)/);
    const timeMatch = message.match(/⏱️ Thời gian: ([^\n]+)/);
    const speedMatch = message.match(/km\/h\)/);
    
    if (distMatch) document.getElementById('infoDistance').textContent = distMatch[1];
    if (timeMatch) {
      const timeText = timeMatch[1].split('(')[0].trim();
      document.getElementById('infoTime').textContent = timeText;
    }
    if (message.match(/(\d+\.?\d*) km\/h/)) {
      const speed = message.match(/(\d+\.?\d*) km\/h/)[1];
      document.getElementById('infoSpeed').textContent = speed + ' km/h';
    }
  } else {
    // Ẩn floating info nếu không phải thông tin đường
    document.getElementById('floatingInfo').classList.remove('active');
  }
}

function resetSelection() {
  console.log('Reset');
  selectedNodes = [];
  currentRoute = null;
  clearRoute();
  autoClickMarkers = [];
  autoClickCount = 0;
  highlightLayer.clearLayers();
  renderNodes(nodesData, handleNodeClick);
  updateUI();
  updateFloatingBadgeStep(0);
  document.getElementById('distanceText').textContent = '';
}

// === ADMIN CONTROLS ===

function toggleFlood() {
  isFloodEnabled = !isFloodEnabled;
  const btn = document.getElementById('toggleFloodBtn');
  const status = document.getElementById('floodStatus');
  const info = document.getElementById('floodInfo');
  
  if (isFloodEnabled) {
    // Random chọn đường ngập dựa trên highway (đường nhỏ dễ ngập hơn)
    edgesData.forEach(edge => {
      const hw = edge.properties.highway || 'unknown';
      // residential, tertiary_link, unclassified dễ ngập nhất (70%)
      // tertiary ngập vừa (40%)
      // primary/secondary ngập ít (20%)
      const floodChance = (hw === 'residential' || hw === 'tertiary_link' || hw === 'unclassified') ? 0.7 : 
                          (hw === 'tertiary') ? 0.4 : 0.2;
      edge.properties.flooded = Math.random() < floodChance;
    });
    
    const floodedCount = edgesData.filter(e => e.properties.flooded).length;
    btn.textContent = '🌞 Hết mưa';
    status.textContent = '✅ Bật';
    status.style.background = 'rgba(59, 130, 246, 0.25)';
    status.style.color = '#3b82f6';
    status.style.fontWeight = '700';
    info.textContent = `💧 ${floodedCount} đoạn đường ngập | Chi phí tăng gấp 3 | Residential 60%, Other 30%`;
    info.classList.add('active');
  } else {
    // Tắt: bỏ tất cả đường ngập
    edgesData.forEach(edge => {
      edge.properties.flooded = false;
    });
    btn.textContent = '🌧️ Kích hoạt';
    status.textContent = '❌ Tắt';
    status.style.background = '';
    status.style.color = '';
    status.style.fontWeight = '400';
    info.classList.remove('active');
  }
  
  recalculateGraph();
}

function startBanMode() {
  isBanEnabled = true;
  const btn = document.getElementById('toggleBanBtn');
  const status = document.getElementById('banStatus');
  const info = document.getElementById('banInfo');
  const finishBtn = document.getElementById('finishBanBtn');
  
  btn.textContent = '🚫 Đang cấm (nhấn để tắt)';
  status.textContent = '✅ Đang cấm';
  status.style.background = 'rgba(239, 68, 68, 0.25)';
  status.style.color = '#ef4444';
  status.style.fontWeight = '700';
  finishBtn.style.display = 'inline-block';
  finishBtn.textContent = '✅ Cấm xong';
  const bannedCount = edgesData.filter(e => e.properties.isManualBan).length;
  info.textContent = `🚫 ${bannedCount} đoạn cấm | Click đường trên bản đồ | Không thể đi qua`;
  info.classList.add('active');
  renderEdges(edgesData, true, true); // hiển thị tất cả để click cấm
  nodesLayer.clearLayers(); // ẩn node để tránh click chọn điểm
  recalculateGraph();
}

function finishBanMode() {
  if (!isBanEnabled) return;
  isBanEnabled = false;
  const btn = document.getElementById('toggleBanBtn');
  const status = document.getElementById('banStatus');
  const info = document.getElementById('banInfo');
  const finishBtn = document.getElementById('finishBanBtn');
  
  btn.textContent = '🚫 Tiếp tục cấm';
  status.textContent = '✅ Đã cấm xong';
  status.style.background = 'rgba(34, 197, 94, 0.25)';
  status.style.color = '#22c55e';
  status.style.fontWeight = '700';
  finishBtn.style.display = 'none';
  const bannedCount = edgesData.filter(e => e.properties.isManualBan).length;
  info.textContent = bannedCount > 0 ? `🚫 Đã cấm ${bannedCount} đoạn | Đang khóa chọn` : '';
  if (!bannedCount) info.classList.remove('active');
  renderEdges(edgesData, false, false);
  renderNodes(nodesData, handleNodeClick); // khôi phục chọn điểm
  recalculateGraph();
}

function toggleJam() {
  const btn = document.getElementById('toggleJamBtn');
  const status = document.getElementById('jamStatus');
  const info = document.getElementById('jamInfo');
  
  if (!isJamEnabled) {
    // --- BẬT CHẾ ĐỘ GIỜ CAO ĐIỂM ---
    isJamEnabled = true;
    isPeakHour = true;
    
    // Danh sách 19 tuyến đường cần làm tắc
    const jamList = [
      "Đường Đại Cồ Việt", 
      "Đường Trần Khát Chân", 
      "Phố Bạch Mai", 
      "Phố Huế", 
      "Phố Bà Triệu", 
      "Đường Lê Duẩn", 
      "Phố Khâm Thiên", 
      "Phố Lò Đúc", 
      "Phố Phạm Đình Hổ", 
      "Phố Hoà Mã", 
      "Phố Trần Hưng Đạo", 
      "Phố Lê Thánh Tông", 
      "Phố Tăng Bạt Hổ",
      "Phố Đoàn Trần Nghiệp", 
      "Phố Thái Phiên", 
      "Phố Nguyễn Công Trứ", 
      "Phố Nguyễn Đình Chiểu", 
      "Phố Trần Nhân Tông", 
      "Phố Nguyễn Du"
    ];

    // Dùng Set để lưu tên các đường đã tìm thấy (tự động loại bỏ trùng lặp)
    const uniqueJammedStreets = new Set();
    
    edgesData.forEach(edge => {
      const edgeName = String(edge.properties.name || "");
      
      // Tìm xem tên đoạn đường này có khớp với tên nào trong danh sách không
      const matchedStreet = jamList.find(target => edgeName.includes(target));

      if (matchedStreet) {
        // 1. Vẫn tô đỏ đoạn đường này
        edge.properties.traffic = 0.9; 
        
        // 2. Thêm tên đường vào danh sách duy nhất
        uniqueJammedStreets.add(matchedStreet);
      } else {
        edge.properties.traffic = 0.1; 
      }
    });
    
    // Đếm số lượng đường duy nhất (sẽ ra khoảng 19)
    const count = uniqueJammedStreets.size;
    
    console.log(`✅ Đã bật Cao Điểm. Tìm thấy ${count} tuyến đường bị tắc.`);
    
    btn.textContent = '🔄 Tắt Tắc Đường';
    status.textContent = '✅ Cao điểm';
    status.style.background = 'rgba(239, 68, 68, 0.25)';
    status.style.color = '#f59e0b';
    status.style.fontWeight = '700';
    
    // HIỂN THỊ SỐ LƯỢNG ĐƯỜNG (Thay vì số đoạn)
    info.textContent = `🔥 Tắc ${count} tuyến phố chính`;
    info.classList.add('active');
    
    // Vẽ lại bản đồ
    renderEdges(edgesData, isBanEnabled, isBanEnabled);

  } else {
    // --- TẮT CHẾ ĐỘ ---
    isJamEnabled = false;
    isPeakHour = false;
    
    edgesData.forEach(edge => {
      edge.properties.traffic = 0.1; 
    });
    
    btn.textContent = '🚦 Kích hoạt';
    status.textContent = '❌ Tắt';
    status.style.background = '';
    status.style.color = '';
    status.style.fontWeight = '400';
    info.classList.remove('active');
    
    renderEdges(edgesData, isBanEnabled, isBanEnabled);
  }
  
  recalculateGraph();
}

// Toggle cấm cho một edge cụ thể
function toggleEdgeBan(edge) {
  const newState = !edge.properties.isManualBan;

  // Áp dụng cho cả hai chiều cùng cặp nút để tránh bị đi lách qua
  edgesData.forEach(e => {
    const sameForward = e.properties.u === edge.properties.u && e.properties.v === edge.properties.v;
    const sameReverse = e.properties.u === edge.properties.v && e.properties.v === edge.properties.u;
    if (sameForward || sameReverse) {
      e.properties.isManualBan = newState;
    }
  });

  if (newState) {
    console.log('✓ Đánh dấu đường CẤM (cả hai chiều nếu có):', edge.properties.highway || edge.properties.osmid);
  } else {
    console.log('✓ Bỏ đánh dấu cấm (cả hai chiều nếu có):', edge.properties.highway || edge.properties.osmid);
  }
  
  // Update UI counter
  const banCount = edgesData.filter(e => e.properties.isManualBan).length;
  const info = document.getElementById('banInfo');
  if (isBanEnabled) {
    info.textContent = banCount > 0
      ? `🚫 ${banCount} đoạn cấm | Click để cấm/bỏ cấm thêm | Tuyệt đối không đi`
      : '⚠️ Chưa cấm đoạn nào';
    info.classList.add('active');
  }
  
  recalculateGraph();
}

function showTopRoads() {
  // Nhóm edges theo tên đường và tính tổng chiều dài
  const roadStats = {};
  
  edgesData.forEach(edge => {
    const name = edge.properties.name;
    if (!name) return; // Bỏ qua đường không có tên
    
    if (!roadStats[name]) {
      roadStats[name] = {
        name: name,
        totalLength: 0,
        segments: [],
        highway: edge.properties.highway
      };
    }
    
    roadStats[name].totalLength += edge.properties.length || 0;
    roadStats[name].segments.push(edge);
  });
  
  // Sắp xếp theo tổng chiều dài giảm dần
  const topRoads = Object.values(roadStats)
    .sort((a, b) => b.totalLength - a.totalLength)
    .slice(0, 10);
  
  // Hiển thị danh sách
  const listDiv = document.getElementById('topRoadsList');
  const showBtn = document.getElementById('showTopRoadsBtn');
  const clearBtn = document.getElementById('clearHighlightBtn');
  
  let html = '<div style="font-size: 13px;">';
  topRoads.forEach((road, idx) => {
    const lengthKm = (road.totalLength / 1000).toFixed(2);
    html += `
      <div style="padding: 8px; margin: 4px 0; background: rgba(59,130,246,0.1); border-radius: 4px; cursor: pointer;" 
           onclick="highlightRoad('${road.name.replace(/'/g, "\\'")}')"
           onmouseover="this.style.background='rgba(59,130,246,0.2)'"
           onmouseout="this.style.background='rgba(59,130,246,0.1)'">
        <strong>${idx + 1}. ${road.name}</strong><br>
        <span style="font-size: 11px; color: #666;">
          📏 ${lengthKm} km | 🛣️ ${road.highway} | 📍 ${road.segments.length} đoạn
        </span>
      </div>
    `;
  });
  html += '</div>';
  
  listDiv.innerHTML = html;
  listDiv.classList.add('active');
  
  showBtn.style.display = 'none';
  clearBtn.style.display = 'inline-block';
  
  console.log('📊 Top 10 roads:', topRoads.map(r => `${r.name} (${(r.totalLength/1000).toFixed(2)}km)`));
}

function highlightRoad(roadName) {
  // Xóa highlight cũ
  highlightLayer.clearLayers();
  
  // Tìm tất cả edges của đường này
  const matchedEdges = edgesData.filter(edge => edge.properties.name === roadName);
  
  if (matchedEdges.length === 0) return;
  
  let totalLength = 0;
  
  matchedEdges.forEach(edge => {
    totalLength += edge.properties.length || 0;
    
    const coords = edge.geometry.coordinates.map(c => [c[1], c[0]]);
    const polyline = L.polyline(coords, {
      color: '#10b981',
      weight: 6,
      opacity: 0.8
    });
    
    polyline.bindPopup(`
      <strong>🏆 ${edge.properties.name}</strong><br>
      ${edge.properties.highway} | ${edge.properties.length?.toFixed(0)}m
    `);
    
    highlightLayer.addLayer(polyline);
  });
  
  // Zoom đến vùng highlighted
  const allCoords = matchedEdges.flatMap(e => e.geometry.coordinates.map(c => [c[1], c[0]]));
  if (allCoords.length > 0) {
    map.fitBounds(allCoords, { padding: [50, 50] });
  }
  
  console.log(`✅ Highlighted ${matchedEdges.length} segments of "${roadName}" (${(totalLength/1000).toFixed(2)}km)`);
}

function clearHighlight() {
  highlightLayer.clearLayers();
  const listDiv = document.getElementById('topRoadsList');
  const showBtn = document.getElementById('showTopRoadsBtn');
  const clearBtn = document.getElementById('clearHighlightBtn');
  
  listDiv.innerHTML = '';
  listDiv.classList.remove('active');
  showBtn.style.display = 'inline-block';
  clearBtn.style.display = 'none';
}

function resetAllConditions() {
  isFloodEnabled = false;
  isBanEnabled = false;
  isJamEnabled = false;
  isPeakHour = false;
  
  // Reset tất cả
  edgesData.forEach(edge => {
    edge.properties.isManualBan = false;
    edge.properties.traffic = 0;
    edge.properties.flooded = false;
  });
  
  clearHighlight();
  
  // Reset UI
  document.getElementById('toggleFloodBtn').textContent = '🌧️ Kích hoạt';
  document.getElementById('floodStatus').textContent = '❌ Tắt';
  document.getElementById('floodStatus').style.background = '';
  document.getElementById('floodInfo').classList.remove('active');
  
  document.getElementById('toggleBanBtn').textContent = '🚫 Tiếp tục cấm';
  document.getElementById('banStatus').textContent = '❌ Tắt';
  document.getElementById('banStatus').style.background = '';
  document.getElementById('banStatus').style.color = '';
  document.getElementById('banStatus').style.fontWeight = '400';
  document.getElementById('banInfo').classList.remove('active');
  document.getElementById('banInfo').textContent = '';
  document.getElementById('finishBanBtn').style.display = 'none';
  
  document.getElementById('toggleJamBtn').textContent = '🚦 Kích hoạt';
  document.getElementById('jamStatus').textContent = '❌ Tắt';
  document.getElementById('jamStatus').style.background = '';
  document.getElementById('jamStatus').style.color = '';
  document.getElementById('jamStatus').style.fontWeight = '400';
  document.getElementById('jamInfo').classList.remove('active');
  document.getElementById('jamInfo').textContent = '';
  
  // Reset chế độ tự động tìm đường
  isAutoRouteMode = false;
  autoClickCount = 0;
  autoClickMarkers.forEach(m => {
    try { markersLayer.removeLayer(m); } catch(e) {}
  });
  autoClickMarkers = [];
  selectedNodes = [];
  
  recalculateGraph();
}

// ===== TỰ ĐỘNG TÌM ĐƯỜNG =====

/**
 * Tìm node gần nhất từ vị trí click
 */
function findNearestNode(clickLon, clickLat) {
  let minDist = Infinity;
  let nearestNode = null;
  
  nodesData.forEach((node) => {
    const coords = node.geometry.coordinates;
    const lon = coords[0];
    const lat = coords[1];
    
    // Khoảng cách Euclidean
    const dist = Math.sqrt(
      Math.pow(lon - clickLon, 2) + 
      Math.pow(lat - clickLat, 2)
    );
    
    if (dist < minDist) {
      minDist = dist;
      nearestNode = node;
    }
  });
  
  return { node: nearestNode, distance: minDist };
}

/**
 * Bật/tắt chế độ tự động tìm đường
 * (Không cần giao diện vì auto-route là mặc định)
 */
function toggleAutoRouteMode() {
  isAutoRouteMode = !isAutoRouteMode;
  
  if (isAutoRouteMode) {
    // Reset
    autoClickCount = 0;
    selectedNodes = [];
    autoClickMarkers.forEach(m => {
      try { markersLayer.removeLayer(m); } catch(e) {}
    });
    autoClickMarkers = [];
    clearRoute();
    
    console.log('🎯 CHẾ ĐỘ TỰ ĐỘNG TÌM ĐƯỜNG: BẬT');
  } else {
    // Xóa markers
    autoClickMarkers.forEach(m => {
      try { markersLayer.removeLayer(m); } catch(e) {}
    });
    autoClickMarkers = [];
    autoClickCount = 0;
    selectedNodes = [];
    clearRoute();
    
    console.log('🎯 CHẾ ĐỘ TỰ ĐỘNG TÌM ĐƯỜNG: TẮT');
  }
}

// Auto-route mode luôn chạy ở background (không cần UI)

/**
 * Xử lý click khi ở chế độ tự động
 * Hiển thị marker ở vị trí click chính xác, nhưng dùng node gần nhất để tính A*
 */
function handleAutoRouteClick(e) {
  if (!isAutoRouteMode) return;
  
  const { lat: clickLat, lng: clickLon } = e.latlng;
  
  console.log(`\n🎯 Click ${autoClickCount + 1}: (${clickLon.toFixed(6)}, ${clickLat.toFixed(6)})`);
  
  // Tìm node gần nhất (dùng cho A*)
  const result = findNearestNode(clickLon, clickLat);
  
  if (!result.node) {
    console.error('❌ Không tìm thấy node');
    return;
  }
  
  const nearestNodeCoords = result.node.geometry.coordinates;
  const osmid = result.node.properties.osmid;
  const distanceMeters = (result.distance * 111).toFixed(0);
  
  console.log(`   ⭐ Node gần nhất: ID=${osmid}, Distance=${distanceMeters}m`);
  
  // ===== MARKER 1: Vị trí CLICK chính xác của người dùng (LỚN, RÕ) =====
  const userClickMarker = L.circleMarker([clickLat, clickLon], {
    radius: 12,
    fillColor: autoClickCount === 0 ? '#22c55e' : '#ef4444',
    color: '#FFFFFF',
    weight: 3,
    opacity: 1,
    fillOpacity: 1,
    zIndexOffset: 1000
  }).addTo(markersLayer);
  
  userClickMarker.bindPopup(`
    <strong>${autoClickCount === 0 ? '🟢 Điểm đầu' : '🔴 Điểm cuối'}</strong><br/>
    <b>Vị trí click của bạn</b><br/>
    Lat: ${clickLat.toFixed(6)}<br/>
    Lon: ${clickLon.toFixed(6)}
  `);
  
  // ===== MARKER 2: Node gần nhất (NHỎ, ĐỖI NÉT) - để chỉ node dùng cho A* =====
  const nearestNodeMarker = L.circleMarker([nearestNodeCoords[1], nearestNodeCoords[0]], {
    radius: 6,
    fillColor: autoClickCount === 0 ? '#22c55e' : '#ef4444',
    color: '#FFFFFF',
    weight: 2,
    opacity: 0.8,
    fillOpacity: 0.6,
    dashArray: '4, 2',
    zIndexOffset: 999
  }).addTo(markersLayer);
  
  nearestNodeMarker.bindPopup(`
    <small><b>🔗 Node dùng cho A*</b><br/>
    ID: ${osmid}<br/>
    Cách ${distanceMeters}m</small>
  `);
  
  // ===== VẼ ĐƯỜNG NỐI từ vị trí click đến node =====
  const connectLine = L.polyline(
    [[clickLat, clickLon], [nearestNodeCoords[1], nearestNodeCoords[0]]],
    {
      color: autoClickCount === 0 ? '#22c55e' : '#ef4444',
      weight: 2,
      opacity: 0.5,
      dashArray: '4, 4',
      zIndexOffset: 500
    }
  ).addTo(markersLayer);
  
  // Lưu markers để xóa sau
  autoClickMarkers.push(userClickMarker);
  autoClickMarkers.push(nearestNodeMarker);
  autoClickMarkers.push(connectLine);
  
  // Lưu node gần nhất (dùng cho A*)
  selectedNodes.push(result.node);
  autoClickCount++;
  
  // TỰ ĐỘNG TÌM ĐƯỜNG khi đã chọn 2 điểm
  if (autoClickCount === 2) {
    console.log('🔍 Bắt đầu tìm đường...');
    setTimeout(() => {
      findRoute();
    }, 500);
  }
}

/**
 * Cập nhật hiển thị step counter (1/2 hoặc 2/2) trên floating badge
 */
function updateFloatingBadgeStep(step) {
  const floatingTitle = document.querySelector('.floating-info-title');
  if (step === 0) {
    floatingTitle.innerHTML = '📍 Chọn điểm (0/2)';
    document.getElementById('floatingInfo').classList.remove('active');
  } else if (step === 1) {
    floatingTitle.innerHTML = '📍 Chọn điểm (1/2)';
    document.getElementById('floatingInfo').classList.add('active');
  } else if (step >= 2) {
    floatingTitle.innerHTML = '📊 Kết quả tìm đường';
    document.getElementById('floatingInfo').classList.add('active');
  }
}

function recalculateGraph() {
  // Áp dụng trọng số mới cho edges (theo công thức admin.py)
  edgesData.forEach(edge => {
    const props = edge.properties;
    
    // Công thức: cost_factor = (1 + traffic) × (3.0 nếu flooded, 1.0 nếu không)
    const trafficFactor = 1 + (props.traffic || 0);
    const floodFactor = (isFloodEnabled && props.flooded) ? 3.0 : 1.0;
    
    props.cost_factor = trafficFactor * floodFactor;
    
    // Ban: TUYỆT ĐỐI KHÔNG ĐI (sẽ bị loại khỏi graph trong buildGraph)
  });
  
  // Rebuild graph (đường cấm sẽ tự động bị loại)
  graphData = buildGraph(nodesData, edgesData, false);
  renderEdges(edgesData, isBanEnabled, isBanEnabled);
  
  // Tìm lại đường nếu đã chọn 2 điểm
  if (selectedNodes.length === 2) {
    findRoute();
  }
}

// Khởi động ứng dụng
async function startApp() {
  try {
    updateStatus('⏳ Đang khởi động...');
    console.log('=== KHỞI ĐỘNG ===');
    
    await loadLeaflet();
    console.log('✓ Leaflet loaded');
    
    if (typeof L === 'undefined') {
      throw new Error('Leaflet failed to load');
    }
    
    initMap();
    console.log('✓ Map initialized');
    
    await loadData();
    console.log('✓ Data loaded');
    
    renderEdges(edgesData);
    renderNodes(nodesData, handleNodeClick);
    
    // Setup tabs
    setupTabs();
    
    // User controls
    document.getElementById('clearBtn').addEventListener('click', resetSelection);
    
    // Admin controls
    document.getElementById('toggleFloodBtn').addEventListener('click', toggleFlood);
    document.getElementById('toggleBanBtn').addEventListener('click', () => {
      if (isBanEnabled) {
        // Tắt nhanh chế độ cấm
        finishBanMode();
      } else {
        startBanMode();
      }
    });
    document.getElementById('finishBanBtn').addEventListener('click', finishBanMode);
    document.getElementById('toggleJamBtn').addEventListener('click', toggleJam);
    document.getElementById('resetAllBtn').addEventListener('click', resetAllConditions);
    
    // Top roads
    document.getElementById('showTopRoadsBtn').addEventListener('click', showTopRoads);
    document.getElementById('clearHighlightBtn').addEventListener('click', clearHighlight);
    
    updateStatus('✅ Sẵn sàng! Click 2 vị trí để tìm đường tự động.');
    updateUI();
    
    console.log('✓✓✓ SẴN SÀNG ✓✓✓');
    
  } catch (error) {
    console.error('❌ LỖI:', error);
    updateStatus('❌ Lỗi: ' + error.message);
    alert('Lỗi: ' + error.message);
  }
}

// Setup tab switching
function setupTabs() {
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');
  
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.tab;
      currentTab = targetTab;
      
      // Remove active from all
      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      
      // Add active to clicked
      btn.classList.add('active');
      document.getElementById(`${targetTab}-tab`).classList.add('active');

      // Hiển thị/ẩn nodes tùy tab
      if (targetTab === 'admin') {
        renderNodes(nodesData, handleNodeClick);
      } else {
        nodesLayer.clearLayers();
      }
    });
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startApp);
} else {
  startApp();
}
