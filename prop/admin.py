"""
═══════════════════════════════════════════════════════════════════════════════
ADMIN MODE - QUẢN LÝ ĐIỀU KIỆN GIAO THÔNG
═══════════════════════════════════════════════════════════════════════════════

MỤC ĐÍCH:
    Giao diện tương tác (GUI) cho phép admin thiết lập:
    1. Điều kiện thời gian (cao điểm / thấp điểm)
    2. Điều kiện thời tiết (mưa / khô)
    3. Cấm đường thủ công (click chuột)

THUẬT TOÁN CHÍNH:

    A. CẬP NHẬT TRAFFIC (độ tắc đường):
       IF thời_gian == "cao điểm":
           IF loại_đường == "primary" OR "secondary":
               traffic = 0.8  # Tắc nặng
           ELSE IF loại_đường == "residential":
               traffic = 0.4  # Tắc vừa
           ELSE:
               traffic = 0.2  # Tắc nhẹ
       ELSE:  # thấp điểm
           IF loại_đường == "primary" OR "secondary":
               traffic = 0.3  # Ít tắc
           ELSE:
               traffic = 0.1  # Rất ít tắc
    
    B. CẬP NHẬT FLOODED (ngập nước):
       IF thời_tiết == "mưa":
           IF loại_đường == "residential":
               flooded = random() < 0.6  # 60% khả năng ngập
           ELSE:
               flooded = random() < 0.3  # 30% khả năng ngập
       ELSE:  # khô
           flooded = False  # Không ngập
    
    C. TÍNH HỆ SỐ CHI PHÍ:
       cost_factor = (1 + traffic) × (2.0 nếu flooded, 1.0 nếu không)
       
       Ví dụ:
       - traffic=0.8, không ngập: cost_factor = 1.8 × 1.0 = 1.8
       - traffic=0.8, ngập: cost_factor = 1.8 × 2.0 = 3.6
       - traffic=0.1, không ngập: cost_factor = 1.1 × 1.0 = 1.1

CẤU TRÚC DỮ LIỆU EDGE (cạnh đường):
    {
        "type": "Feature",
        "properties": {
            "u": 81806990,              # ID nút đầu
            "v": 10964875589,           # ID nút cuối
            "length": 17.33,            # Độ dài (mét)
            "oneway": false,            # True = một chiều, False = hai chiều
            "highway": "secondary",     # Loại đường (primary, secondary, residential...)
            "traffic": 0.8,             # Mức độ tắc (0-1)
            "flooded": true,            # Có ngập không
            "banned": false,            # Có bị cấm không
            "cost_factor": 3.6          # Hệ số chi phí (1.8 × 2.0)
        },
        "geometry": {
            "type": "LineString",
            "coordinates": [[lon1, lat1], [lon2, lat2], ...]
        }
    }

GIAO DIỆN NGƯỜI DÙNG:
    1. Radio Button "Thời gian": Cao / Thấp
    2. Radio Button "Thời tiết": Mưa / Khô
    3. Bản đồ: Click chuột để cấm/bỏ cấm đường
    4. Button "💾 LƯU": Lưu thay đổi vào file
    5. Button "♻️ RESET": Xóa tất cả đường cấm

MÀU SẮC ĐƯỜNG:
    - Xanh dương: Hai chiều bình thường
    - Xanh lá: Một chiều
    - Cam: Tắc đường (traffic ≥ 0.6)
    - Tím: Ngập nước
    - Nâu: Vừa tắc vừa ngập
    - Đỏ: Bị cấm (banned = True)

CÁCH SỬ DỤNG:
    python admin.py
    → Chọn điều kiện
    → Click đường để cấm
    → Nhấn "💾 LƯU"
    → Đóng cửa sổ

KẾT QUẢ:
    File edges_simplified.geojson được cập nhật với:
    - traffic mới (theo thời gian)
    - flooded mới (theo thời tiết)
    - banned (theo các đường admin đã click)
    - cost_factor mới (tự động tính)
═══════════════════════════════════════════════════════════════════════════════
"""
import json
from pathlib import Path
import matplotlib.pyplot as plt
from matplotlib.widgets import Button, RadioButtons
from shapely.geometry import LineString, MultiLineString, Point
import math

# ===== Đọc dữ liệu =====
edges_file = Path("edges_simplified.geojson")
nodes_file = Path("nodes_simplified.geojson")

if not edges_file.exists():
    print("❌ Không tìm thấy edges_simplified.geojson")
    print("   Hãy chạy init_conditions.py trước")
    exit(1)

if not nodes_file.exists():
    print("❌ Không tìm thấy nodes_simplified.geojson")
    print("   Hãy chạy init_conditions.py trước")
    exit(1)

print(f"⏳ Đang đọc {edges_file}...")
with open(edges_file, 'r', encoding='utf-8') as f:
    edges_data = json.load(f)

print(f"⏳ Đang đọc {nodes_file}...")
with open(nodes_file, 'r', encoding='utf-8') as f:
    nodes_data = json.load(f)

print(f"✅ Đã tải {len(edges_data['features'])} edges")
print(f"✅ Đã tải {len(nodes_data['features'])} nodes")

# ===== Biến toàn cục =====
time_of_day = "thấp"  # cao / thấp
weather = "khô"       # mưa / khô
modified = False
edge_artists = {}  #key: feature_index, value: list of Line2D objects
find_route_mode = False  # chế độ tìm đường
selected_nodes = []  # lưu các node được chọn
node_markers = []  # markers cho các node được chọn

# ===== Hàm hỗ trợ =====
def geom_to_lines(geom_dict):
    """Chuyển geometry dict sang list các (xs, ys)"""
    parts = []
    if geom_dict['type'] == 'LineString':
        coords = geom_dict['coordinates']
        xs = [c[0] for c in coords]
        ys = [c[1] for c in coords]
        parts.append((xs, ys))
    elif geom_dict['type'] == 'MultiLineString':
        for line_coords in geom_dict['coordinates']:
            xs = [c[0] for c in line_coords]
            ys = [c[1] for c in line_coords]
            parts.append((xs, ys))
    return parts

def update_traffic_flooded():
    """Cập nhật traffic và flooded cho tất cả edges dựa trên time_of_day và weather"""
    global modified
    for feature in edges_data['features']:
        props = feature['properties']
        
        # Traffic dựa trên giờ và loại đường
        highway = props.get('highway', '')
        if not isinstance(highway, str):
            highway = str(highway) if highway else ''
        
        if time_of_day == "cao":
            if "primary" in highway or "secondary" in highway:
                props['traffic'] = 0.8
            elif "residential" in highway or "service" in highway:
                props['traffic'] = 0.4
            else:
                props['traffic'] = 0.2
        else:  # thấp điểm
            if "primary" in highway or "secondary" in highway:
                props['traffic'] = 0.3
            else:
                props['traffic'] = 0.1
        
        # Flooded khi mưa (random cho realistic)
        if weather == "mưa":
            import random
            # Đường residential dễ ngập hơn
            if "residential" in highway:
                props['flooded'] = random.random() < 0.6
            else:
                props['flooded'] = random.random() < 0.3
        else:
            props['flooded'] = False
        
        # Tính cost_factor
        factor = (1 + props['traffic']) * (2.0 if props['flooded'] else 1.0)
        props['cost_factor'] = round(factor, 2)
    
    modified = True
    print(f"✅ Đã cập nhật traffic & flooded (thời gian={time_of_day}, thời tiết={weather})")

def get_edge_color(props):
    """Xác định màu edge dựa trên thuộc tính"""
    if props.get('banned', False):
        return "#FF0000"  # đỏ - cấm
    
    flooded = props.get('flooded', False)
    traffic = props.get('traffic', 0)
    tắc = traffic >= 0.6
    
    if flooded and tắc:
        return "#8B4513"   # nâu - ngập + tắc
    elif flooded:
        return "#8A2BE2"   # tím - ngập
    elif tắc:
        return "#FFA500"   # cam - tắc
    elif props.get('oneway', False):
        return "green"     # xanh lá - một chiều
    else:
        return "blue"      # xanh dương - hai chiều

def redraw_all_edges():
    """Vẽ lại tất cả các edges với màu cập nhật"""
    global edge_artists
    
    # Xóa tất cả edges cũ
    for artists_list in edge_artists.values():
        for art in artists_list:
            try:
                art.remove()
            except:
                pass
    edge_artists.clear()
    
    # Vẽ lại tất cả edges
    for idx, feature in enumerate(edges_data['features']):
        props = feature['properties']
        geom = feature['geometry']
        lines = geom_to_lines(geom)
        
        color = get_edge_color(props)
        artists = [] 
        
        for xs, ys in lines:
            line, = ax.plot(xs, ys, color=color, linewidth=2, zorder=1, picker=5)
            artists.append(line)
        
        edge_artists[idx] = artists
    
    update_title()
    fig.canvas.draw_idle()

def update_title():
    """Cập nhật tiêu đề với thông tin điều kiện hiện tại"""
    title = f"ADMIN MODE - Thời gian: {time_of_day.upper()} | Thời tiết: {weather.upper()}\n"
    title += "Click vào đường để CẤM/BỎ CẤM (đỏ = cấm)"
    ax.set_title(title, fontsize=12, fontweight='bold')

def find_clicked_edge(event):
    """Tìm edge gần nhất với vị trí click"""
    if event.inaxes != ax:
        return None
    
    click_point = Point(event.xdata, event.ydata)
    min_dist = float('inf')
    clicked_idx = None
    
    for idx, feature in enumerate(edges_data['features']):
        geom = feature['geometry']
        lines = geom_to_lines(geom)
        
        for xs, ys in lines:
            # Tạo LineString từ coordinates
            coords = list(zip(xs, ys))
            if len(coords) >= 2:
                line = LineString(coords)
                dist = line.distance(click_point)
                
                if dist < min_dist:
                    min_dist = dist
                    clicked_idx = idx
    
    # Ngưỡng: chỉ chấp nhận nếu click gần đủ (trong 0.0005 độ ~ 50m)
    if min_dist < 0.0005:
        return clicked_idx
    return None

def find_nearest_nodes(click_x, click_y, k=2):
    """
    Tìm k nodes gần nhất tại vị trí (click_x, click_y)
    Trả về: [(distance, node_idx, node_feature), ...]
    """
    click_point = Point(click_x, click_y)
    distances = []
    
    for idx, node_feature in enumerate(nodes_data['features']):
        geom = node_feature['geometry']
        node_coords = geom['coordinates']  # [lon, lat]
        node_point = Point(node_coords[0], node_coords[1])
        
        dist = click_point.distance(node_point)
        distances.append((dist, idx, node_feature))
    
    # Sắp xếp và lấy k node gần nhất
    distances.sort(key=lambda x: x[0])
    return distances[:k]

# ===== Callbacks =====
def on_time_change(label):
    global time_of_day
    time_of_day = label.lower()
    update_traffic_flooded()
    redraw_all_edges()

def on_weather_change(label):
    global weather
    weather = label.lower()
    update_traffic_flooded()
    redraw_all_edges()

def on_click(event):
    """Xử lý click để cấm/bỏ cấm đường"""
    if event.button != 1:  # chỉ xử lý left click
        return
    
    idx = find_clicked_edge(event)
    if idx is None:
        return
    
    global modified
    props = edges_data['features'][idx]['properties']
    
    # Toggle banned
    props['banned'] = not props.get('banned', False)
    modified = True
    
    # Lấy thông tin đường
    u = props.get('u', '?')
    v = props.get('v', '?')
    status = "CẤM" if props['banned'] else "BỎ CẤM"
    
    print(f"🚧 {status} đường: u={u}, v={v}")
    
    # Vẽ lại edge này với màu mới
    color = get_edge_color(props)
    for art in edge_artists[idx]:
        art.set_color(color)
    
    fig.canvas.draw_idle()

def on_save(event):
    """Lưu thay đổi vào file"""
    if not modified:
        print("ℹ️  Không có thay đổi để lưu")
        return
    
    print(f"💾 Đang lưu vào {edges_file}...")
    with open(edges_file, 'w', encoding='utf-8') as f:
        json.dump(edges_data, f, ensure_ascii=False, indent=2)
    
    # Đếm số đường bị cấm
    banned_count = sum(1 for f in edges_data['features'] if f['properties'].get('banned', False))
    flooded_count = sum(1 for f in edges_data['features'] if f['properties'].get('flooded', False))
    
    print(f"✅ Đã lưu!")
    print(f"   • Đường cấm: {banned_count}")
    print(f"   • Đường ngập: {flooded_count}")
    print(f"   • Thời gian: {time_of_day}")
    print(f"   • Thời tiết: {weather}")

def on_reset(event):
    """Reset tất cả đường cấm"""
    global modified
    for feature in edges_data['features']:
        feature['properties']['banned'] = False
    modified = True
    print("♻️  Đã reset tất cả đường cấm")
    redraw_all_edges()

# ===== Vẽ giao diện =====
fig, ax = plt.subplots(figsize=(14, 10))
plt.subplots_adjust(left=0.15, bottom=0.15, right=0.95, top=0.92)

# Vẽ edges lần đầu
update_traffic_flooded()
redraw_all_edges()

# Thiết lập trục
ax.set_xlabel("Kinh độ (Longitude)", fontsize=10)
ax.set_ylabel("Vĩ độ (Latitude)", fontsize=10)
ax.grid(True, alpha=0.3)

# ===== Buttons và Radio Buttons =====
# Radio: Thời gian
ax_time = plt.axes([0.02, 0.7, 0.1, 0.15])
radio_time = RadioButtons(ax_time, ('Cao', 'Thấp'), active=1)
radio_time.on_clicked(on_time_change)

# Radio: Thời tiết
ax_weather = plt.axes([0.02, 0.5, 0.1, 0.15])
radio_weather = RadioButtons(ax_weather, ('Mưa', 'Khô'), active=1)
radio_weather.on_clicked(on_weather_change)

# Button: Lưu
ax_save = plt.axes([0.02, 0.35, 0.1, 0.05])
btn_save = Button(ax_save, '💾 LƯU', color='lightgreen', hovercolor='green')
btn_save.on_clicked(on_save)

# Button: Reset
ax_reset = plt.axes([0.02, 0.28, 0.1, 0.05])
btn_reset = Button(ax_reset, '♻️ RESET', color='lightcoral', hovercolor='red')
btn_reset.on_clicked(on_reset)

# Legend
legend_handles = [
    plt.Line2D([0],[0], color="blue", lw=3, label="Hai chiều"),
    plt.Line2D([0],[0], color="green", lw=3, label="Một chiều"),
    plt.Line2D([0],[0], color="#FFA500", lw=3, label="Tắc đường"),
    plt.Line2D([0],[0], color="#8A2BE2", lw=3, label="Ngập nước"),
    plt.Line2D([0],[0], color="#8B4513", lw=3, label="Tắc + Ngập"),
    plt.Line2D([0],[0], color="#FF0000", lw=3, label="❌ CẤM"),
]
ax.legend(handles=legend_handles, loc="lower left", fontsize=9)

# Kết nối sự kiện click
fig.canvas.mpl_connect("button_press_event", on_click)

print("\n" + "="*60)
print("📋 HƯỚNG DẪN SỬ DỤNG:")
print("="*60)
print("1. Chọn THỜI GIAN (Cao điểm / Thấp điểm)")
print("2. Chọn THỜI TIẾT (Mưa / Khô)")
print("3. Click vào ĐƯỜNG để CẤM/BỎ CẤM (đường đỏ = cấm)")
print("4. Nhấn '💾 LƯU' để lưu thay đổi")
print("5. Nhấn '♻️ RESET' để bỏ tất cả đường cấm")
print("="*60 + "\n")

plt.show()

# Nhắc lưu nếu có thay đổi chưa lưu
if modified:
    print("\n⚠️  BẠN CÓ THAY ĐỔI CHƯA LƯU!")
    save = input("Lưu ngay bây giờ? (y/n): ").strip().lower()
    if save == 'y':
        with open(edges_file, 'w', encoding='utf-8') as f:
            json.dump(edges_data, f, ensure_ascii=False, indent=2)
        print("✅ Đã lưu!")
