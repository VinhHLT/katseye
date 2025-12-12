# 📚 HƯỚNG DẪN: TỪ ADMIN.PY ĐẾN MAIN.JS

## 🎯 Mục đích
Dự án Katseye là ứng dụng **tìm đường thông minh** với giao diện web (HTML/CSS/JS).
File `admin.py` quản lý điều kiện giao thông qua CLI, `main.js` làm tương tự qua web.

---

## 📂 CẤU TRÚC PROJECT

```
Katseye/
├── HTML/CSS/JS (giao diện web)
│   ├── index.html          ← Trang chính (2 tabs: User & Admin)
│   ├── main.js             ← Logic chính (1002 dòng)
│   ├── app.js              ← App cũ (253 dòng)
│   ├── style.css           ← Styling
│   ├── mapRenderer.js      ← Vẽ bản đồ
│   ├── astar.js            ← Thuật toán A*
│   ├── dataLoader.js       ← Load dữ liệu
│   └── utils.js            ← Hàm tiện ích
│
└── Python (quản lý điều kiện)
    └── prop/
        ├── admin.py                    ← GUI matplotlib (cách cũ)
        ├── nodes_simplified.geojson    ← Danh sách node
        ├── edges_simplified.geojson    ← Danh sách cạnh đường
        └── edges_dynamic.geojson       ← Dữ liệu động
```

---

## 🔄 SO SÁNH: ADMIN.PY vs MAIN.JS

### A. ĐỌCDỮ LIỆU

**admin.py:**
```python
with open(edges_file, 'r', encoding='utf-8') as f:
    edges_data = json.load(f)
```

**main.js:**
```javascript
const edgesResponse = await fetchWithTimeout(CONFIG.EDGES_FILE);
const edgesData = await edgesResponse.json();
```

✅ **Khác:** Web dùng `async/fetch`, Python dùng file sync

---

### B. CẬP NHẬT TRAFFIC VÀ FLOODED

**admin.py - Thuật toán:**
```python
def update_traffic_flooded():
    for feature in edges_data['features']:
        props = feature['properties']
        highway = props.get('highway', '')
        
        if time_of_day == "cao":
            if "primary" in highway or "secondary" in highway:
                props['traffic'] = 0.8  # Tắc nặng
            elif "residential" in highway:
                props['traffic'] = 0.4  # Tắc vừa
            else:
                props['traffic'] = 0.2  # Tắc nhẹ
        else:  # thấp điểm
            if "primary" in highway or "secondary" in highway:
                props['traffic'] = 0.3
            else:
                props['traffic'] = 0.1
        
        # Flooded khi mưa
        if weather == "mưa":
            if "residential" in highway:
                props['flooded'] = random.random() < 0.6  # 60% chance
            else:
                props['flooded'] = random.random() < 0.3  # 30% chance
        else:
            props['flooded'] = False
        
        # Tính cost_factor
        factor = (1 + props['traffic']) × (2.0 if flooded else 1.0)
        props['cost_factor'] = round(factor, 2)
```

**main.js - Tương tự (chưa có):**
```javascript
function updateTrafficFlooded(isPeakHour, isRainy) {
    edgesData.forEach(edge => {
        const props = edge.properties;
        const highway = props.highway || '';
        
        // Traffic
        if (isPeakHour) {
            if (highway.includes('primary') || highway.includes('secondary')) {
                props.traffic = 0.8;
            } else if (highway.includes('residential')) {
                props.traffic = 0.4;
            } else {
                props.traffic = 0.2;
            }
        } else {
            if (highway.includes('primary') || highway.includes('secondary')) {
                props.traffic = 0.3;
            } else {
                props.traffic = 0.1;
            }
        }
        
        // Flooded
        if (isRainy) {
            if (highway.includes('residential')) {
                props.flooded = Math.random() < 0.6;
            } else {
                props.flooded = Math.random() < 0.3;
            }
        } else {
            props.flooded = false;
        }
        
        // Cost Factor
        const factor = (1 + props.traffic) * (props.flooded ? 2.0 : 1.0);
        props.cost_factor = Math.round(factor * 100) / 100;
    });
}
```

---

### C. XÁC ĐỊNH MÀU EDGE

**admin.py:**
```python
def get_edge_color(props):
    if props.get('banned', False):
        return "#FF0000"  # đỏ
    
    flooded = props.get('flooded', False)
    traffic = props.get('traffic', 0)
    
    if flooded and traffic >= 0.6:
        return "#8B4513"   # nâu - ngập + tắc
    elif flooded:
        return "#8A2BE2"   # tím - ngập
    elif traffic >= 0.6:
        return "#FFA500"   # cam - tắc
    elif props.get('oneway', False):
        return "green"
    else:
        return "blue"
```

**main.js - Tương tự:**
```javascript
function getEdgeColor(props) {
    if (props.banned) return '#dc2626';  // đỏ
    if (props.flooded && props.traffic >= 0.6) return '#92400e';  // nâu
    if (props.flooded) return '#8b5cf6';  // tím
    if (props.traffic >= 0.6) return '#ef4444';  // đỏ tắc
    if (props.traffic >= 0.4) return '#f97316';  // cam tắc
    if (props.traffic > 0) return '#fbbf24';  // vàng
    if (props.oneway) return '#22c55e';  // xanh
    return '#3b82f6';  // xanh dương
}
```

---

### D. TÌM NODE GẦN NHẤT

**admin.py:**
```python
def find_nearest_nodes(click_x, click_y, k=2):
    click_point = Point(click_x, click_y)
    distances = []
    
    for idx, node in enumerate(nodes_data['features']):
        coords = node['geometry']['coordinates']
        node_point = Point(coords[0], coords[1])
        dist = click_point.distance(node_point)
        distances.append((dist, idx, node))
    
    distances.sort(key=lambda x: x[0])
    return distances[:k]  # Top k closest
```

**main.js:**
```javascript
function findNearestNodes(clickLon, clickLat, k = 2) {
    const distances = nodesData.map((node, idx) => {
        const [lon, lat] = node.geometry.coordinates;
        const dist = Math.sqrt(
            Math.pow(lon - clickLon, 2) + Math.pow(lat - clickLat, 2)
        );
        return { dist, idx, node };
    });
    
    distances.sort((a, b) => a.dist - b.dist);
    return distances.slice(0, k);
}
```

---

### E. TÌM EDGE GẦN NHẤT

**admin.py:**
```python
def find_clicked_edge(event):
    click_point = Point(event.xdata, event.ydata)
    min_dist = float('inf')
    clicked_idx = None
    
    for idx, feature in enumerate(edges_data['features']):
        geom = feature['geometry']
        coords = list(zip(xs, ys))
        line = LineString(coords)
        dist = line.distance(click_point)
        
        if dist < min_dist:
            min_dist = dist
            clicked_idx = idx
    
    # Threshold: 0.0005 độ ~ 50m
    if min_dist < 0.0005:
        return clicked_idx
    return None
```

**main.js:**
```javascript
function findNearestEdge(clickLon, clickLat, threshold = 0.0005) {
    let minDist = Infinity;
    let nearestIdx = null;
    
    edgesData.forEach((edge, idx) => {
        const coords = edge.geometry.coordinates;
        // Tính khoảng cách từ điểm đến line (simplification)
        let dist = calculatePointToLineDistance(
            [clickLon, clickLat], 
            coords
        );
        
        if (dist < minDist) {
            minDist = dist;
            nearestIdx = idx;
        }
    });
    
    return minDist < threshold ? nearestIdx : null;
}

// Helper: Tính khoảng cách từ điểm đến đoạn thẳng
function calculatePointToLineDistance(point, lineCoords) {
    let minDist = Infinity;
    const [px, py] = point;
    
    for (let i = 0; i < lineCoords.length - 1; i++) {
        const [x1, y1] = lineCoords[i];
        const [x2, y2] = lineCoords[i + 1];
        
        const dist = pointToSegmentDistance(px, py, x1, y1, x2, y2);
        minDist = Math.min(minDist, dist);
    }
    
    return minDist;
}

function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    let t = ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy);
    t = Math.max(0, Math.min(1, t));
    
    const closestX = x1 + t * dx;
    const closestY = y1 + t * dy;
    
    return Math.sqrt(Math.pow(px - closestX, 2) + Math.pow(py - closestY, 2));
}
```

---

### F. TOGGLE CẤM ĐƯỜNG

**admin.py:**
```python
def on_click(event):
    idx = find_clicked_edge(event)
    if idx is None:
        return
    
    props = edges_data['features'][idx]['properties']
    props['banned'] = not props.get('banned', False)
    
    print(f"🚧 {status} đường: u={u}, v={v}")
    redraw_all_edges()
```

**main.js:**
```javascript
map.on('click', function(e) {
    if (!isBanEnabled) return;  // Chỉ hoạt động khi bật chế độ cấm
    
    const idx = findNearestEdge(e.latlng.lng, e.latlng.lat);
    if (idx === null) return;
    
    const props = edgesData[idx].properties;
    props.banned = !props.banned;
    props.isManualBan = true;
    
    console.log(`🚧 ${props.banned ? 'CẤM' : 'BỎ CẤM'} đường: u=${props.u}, v=${props.v}`);
    
    // Vẽ lại
    redrawEdges();
});
```

---

### G. RADIO BUTTON / CHECKBOX

**admin.py:**
```python
radio_time = RadioButtons(ax_time, ('Cao', 'Thấp'), active=1)
radio_time.on_clicked(on_time_change)

def on_time_change(label):
    global time_of_day
    time_of_day = label.lower()
    update_traffic_flooded()
    redraw_all_edges()
```

**main.js:**
```javascript
document.getElementById('time-cao').addEventListener('change', () => {
    isPeakHour = true;
    updateTrafficFlooded(isPeakHour, isRainy);
    redrawEdges();
});

document.getElementById('time-thap').addEventListener('change', () => {
    isPeakHour = false;
    updateTrafficFlooded(isPeakHour, isRainy);
    redrawEdges();
});

document.getElementById('weather-mua').addEventListener('change', () => {
    isRainy = true;
    updateTrafficFlooded(isPeakHour, isRainy);
    redrawEdges();
});

document.getElementById('weather-kho').addEventListener('change', () => {
    isRainy = false;
    updateTrafficFlooded(isPeakHour, isRainy);
    redrawEdges();
});
```

---

### H. LƯU DỮ LIỆU

**admin.py:**
```python
def on_save(event):
    with open(edges_file, 'w', encoding='utf-8') as f:
        json.dump(edges_data, f, ensure_ascii=False, indent=2)
    print("✅ Đã lưu!")
```

**main.js:**
```javascript
async function saveEdges() {
    const data = {
        type: "FeatureCollection",
        features: edgesData
    };
    
    try {
        const response = await fetch('api/save-edges', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        
        if (response.ok) {
            console.log("✅ Đã lưu!");
            alert("Lưu thành công!");
        }
    } catch (error) {
        console.error("❌ Lỗi lưu:", error);
        alert("Lỗi lưu dữ liệu!");
    }
}
```

---

## 🎓 CÁC BÀI HỌC CHÍNH

| Khía cạnh | Admin.py | Main.js | Điểm khác |
|-----------|----------|---------|-----------|
| **Load data** | File sync | Async fetch | Web phải async |
| **Update logic** | Hàm `update_traffic_flooded()` | Chưa có, cần thêm | Cần implement |
| **Get color** | Hàm `get_edge_color()` | Chưa có, cần thêm | Cần implement |
| **Find node** | Shapely Point | Math.sqrt | Web dùng toán học |
| **Find edge** | Shapely LineString | Manual calculation | Web phức tạp hơn |
| **Click handler** | Event callback | Map click listener | Framework khác |
| **Redraw** | Matplotlib lines | Leaflet polylines | Library khác |
| **Save** | JSON file | POST API | Cần backend |

---

## 🚀 BƯỚC TIẾP THEO

1. **Thêm `updateTrafficFlooded()` vào `main.js`** ✓ Ưu tiên cao
2. **Thêm `getEdgeColor()` tương tự** ✓ Ưu tiên cao
3. **Implement find_nearest_edge()** ✓ Ưu tiên cao
4. **Thêm event listener cho radio buttons** ✓ Ưu tiên cao
5. **Tạo backend API để lưu file** ⚠️ Cần setup server

---

## 💡 VÍ DỤ ĐỌC CODE

**Bạn muốn học gì cụ thể?**
- Hàm `update_traffic_flooded()`?
- Hàm `find_nearest_nodes()`?
- Cách tính `cost_factor`?
- Cách lưu file GeoJSON?

