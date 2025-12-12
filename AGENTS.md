# AGENTS.md - Katseye Project

## Project Overview
**Katseye** là ứng dụng web tìm đường thông minh cho khu vực Hai Bà Trưng, Hà Nội, sử dụng thuật toán A* với khả năng:
- Tìm đường tối ưu giữa 2 điểm
- Tự động tìm node gần nhất khi click vào bản đồ
- Mô phỏng điều kiện giao thông: ngập lụt, tắc đường, đường cấm
- Admin mode để quản lý điều kiện đường

## Tech Stack
- **Frontend**: Vanilla JavaScript (ES6+), HTML5, CSS3
- **Map Library**: Leaflet.js 1.9.4
- **Algorithm**: A* pathfinding
- **Data Format**: GeoJSON
- **Backend**: Python HTTP Server (development)

## File Structure
```
Katseye/
├── index.html              # Main HTML file (2 tabs: User & Admin)
├── main.js                 # Core application logic (1149 lines)
├── astar.js                # A* pathfinding algorithm
├── config.js               # Configuration constants
├── utils.js                # Utility functions
├── mapRenderer.js          # Map rendering functions
├── dataLoader.js           # Data loading utilities
├── style.css               # Styling
├── prop/                   # Python admin tools & data
│   ├── admin.py            # Python GUI for traffic management
│   ├── nodes_simplified.geojson    # Node data
│   ├── edges_simplified.geojson    # Edge data
│   └── edges_dynamic.geojson       # Dynamic edge data
└── AGENTS.md              # This file
```

## Setup Commands

### Development Server
```bash
# Navigate to project directory
cd c:\Users\ADMIN\Downloads\Katseye

# Start Python HTTP server
python -m http.server 8000

# Open in browser
# http://localhost:8000
```

### Python Admin Tools (Optional)
```bash
cd prop

# Install dependencies
pip install matplotlib shapely

# Run admin GUI
python admin.py
```

## Development Tips

### Working with Map
- Map is initialized with Leaflet.js automatically
- Center: `[21.0065, 105.857]` (Hai Bà Trưng district)
- Zoom level: 14
- All coordinates are in format `[latitude, longitude]` for Leaflet
- GeoJSON uses `[longitude, latitude]` format

### Working with Nodes
- Nodes data stored in `nodesData` global array
- Each node has: `osmid`, `lat`, `lon`
- Access via: `node.properties.osmid`, `node.geometry.coordinates`

### Working with Edges
- Edges data stored in `edgesData` global array
- Each edge has properties:
  - `u`, `v`: start/end node IDs
  - `length`: distance in meters
  - `highway`: road type (primary, secondary, residential, etc.)
  - `oneway`: boolean
  - `traffic`: 0-1 (traffic level)
  - `flooded`: boolean
  - `banned`: boolean
  - `cost_factor`: calculated weight for A*

### Key Global Variables
```javascript
let selectedNodes = [];          // User selected nodes
let currentRoute = null;         // Current route result
let isFloodEnabled = false;      // Flood mode
let isBanEnabled = false;        // Ban mode
let isJamEnabled = false;        // Traffic jam mode
let isAutoRouteMode = false;     // Auto-route mode
let map, markersLayer, edgesLayer, routeLayer;  // Leaflet layers
let nodesData, edgesData, graphData;  // Data structures
```

## Code Style

### JavaScript Conventions
- Use `let`/`const` instead of `var`
- Async/await for asynchronous operations
- Arrow functions for callbacks
- Descriptive variable names in camelCase
- Functions should have clear, single responsibility

### Naming Conventions
- Functions: `camelCase` (e.g., `findNearestNode`, `toggleAutoRouteMode`)
- Constants: `UPPER_CASE` in `config.js`
- Event handlers: prefix with `on` or `handle` (e.g., `onClick`, `handleNodeClick`)
- Boolean flags: prefix with `is` (e.g., `isFloodEnabled`)

### Code Organization
- Global variables at top of file
- Helper functions in middle
- Event handlers and UI updates together
- Main initialization at bottom

### Comments
- Use Vietnamese for user-facing messages
- Use English for technical comments
- Document complex algorithms
- Explain "why" not "what" in comments

## Feature Implementations

### 1. Auto Route Mode (Tự động tìm đường)
**Location**: `main.js` lines ~900-1000

**How it works**:
1. User clicks "🎯 Bật chế độ" button
2. `isAutoRouteMode` becomes `true`
3. First click: finds nearest node, shows green marker 🟢
4. Second click: finds nearest node, shows red marker 🔴, automatically runs A*
5. Route is displayed with golden line

**Key Functions**:
- `toggleAutoRouteMode()`: Enable/disable mode
- `findNearestNode(lon, lat)`: Find closest node to click position
- `handleAutoRouteClick(event)`: Process map clicks in auto mode

**Algorithm**:
```javascript
// Find nearest node
for each node in nodesData:
    distance = sqrt((lon - node.lon)² + (lat - node.lat)²)
    if distance < minDistance:
        minDistance = distance
        nearestNode = node
```

### 2. A* Pathfinding
**Location**: `astar.js`

**Cost Calculation**:
```javascript
cost_factor = (1 + traffic) × (flood ? 3.0 : 1.0)
// traffic: 0-1 range
// flood: boolean
// banned edges are excluded from graph
```

### 3. Traffic Conditions
**Managed by**:
- `isFloodEnabled`: Flood simulation
- `isJamEnabled`: Traffic jam detection
- `isBanEnabled`: Manual road blocking

**Update Function**:
```javascript
recalculateGraph() {
    // Updates cost_factor for all edges
    // Rebuilds graph excluding banned edges
    // Re-runs pathfinding if route exists
}
```

## Testing Instructions

### Manual Testing Checklist
- [ ] Map loads correctly
- [ ] Click 2 nodes in User tab → Route displays
- [ ] Enable Auto Route mode → Click 2 locations → Route displays
- [ ] Enable Flood → Purple roads appear
- [ ] Enable Ban → Click roads to ban (red)
- [ ] Enable Jam → Traffic colors update
- [ ] Reset button clears all conditions
- [ ] Switch between tabs works smoothly

### Browser Console Tests
```javascript
// Check data loaded
console.log('Nodes:', nodesData.length);
console.log('Edges:', edgesData.length);

// Check global state
console.log('Auto mode:', isAutoRouteMode);
console.log('Selected nodes:', selectedNodes);

// Test find nearest node
const result = findNearestNode(105.857, 21.008);
console.log('Nearest:', result.node.properties.osmid);
```

### Common Issues
1. **Map not loading**: Check Leaflet CDN connection
2. **No route found**: Check if banned roads block path
3. **Markers not appearing**: Check layer initialization
4. **Click not working**: Check event handlers attached

## Pull Request Guidelines

### Before Committing
- [ ] Test all features manually
- [ ] Check browser console for errors (F12)
- [ ] Verify no console warnings
- [ ] Test in Chrome and Firefox
- [ ] Code follows style conventions

### Commit Message Format
```
[Component] Brief description

- Detailed change 1
- Detailed change 2

Example:
[AutoRoute] Add auto route finding feature

- Add findNearestNode() function
- Add handleAutoRouteClick() event handler
- Update UI with toggle button
- Add markers for selected positions
```

### Code Review Checklist
- Does it work in auto route mode?
- Does it work with existing features (flood, ban, jam)?
- Are global variables properly managed?
- Are markers cleaned up on mode toggle?
- Is the UI intuitive?

## Important Notes

### GeoJSON Coordinate Order
⚠️ **Critical**: GeoJSON uses `[longitude, latitude]` but Leaflet uses `[latitude, longitude]`

Always convert:
```javascript
// GeoJSON to Leaflet
const [lon, lat] = node.geometry.coordinates;
L.marker([lat, lon])  // Note the swap!

// Leaflet to GeoJSON
const latlng = e.latlng;
findNearestNode(latlng.lng, latlng.lat)  // Note: lng first
```

### Performance Considerations
- Node search is O(n), acceptable for ~300 nodes
- A* is optimized with heuristic
- Edge rendering limited to visible roads by default
- Use `renderEdges(edges, showAll=true)` to show all roads

### Memory Management
- Clean up markers when switching modes
- Clear layers before redrawing
- Remove event listeners when not needed

## Extension Ideas
- [ ] Add route history
- [ ] Save/load traffic scenarios
- [ ] Multi-waypoint routing
- [ ] Real-time traffic data integration
- [ ] Mobile responsive design
- [ ] Export route as GPX/KML
- [ ] Voice navigation
- [ ] Avoid specific road types
- [ ] Time-based routing (peak hours)
- [ ] Alternative route suggestions

## Contact & Support
- GitHub: [Your Repo URL]
- Issues: Report bugs and feature requests
- Documentation: See `README.md`

---

**Last Updated**: December 12, 2025
**Version**: 1.0.0
**License**: [Your License]
