# TanklessGPMMatrix (`https://tanklessgpmmatrix.com`)

Production 241-page static engineering matrix for tankless water heater sizing:
- **60 Simultaneous Fixture GPM Scenarios** (`/gpm/`) across Cold (42°F), Moderate (55°F), and Warm (68°F) groundwater zones.
- **50 US State Winter Groundwater & Derating Guides** (`/states/`) covering USGS winter inlet water temperatures, ΔT to 120°F, gas vs electric winter GPM collapse, and freeze-protection rules.
- **66 Electric Tankless & Hybrid Heat-Pump Panel Guides** (`/electric-tankless/`) detailing 8kW–36kW NEC multi-breaker arrays (`3× 40A = 120A`, `4× 40A = 160A`), copper AWG gauge, 100A/150A/200A service panel traps, and 50/65/80-gal HPWH alternatives.
- **60 Gas Tankless BTU, Pipe & Venting Guides** (`/gas-tankless/`) covering 120k–199k BTU NG/LP condensing vs non-condensing units, `1/2"` vs `3/4"` vs `1"` gas pipe sizing, Category III vs IV PVC venting, and Navien/Rinnai/Rheem/Takagi comparisons.

## Build
```bash
npm run build
```
Generates JSON datasets in `data/` and compiles 241 indexed HTML pages (+ `404.html` + `sitemap.xml` + Cloudflare edge assets) into `dist/`.
