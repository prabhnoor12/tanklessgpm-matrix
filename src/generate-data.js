/**
 * TanklessGPMMatrix — Plumbing, Thermal & NEC Electrical Dataset Generator
 * Generates:
 *   - data/gpm.json (60 simultaneous fixture scenarios × groundwater zones)
 *   - data/states.json (50 US states winter groundwater ΔT & GPM derating)
 *   - data/electric.json (66 electric tankless 8kW–36kW & hybrid HPWH panel guides)
 *   - data/gas.json (60 gas tankless 120k–199k BTU, pipe sizing, venting & brand specs)
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

function round1(n) { return Math.round(n * 10) / 10; }
function round2(n) { return Math.round(n * 100) / 100; }

// Standard plumbing engineering equations:
// Gas input BTU/hr = GPM * 500 * ΔT / efficiency
// Electric input kW = GPM * ΔT / 6.83
function calcGasBtu(gpm, deltaT, eff = 0.96) {
  return Math.ceil((gpm * 500 * deltaT) / eff);
}
function calcElecKw(gpm, deltaT) {
  return round2((gpm * deltaT) / 6.83);
}
function calcGasGpm(btu, deltaT, eff = 0.96) {
  return round2((btu * eff) / (500 * deltaT));
}
function calcElecGpm(kw, deltaT) {
  return round2((kw * 6.83) / deltaT);
}

function recGasClass(btuCond) {
  if (btuCond <= 120000) return { label: '120,000 BTU Condensing Gas', btu: 120000, pipe: '1/2" (≤20 ft) or 3/4" Black Iron' };
  if (btuCond <= 150000) return { label: '150,000 BTU Condensing Gas', btu: 150000, pipe: '3/4" Black Iron or 3/4" CSST' };
  if (btuCond <= 160000) return { label: '160,000 BTU Condensing Gas', btu: 160000, pipe: '3/4" Black Iron (≤50 ft)' };
  if (btuCond <= 180000) return { label: '180,000 BTU Condensing Gas', btu: 180000, pipe: '3/4" Black Iron (≤40 ft) or 1" Trunk' };
  if (btuCond <= 199000) return { label: '199,000 BTU Condensing Gas', btu: 199000, pipe: '3/4" (≤30 ft) or 1" Black Iron' };
  return { label: 'Dual Cascaded 199k BTU (398k BTU Total)', btu: 398000, pipe: '1-1/4" Main Gas Trunk + Dedicated Manifold' };
}

function recElecSpec(kwReq) {
  if (kwReq <= 8) return { kwClass: 8, breakers: '1× 40A DP (40A)', wire: '8 AWG Copper', minPanel: '100A', verdict: 'Passes 100A+ panel cleanly' };
  if (kwReq <= 11) return { kwClass: 11, breakers: '1× 60A DP (60A)', wire: '6 AWG Copper', minPanel: '100A–150A', verdict: 'Verify NEC 220 load on 100A panel' };
  if (kwReq <= 13) return { kwClass: 13, breakers: '1× 60A DP (60A)', wire: '6 AWG Copper', minPanel: '125A–150A', verdict: '150A panel recommended' };
  if (kwReq <= 18) return { kwClass: 18, breakers: '2× 40A DP (80A)', wire: '2× 8 AWG Copper', minPanel: '150A', verdict: 'Fails 100A panel; requires 150A–200A service' };
  if (kwReq <= 24) return { kwClass: 24, breakers: '3× 40A DP (120A)', wire: '3× 8 AWG Copper', minPanel: '200A', verdict: 'Fails 100A/150A panel; requires 200A service' };
  if (kwReq <= 27) return { kwClass: 27, breakers: '3× 40A DP (120A)', wire: '3× 8 AWG Copper', minPanel: '200A', verdict: 'Consumes 60% of a 200A panel — NEC load calc required' };
  if (kwReq <= 36) return { kwClass: 36, breakers: '4× 40A DP (160A)', wire: '4× 8 AWG Copper', minPanel: '200A–320A', verdict: 'Panel Trap: 160A draw often forces a 320A/400A upgrade or Gas/Hybrid' };
  return { kwClass: 45, breakers: 'Exceeds 36kW Single-Unit Max (>160A)', wire: 'Commercial 3-Phase / Dual 27kW', minPanel: '400A+ (Gas Strongly Recommended)', verdict: 'Impractical for residential electric — switch to 199k BTU Gas or 80-Gal HPWH' };
}

// =========================================================================
// 1. GPM.JSON — 60 Simultaneous Fixture Scenarios (20 combos × 3 zones)
// =========================================================================
const fixtureScenarios = [
  { key: '1-shower', name: '1 Standard Shower', fixtures: ['1× Standard Shower (2.0 GPM)'], gpm: 2.0, context: 'Single-bath cabin, ADU, or studio apartment morning shower.' },
  { key: '1-shower-bath-sink', name: '1 Shower + Bathroom Sink', fixtures: ['1× Standard Shower (2.0 GPM)', '1× Bathroom Faucet (1.0 GPM)'], gpm: 3.0, context: 'Couple sharing one bathroom during peak morning routine.' },
  { key: '1-shower-kitchen-sink', name: '1 Shower + Kitchen Sink', fixtures: ['1× Standard Shower (2.0 GPM)', '1× Kitchen Faucet (1.5 GPM)'], gpm: 3.5, context: 'One person showering while washing dishes or filling pots in the kitchen.' },
  { key: '1-shower-dishwasher', name: '1 Shower + Dishwasher', fixtures: ['1× Standard Shower (2.0 GPM)', '1× Energy Star Dishwasher (1.5 GPM)'], gpm: 3.5, context: 'Evening shower overlapping with a dishwasher hot-water fill cycle.' },
  { key: '1-shower-washing-machine', name: '1 Shower + Washing Machine', fixtures: ['1× Standard Shower (2.0 GPM)', '1× Front-Load Washer Hot Fill (2.0 GPM)'], gpm: 4.0, context: 'Shower running while laundry machine opens its hot-water solenoid valve.' },
  { key: '2-showers', name: '2 Showers Simultaneously', fixtures: ['2× Standard Showers (2.0 GPM each)'], gpm: 4.0, context: 'Most common 2-bathroom family peak demand test.' },
  { key: '2-showers-bath-sink', name: '2 Showers + Bathroom Faucet', fixtures: ['2× Standard Showers (2.0 GPM each)', '1× Bathroom Sink (1.0 GPM)'], gpm: 5.0, context: 'Two active showers plus a third family member shaving or washing hands.' },
  { key: '2-showers-kitchen-sink', name: '2 Showers + Kitchen Sink', fixtures: ['2× Standard Showers (2.0 GPM each)', '1× Kitchen Sink (1.5 GPM)'], gpm: 5.5, context: 'Busy 3-bedroom family morning with two showers and breakfast cleanup.' },
  { key: '2-showers-dishwasher', name: '2 Showers + Dishwasher', fixtures: ['2× Standard Showers (2.0 GPM each)', '1× Dishwasher (1.5 GPM)'], gpm: 5.5, context: 'After-dinner cleanup coinciding with two simultaneous showers.' },
  { key: '2-showers-washing-machine', name: '2 Showers + Washing Machine', fixtures: ['2× Standard Showers (2.0 GPM each)', '1× Washing Machine (2.0 GPM)'], gpm: 6.0, context: 'High-demand household peak where laundry draw hits during twin showers.' },
  { key: '2-showers-dishwasher-kitchen', name: '2 Showers + Dishwasher + Kitchen Sink', fixtures: ['2× Showers (4.0 GPM)', '1× Dishwasher (1.5 GPM)', '1× Kitchen Sink (1.5 GPM)'], gpm: 7.0, context: 'Full family rush hour stretching single-unit condensing gas capacity.' },
  { key: '3-showers', name: '3 Showers Simultaneously', fixtures: ['3× Standard Showers (2.0 GPM each)'], gpm: 6.0, context: 'Three-bathroom home or multi-generational house morning peak.' },
  { key: '3-showers-dishwasher', name: '3 Showers + Dishwasher', fixtures: ['3× Standard Showers (2.0 GPM each)', '1× Dishwasher (1.5 GPM)'], gpm: 7.5, context: 'Large 3-bath household running an appliance alongside three showers.' },
  { key: '3-showers-washing-machine', name: '3 Showers + Washing Machine', fixtures: ['3× Standard Showers (2.0 GPM each)', '1× Washing Machine (2.0 GPM)'], gpm: 8.0, context: 'Peak 8.0 GPM load that exceeds 199k BTU gas units in cold northern winters.' },
  { key: '3-showers-kitchen-laundry', name: '3 Showers + Kitchen Sink + Laundry', fixtures: ['3× Showers (6.0 GPM)', '1× Kitchen Sink (1.5 GPM)', '1× Washing Machine (2.0 GPM)'], gpm: 9.5, context: 'Extreme 9.5 GPM luxury family peak requiring dual-cascaded gas units in cold zones.' },
  { key: 'soaking-tub-1-shower', name: 'Soaking Tub + 1 Shower', fixtures: ['1× Deep Soaking Tub Filler (4.0 GPM)', '1× Standard Shower (2.0 GPM)'], gpm: 6.0, context: 'Roman tub filler running fast hot fill while a second bath shower operates.' },
  { key: 'soaking-tub-2-showers', name: 'Soaking Tub + 2 Showers', fixtures: ['1× Soaking Tub Filler (4.0 GPM)', '2× Standard Showers (4.0 GPM)'], gpm: 8.0, context: 'Master suite soaking tub fill plus two kids bathroom showers at once.' },
  { key: 'rain-shower-body-sprays', name: 'Rain Showerhead + Body Sprays', fixtures: ['1× 2.5 GPM Rain Showerhead', '3× Body Sprays (1.5 GPM each = 4.5 GPM)'], gpm: 7.0, context: 'Custom spa walk-in shower valve drawing 7.0 GPM from a single stall.' },
  { key: 'kitchen-dishwasher-laundry', name: 'Kitchen Sink + Dishwasher + Washing Machine', fixtures: ['1× Kitchen Sink (1.5 GPM)', '1× Dishwasher (1.5 GPM)', '1× Washing Machine (2.0 GPM)'], gpm: 5.0, context: 'Chore-day simultaneous appliance peak with zero showers running.' },
  { key: '4-showers-peak', name: '4 Showers Simultaneously (Large Family)', fixtures: ['4× Standard Showers (2.0 GPM each)'], gpm: 8.0, context: 'Four-bathroom home, short-term rental cabin, or guest-house morning rush.' }
];

const zones = [
  { key: 'cold-climate', label: 'Cold Groundwater (42°F)', shortZone: 'Cold 42°F', inletF: 42, deltaT: 78, region: 'Northern US, Upper Midwest, New England & Mountain States (MN, MI, NY, ME, CO, MT)' },
  { key: 'moderate-climate', label: 'Moderate Groundwater (55°F)', shortZone: 'Moderate 55°F', inletF: 55, deltaT: 65, region: 'Mid-Atlantic, Pacific Northwest, Ohio Valley & Upper South (VA, PA, WA, OR, TN, NC)' },
  { key: 'warm-climate', label: 'Warm Groundwater (68°F)', shortZone: 'Warm 68°F', inletF: 68, deltaT: 52, region: 'Sunbelt, Gulf Coast, Florida, Southern Texas & Desert Southwest (FL, TX, AZ, LA, HI)' }
];

const gpmPages = [];
for (const sc of fixtureScenarios) {
  for (const z of zones) {
    const btuCond = calcGasBtu(sc.gpm, z.deltaT, 0.96);
    const btuNonCond = calcGasBtu(sc.gpm, z.deltaT, 0.82);
    const kwReq = calcElecKw(sc.gpm, z.deltaT);
    const gasRec = recGasClass(btuCond);
    const elecRec = recElecSpec(kwReq);
    const slug = `${sc.key}-${z.key}-tankless-sizing`;
    const shortLabel = `${sc.name} (${z.shortZone} — ${sc.gpm.toFixed(1)} GPM)`;
    const title = `${sc.name} Tankless Water Heater Size — ${z.shortZone} (${sc.gpm.toFixed(1)} GPM, ${(btuCond/1000).toFixed(0)}k BTU / ${kwReq} kW)`;
    const h1 = `${sc.name} Tankless Sizing in ${z.label}`;
    const metaDescription = `Exact tankless sizing for ${sc.name} (${sc.gpm.toFixed(1)} GPM) with ${z.inletF}°F incoming water (ΔT ${z.deltaT}°F): requires ${btuCond.toLocaleString()} BTU condensing gas or ${kwReq} kW electric (${elecRec.breakers}).`;

    const gasMax199 = calcGasGpm(199000, z.deltaT, 0.96);
    const elecMax36 = calcElecGpm(36, z.deltaT);
    const singleGasPasses = gasMax199 >= sc.gpm;
    const singleElecPasses = elecMax36 >= sc.gpm;

    const snippetQuestion = `What size tankless water heater runs ${sc.name.toLowerCase()} in ${z.shortZone.toLowerCase()} groundwater?`;
    const snippetAnswer = `Running ${sc.name} demands ${sc.gpm.toFixed(1)} GPM total flow. With ${z.inletF}°F incoming groundwater heated to 120°F (ΔT ${z.deltaT}°F), you need ${btuCond.toLocaleString()} BTU/hr condensing gas (${gasRec.label}) or ${kwReq} kW electric (${elecRec.breakers}, min ${elecRec.minPanel} panel).`;

    gpmPages.push({
      slug,
      scenarioKey: sc.key,
      scenarioName: sc.name,
      fixtures: sc.fixtures,
      gpm: sc.gpm,
      zoneKey: z.key,
      zoneLabel: z.label,
      shortZone: z.shortZone,
      inletF: z.inletF,
      targetF: 120,
      deltaT: z.deltaT,
      region: z.region,
      context: sc.context,
      btuCond,
      btuNonCond,
      kwReq,
      gasRec,
      elecRec,
      gasMax199,
      elecMax36,
      singleGasPasses,
      singleElecPasses,
      shortLabel,
      title,
      h1,
      metaDescription,
      snippetQuestion,
      snippetAnswer,
      faqs: [
        {
          q: `Can a single 199,000 BTU gas tankless handle ${sc.name.toLowerCase()} at ${z.inletF}°F inlet water?`,
          a: singleGasPasses
            ? `Yes. At ΔT ${z.deltaT}°F (${z.inletF}°F to 120°F), a 199,000 BTU condensing unit (0.96 UEF) delivers ${gasMax199} GPM, leaving ${round2(gasMax199 - sc.gpm)} GPM of reserve headroom above your ${sc.gpm.toFixed(1)} GPM load.`
            : `No — at ΔT ${z.deltaT}°F, even a top-tier 199,000 BTU condensing gas tankless tops out at ${gasMax199} GPM, which is ${round2(sc.gpm - gasMax199)} GPM short of ${sc.gpm.toFixed(1)} GPM. Either throttle showerheads to 1.5–1.75 GPM or cascade two 199k BTU units.`
        },
        {
          q: `Can an electric tankless water heater run ${sc.name.toLowerCase()} in ${z.shortZone.toLowerCase()} climates?`,
          a: singleElecPasses
            ? `It can, requiring ${kwReq} kW (${elecRec.kwClass} kW class) with ${elecRec.breakers} breakers and ${elecRec.wire}. However, verify your home has at least a ${elecRec.minPanel} main electrical panel before buying.`
            : `No single residential electric tankless can sustain ${sc.gpm.toFixed(1)} GPM at ΔT ${z.deltaT}°F. Even a massive 36 kW unit (${elecMax36} GPM max) drawing 150A (4× 40A breakers) falls short by ${round2(sc.gpm - elecMax36)} GPM. Choose gas or an 80-gallon hybrid heat-pump tank.`
        },
        {
          q: `How does switching to 1.5 GPM WaterSense showerheads change this sizing?`,
          a: `Dropping each 2.0 GPM showerhead to a 1.5 GPM WaterSense laminar head cuts thermal demand by 25% per shower—saving roughly ${Math.round((0.5 * 500 * z.deltaT) / 0.96).toLocaleString()} BTU/hr or ${round2((0.5 * z.deltaT) / 6.83)} kW per active shower at ΔT ${z.deltaT}°F.`
        }
      ]
    });
  }
}

// =========================================================================
// 2. STATES.JSON — All 50 US States Winter Groundwater & Derating Matrix
// =========================================================================
const statesRaw = [
  ['Alabama', 'AL', 62, 74, 'Moderate-Warm', 'Outdoor install permitted in southern counties with ceramic freeze kit; indoor attic/garage preferred in northern AL (Huntsville/Birmingham).'],
  ['Alaska', 'AK', 37, 46, 'Arctic Extreme', 'Strict indoor heated mechanical room required. Direct-vent sealed combustion with concentric intake prevents freeze-back through heat exchanger.'],
  ['Arizona', 'AZ', 65, 79, 'Warm Desert', 'High desert (Flagstaff) drops to 42°F winter water; Phoenix/Tucson stays 65°F+. Scale-heavy hard water (>15 GPG) mandates annual vinegar descaling.'],
  ['Arkansas', 'AR', 58, 70, 'Moderate', 'Indoor garage or utility closet preferred. Winter cold snaps below 15°F require insulated outdoor lines and check valve protection.'],
  ['California', 'CA', 58, 69, 'Mild-Moderate', 'Coastal & SoCal (60–64°F) favor outdoor tankless; Sierra Nevada requires 42°F sizing. Low-NOx SCAQMD Rule 1146.2 certified gas units required.'],
  ['Colorado', 'CO', 43, 55, 'Cold High-Altitude', 'High-altitude derating (~2–4% BTU loss per 1,000 ft above 2,000 ft). Condensing PVC units with automatic altitude dip-switches strongly preferred.'],
  ['Connecticut', 'CT', 45, 58, 'Cold Northeast', 'Indoor basement installation mandatory. Route condensate drain strictly indoors through a limestone neutralizer to avoid ice-plug shutoffs.'],
  ['Delaware', 'DE', 52, 64, 'Moderate Mid-Atlantic', 'Indoor utility room or conditioned crawlspace. 199k BTU condensing gas easily handles 2–3 simultaneous winter showers.'],
  ['Florida', 'FL', 72, 80, 'Tropical Warm', 'Best US state for electric tankless: 72°F winter water means only ΔT 48°F, letting a 27kW unit deliver 3.84 GPM—still requires 200A service panel.'],
  ['Georgia', 'GA', 60, 72, 'Warm Southeast', 'Atlanta metro sees 57–60°F winter inlet water; South GA reaches 66°F. Outdoor units need heat-traced isolation valves for brief sub-20°F nights.'],
  ['Hawaii', 'HI', 74, 78, 'Tropical Island', 'Warmest groundwater in the US (ΔT 46°F). Solar thermal + 18kW–24kW electric tankless or hybrid heat pump dominates due to high electricity rates.'],
  ['Idaho', 'ID', 44, 56, 'Cold Mountain', 'Indoor installation only. Boise & Northern ID winter groundwater drops to 42–44°F; verify altitude combustion calibration above 2,500 ft.'],
  ['Illinois', 'IL', 44, 59, 'Cold Midwest', 'Lake Michigan winter water plunges to 39–44°F. Avoid electric tankless for whole-house multi-shower homes; specify 199k BTU condensing gas.'],
  ['Indiana', 'IN', 47, 60, 'Cold Midwest', 'Indoor basement or heated garage install. Hard limestone well/city water (15–22 GPG) requires a water softener or scale-inhibitor cartridge.'],
  ['Iowa', 'IA', 43, 56, 'Cold Upper Midwest', 'Deep-freeze winter inlet water (42–44°F) cuts tankless nameplate GPM by nearly 40%. Install internal check valve to prevent wind-driven coil freeze.'],
  ['Kansas', 'KS', 50, 63, 'Continental Plains', 'Indoor mechanical room required. Wide seasonal swing (48–52°F winter to 65°F summer) makes modulating 10:1 turndown condensing gas ideal.'],
  ['Kentucky', 'KY', 53, 66, 'Moderate Valley', 'Indoor basement or conditioned closet. Moderate ΔT 67°F lets 180k–199k BTU gas units comfortably run 2 showers plus dishwasher in January.'],
  ['Louisiana', 'LA', 66, 78, 'Warm Gulf', 'Warm 66°F winter water allows outdoor installation with freeze-protection valves; 27kW–36kW electric works well if 200A service has spare capacity.'],
  ['Maine', 'ME', 41, 53, 'Sub-Arctic Northeast', '41°F winter water yields ΔT 79°F. Even 36kW electric drops to 3.11 GPM (barely 1.5 showers); 199k BTU LP/NG condensing gas is the gold standard.'],
  ['Maryland', 'MD', 51, 64, 'Moderate Mid-Atlantic', 'Indoor utility room or basement. Condensing 2" PVC venting simplifies retrofits in rowhomes and suburban townhouses.'],
  ['Massachusetts', 'MA', 44, 57, 'Cold Northeast', 'Indoor basement install required. Mass Save rebates strongly incentivize 0.96 UEF condensing gas or 240V hybrid heat-pump water heaters.'],
  ['Michigan', 'MI', 42, 56, 'Cold Great Lakes', '42°F Great Lakes winter inlet water causes severe electric GPM collapse (27kW yields only 2.36 GPM). Specify 199k BTU condensing gas indoors.'],
  ['Minnesota', 'MN', 40, 54, 'Arctic Upper Midwest', '40°F winter water (ΔT 80°F) demands maximum thermal horsepower. Never mount outdoors; keep combustion intake & condensate line inside heated envelope.'],
  ['Mississippi', 'MS', 63, 75, 'Warm South', '63°F winter water (ΔT 57°F) allows 160k–199k BTU gas or 27kW electric on 200A panels. Insulate exterior copper/PEX stubs for occasional Gulf freezes.'],
  ['Missouri', 'MO', 51, 64, 'Moderate-Cold', 'Indoor basement install preferred across KC and St. Louis. Add condensate neutralizer and isolation flush kit for karst-region hard water.'],
  ['Montana', 'MT', 41, 52, 'Cold Mountain', '41°F winter water plus 3,000–5,500 ft altitude derating. Size gas units with a 15% altitude buffer and install strictly indoors with sealed direct-vent.'],
  ['Nebraska', 'NE', 46, 59, 'Cold Plains', 'Indoor mechanical room mandatory. Sub-zero plains wind can freeze heat exchangers through exhaust vents if a backflow damper is omitted.'],
  ['Nevada', 'NV', 57, 70, 'Arid Mixed', 'Las Vegas (60°F) vs Reno/Tahoe (44°F). Extreme water hardness in Southern NV (16–20 GPG) requires a scale filter and yearly descaling flush.'],
  ['New Hampshire', 'NH', 42, 55, 'Cold Northeast', '42°F winter well water + heavy propane usage. Verify 500-gallon LP tank vaporization rate in sub-zero weather for 199k BTU units.'],
  ['New Jersey', 'NJ', 49, 62, 'Cold-Moderate', 'Indoor basement or utility closet. Older 100A/150A suburban panels cannot support whole-house electric tankless—condensing gas or 30A HPWH wins.'],
  ['New Mexico', 'NM', 53, 66, 'High Desert', 'Albuquerque/Santa Fe elevation (5,000–7,000 ft) derates gas BTU output by 12–20%. Choose altitude-compensated condensing models like Navien/Rinnai.'],
  ['New York', 'NY', 44, 58, 'Cold Northeast', 'NYC Catskill water and Upstate wells run 41–46°F in January. Indoor direct-vent condensing gas or hybrid HPWH avoids brutal electric panel traps.'],
  ['North Carolina', 'NC', 57, 69, 'Moderate Southeast', 'Piedmont/Coastal NC (57–60°F) allows indoor or freeze-protected garage installs; Blue Ridge mountains require 48°F cold-zone sizing.'],
  ['North Dakota', 'ND', 39, 52, 'Arctic Plains', '39°F winter water (ΔT 81°F) is among the coldest in the Lower 48. Indoor direct-vent 199k BTU condensing gas is mandatory for multi-bath homes.'],
  ['Ohio', 'OH', 47, 60, 'Cold Midwest', '47°F winter groundwater (ΔT 73°F). Indoor basement install with 2" Schedule 40 PVC venting and condensate neutralizer before floor drain.'],
  ['Oklahoma', 'OK', 57, 70, 'Moderate-Warm', 'Indoor garage or utility closet preferred due to sudden arctic fronts. 199k BTU condensing gas yields 6.07 GPM even in January.'],
  ['Oregon', 'OR', 49, 59, 'Cool Pacific NW', 'Mild air but cold Cascade snowmelt water (48–50°F). Electric tankless struggles on older 150A panels; 199k BTU gas or 240V HPWH is ideal.'],
  ['Pennsylvania', 'PA', 47, 60, 'Cold Mid-Atlantic', '47°F winter water across Pittsburgh/Philly suburbs. Indoor basement mounting with dedicated 3/4" or 1" black iron gas trunk prevents flameout.'],
  ['Rhode Island', 'RI', 46, 59, 'Cold Coastal', 'Indoor basement install required. Salt-air coastal corrosion makes Category IV PVC venting vastly longer-lasting than Category III stainless.'],
  ['South Carolina', 'SC', 61, 73, 'Warm Coastal', '61°F winter water (ΔT 59°F). Outdoor units common in Charleston/Myrtle Beach with freeze-protection power backup; check 200A load before electric.'],
  ['South Dakota', 'SD', 41, 54, 'Cold Plains', '41°F winter inlet water (ΔT 79°F). Strictly indoor heated space with sealed 2-pipe concentric or dual-PVC intake/exhaust and freeze check valve.'],
  ['Tennessee', 'TN', 56, 68, 'Moderate South', '56°F winter groundwater (ΔT 64°F). Very favorable for 180k–199k BTU condensing gas (5.97 GPM winter output) and hybrid heat-pump water heaters.'],
  ['Texas', 'TX', 62, 76, 'Warm South-Central', '62°F average (Dallas 57°F, Houston/Austin 65°F). After the 2021 freeze, indoor attic/garage installs with automatic drain-down solenoid valves are best practice.'],
  ['Utah', 'UT', 45, 57, 'Cold Mountain', '45°F Wasatch snowmelt water + 4,300+ ft elevation derating (~10–15% BTU derate). Hard water requires scale cartridge + indoor condensing install.'],
  ['Vermont', 'VT', 41, 53, 'Cold Northeast', '41°F winter well water (ΔT 79°F). Heavy propane market—ensure 2-stage regulator and minimum 3/4" pipe run to feed 199k BTU cold-weather loads.'],
  ['Virginia', 'VA', 53, 66, 'Moderate Mid-Atlantic', '53°F winter water (ΔT 67°F). Indoor utility closet or basement preferred. 199k BTU gas runs 2.8 simultaneous winter showers effortlessly.'],
  ['Washington', 'WA', 47, 57, 'Cool Pacific NW', 'Glacial/mountain runoff keeps winter water 46–48°F despite mild air. Cheap hydro power tempts buyers into 27kW–36kW electric, but watch the 200A panel trap!'],
  ['West Virginia', 'WV', 50, 62, 'Cold-Moderate Appalachian', '50°F winter groundwater (ΔT 70°F). Indoor basement install with sealed combustion and scale protection for rural well water.'],
  ['Wisconsin', 'WI', 41, 55, 'Cold Great Lakes', '41°F winter inlet water (ΔT 79°F). Whole-house electric tankless collapses to 2.3–3.1 GPM; specify indoor 199k BTU condensing gas with PVC venting.'],
  ['Wyoming', 'WY', 40, 52, 'Cold High-Altitude', '40°F winter water + 5,000–7,000 ft altitude derating. Size with 199k BTU high-altitude condensing gas or dual cascade for 3+ bathroom lodges.']
];

const statesPages = statesRaw.map(([name, abbr, winterF, summerF, climateBand, freezeNotes]) => {
  const slug = `${name.toLowerCase().replace(/\s+/g, '-')}-tankless-water-heater-sizing`;
  const deltaT = 120 - winterF;
  const gas199CondGpm = calcGasGpm(199000, deltaT, 0.96);
  const gas199NonCondGpm = calcGasGpm(199000, deltaT, 0.82);
  const gas160CondGpm = calcGasGpm(160000, deltaT, 0.96);
  const elec36Gpm = calcElecGpm(36, deltaT);
  const elec27Gpm = calcElecGpm(27, deltaT);
  const elec18Gpm = calcElecGpm(18, deltaT);

  const gasShowers = round1(gas199CondGpm / 2.0);
  const elec27Showers = round1(elec27Gpm / 2.0);
  const elec36Showers = round1(elec36Gpm / 2.0);
  const elecViable = winterF >= 58 ? 'Viable on 200A Panel (27kW–36kW)' : winterF >= 48 ? 'Marginal (1–2 Showers Max on 36kW)' : 'Not Recommended (Severe Winter GPM Collapse)';

  const shortLabel = `${name} (${abbr}) — ${winterF}°F Winter Water (ΔT ${deltaT}°F)`;
  const title = `${name} Tankless Water Heater Sizing — ${winterF}°F Winter Groundwater & GPM Derating`;
  const h1 = `${name} (${abbr}) Tankless Water Heater Sizing & Winter GPM Derating`;
  const metaDescription = `${name} winter groundwater averages ${winterF}°F (ΔT ${deltaT}°F to 120°F). Compare real winter GPM of 199k BTU gas (${gas199CondGpm} GPM) vs 27kW (${elec27Gpm} GPM) & 36kW (${elec36Gpm} GPM) electric tankless.`;

  const snippetQuestion = `What size tankless water heater do I need in ${name}?`;
  const snippetAnswer = `${name} winter groundwater drops to ${winterF}°F, requiring a ${deltaT}°F temperature rise to reach 120°F. A 199,000 BTU condensing gas tankless delivers ${gas199CondGpm} GPM (${gasShowers} showers), while a 27kW electric drops to ${elec27Gpm} GPM and a 36kW electric delivers ${elec36Gpm} GPM.`;

  return {
    slug,
    name,
    abbr,
    winterF,
    summerF,
    deltaT,
    climateBand,
    freezeNotes,
    gas199CondGpm,
    gas199NonCondGpm,
    gas160CondGpm,
    elec36Gpm,
    elec27Gpm,
    elec18Gpm,
    gasShowers,
    elec27Showers,
    elec36Showers,
    elecViable,
    shortLabel,
    title,
    h1,
    metaDescription,
    snippetQuestion,
    snippetAnswer,
    faqs: [
      {
        q: `What is the winter incoming groundwater temperature in ${name}?`,
        a: `Utility and USGS municipal ground-temperature data places ${name} winter incoming cold water around ${winterF}°F (rising to ~${summerF}°F in late summer). Always size a tankless heater for the ${winterF}°F winter worst case (ΔT ${deltaT}°F to 120°F).`
      },
      {
        q: `How many simultaneous showers can a 199,000 BTU gas tankless run in ${name} during winter?`,
        a: `At ${winterF}°F inlet water (ΔT ${deltaT}°F), a 199,000 BTU condensing gas unit (0.96 UEF) outputs ${gas199CondGpm} GPM—enough for ${Math.floor(gas199CondGpm / 2.0)} full 2.0 GPM showers simultaneously (or ${Math.floor(gas199CondGpm / 1.5)} showers using 1.5 GPM WaterSense heads).`
      },
      {
        q: `Is an electric tankless water heater a good idea in ${name}?`,
        a: `Verdict for ${name}: ${elecViable}. At ${winterF}°F inlet water, a 27kW electric unit (requiring 3× 40A = 120A breakers) produces ${elec27Gpm} GPM and a 36kW unit (4× 40A = 160A breakers) produces ${elec36Gpm} GPM. If your panel is 100A–150A, choose gas or a 30A hybrid heat-pump tank.`
      }
    ]
  };
});

// =========================================================================
// 3. ELECTRIC.JSON — 66 Electric Tankless (8kW–36kW) & Hybrid HPWH Guides
// =========================================================================
const electricPages = [];

// 3A. 16 Core kW Models (8kW to 36kW)
const coreKws = [
  [8, 33, '1× 40A DP (40A)', '8 AWG Copper', '100A', 'Point-of-use sink or warm-climate 1-shower tiny house', 'Passes 100A+ panel'],
  [9, 38, '1× 40A DP (40A)', '8 AWG Copper', '100A', 'Small cabin, studio, or warm-zone single low-flow shower', 'Passes 100A+ panel (near 40A breaker ceiling)'],
  [11, 46, '1× 60A DP (60A)', '6 AWG Copper', '100A–125A', 'Single shower in warm/moderate zones or 2 sinks in cold zones', 'Verify NEC 220 on 100A panel; easy on 150A'],
  [13, 54, '1× 60A DP (60A)', '6 AWG Copper', '125A–150A', '1-bath apartment, ADU, or warm-climate 1 shower + sink', 'Tight on 100A panel; comfortable on 150A+'],
  [14, 58, '2× 40A DP (80A)', '2× 8 AWG Copper', '150A', 'Single shower + faucet in southern/moderate states', 'Requires 2 open double-pole slots (4 spaces) & 150A min'],
  [16, 67, '2× 40A DP (80A)', '2× 8 AWG Copper', '150A', '1.5-bath home in Sunbelt or 1 shower in moderate states', 'Fails 100A panel; needs 150A–200A panel'],
  [18, 75, '2× 40A DP (80A)', '2× 8 AWG Copper', '150A–200A', 'Popular entry whole-house electric for 1–2 bath warm homes', 'Fails 100A panel; requires 150A min (200A with electric heat)'],
  [20, 83, '2× 50A DP (100A)', '2× 6 AWG Copper', '200A', '2-bath warm climate home (FL/TX/AZ)', 'Fails 100A/150A panels; 200A service required'],
  [21, 88, '3× 40A DP (120A)', '3× 8 AWG Copper', '200A', '2-bath southern home or moderate 1.5-shower load', 'Needs 6 panel spaces (3× 40A) & 200A main service'],
  [22, 92, '3× 40A DP (120A)', '3× 8 AWG Copper', '200A', '2-shower moderate/warm household', 'Needs 200A service; watch concurrent EV/dryer loads'],
  [24, 100, '3× 40A DP (120A)', '3× 8 AWG Copper', '200A', 'Whole-house 2-bath in moderate/warm zones (100A draw)', 'Panel Trap on 150A: consumes 100A continuous draw—200A mandatory'],
  [27, 113, '3× 40A DP (120A)', '3× 8 AWG Copper', '200A', 'America’s #1 whole-house electric tankless (2–3 bath warm)', 'Panel Trap: 113A draw (3× 40A = 120A) demands 200A panel + NEC load calc'],
  [28, 117, '3× 40A DP (120A)', '3× 8 AWG Copper', '200A', 'High-output 3-element whole-house electric tankless', 'Consumes 58% of a 200A service alone; 150A panels fail'],
  [29, 121, '3× 40A DP (120A) or 3× 50A', '3× 8 AWG (or 6 AWG)', '200A', 'Stiebel/premium 3-element whole-house unit', '200A service minimum; verify HVAC & EV charger demand'],
  [32, 133, '4× 40A DP (160A)', '4× 8 AWG Copper', '200A–320A', 'Heavy-duty 4-element electric for 2.5–3 bath warm homes', 'Severe Panel Trap: 8 breaker spaces & 133A draw often triggers 320A/400A upgrade'],
  [36, 150, '4× 40A DP (160A)', '4× 8 AWG Copper', '200A–400A', 'Maximum residential electric tankless (150A full load)', 'Extreme Panel Trap: 4× 40A (160A) takes 75% of a 200A panel—320A/400A or Gas/HPWH advised']
];

for (const [kw, amps, breakers, wire, minPanel, useCase, verdict] of coreKws) {
  const gpm42 = calcElecGpm(kw, 78);
  const gpm55 = calcElecGpm(kw, 65);
  const gpm68 = calcElecGpm(kw, 52);
  const slug = `${kw}kw-electric-tankless-breaker-wire-size-gpm`;
  electricPages.push({
    slug,
    category: 'Core kW Model',
    kw,
    amps,
    breakers,
    wire,
    minPanel,
    gpm42,
    gpm55,
    gpm68,
    verdict,
    useCase,
    shortLabel: `${kw} kW Electric Tankless (${breakers}, ${wire})`,
    title: `${kw}kW Electric Tankless Breaker Size, Wire Gauge & GPM Chart (${breakers})`,
    h1: `${kw}kW Electric Tankless Water Heater: Breaker, Wire & Panel Sizing`,
    metaDescription: `A ${kw}kW 240V electric tankless draws ${amps}A and requires ${breakers} breakers with ${wire}, minimum ${minPanel} service panel, delivering ${gpm42} GPM (42°F) to ${gpm68} GPM (68°F).`,
    snippetQuestion: `What breaker and wire size does a ${kw}kW electric tankless water heater need?`,
    snippetAnswer: `A ${kw}kW 240V electric tankless water heater draws ${amps} amps and requires ${breakers} double-pole breakers wired with ${wire} copper conductors. You need at least a ${minPanel} main service panel. Output is ${gpm68} GPM in warm climates (68°F) and ${gpm42} GPM in cold winters (42°F).`,
    faqs: [
      {
        q: `How many amps does a ${kw}kW electric tankless water heater pull at 240V?`,
        a: `At 240V, ${kw} kW draws ${amps} amps (${kw * 1000}W ÷ 240V). Manufacturers split heating chambers across ${breakers} so each circuit runs safely on ${wire}.`
      },
      {
        q: `What size main electrical panel is required for a ${kw}kW tankless?`,
        a: `${verdict}. Minimum recommended service is ${minPanel}. Always perform an NEC Article 220 Optional Load Calculation if you also run central AC, an electric range, dryer, or Level 2 EV charger.`
      },
      {
        q: `How many showers can a ${kw}kW electric tankless run simultaneously?`,
        a: `Using 2.0 GPM showerheads at 120°F: ${round1(gpm68 / 2)} showers in warm southern zones (68°F), ${round1(gpm55 / 2)} showers in moderate zones (55°F), and ${round1(gpm42 / 2)} showers in cold northern winters (42°F).`
      }
    ]
  });
}

// 3B. 18 Electric Tankless × Service Panel Trap Audits (6 kW × 3 panels)
const trapKws = [
  [18, 75, '2× 40A DP (80A)', '2× 8 AWG Copper'],
  [24, 100, '3× 40A DP (120A)', '3× 8 AWG Copper'],
  [27, 113, '3× 40A DP (120A)', '3× 8 AWG Copper'],
  [28, 117, '3× 40A DP (120A)', '3× 8 AWG Copper'],
  [32, 133, '4× 40A DP (160A)', '4× 8 AWG Copper'],
  [36, 150, '4× 40A DP (160A)', '4× 8 AWG Copper']
];
const panels = [100, 150, 200];

for (const [kw, amps, breakers, wire] of trapKws) {
  for (const panel of panels) {
    const pct = Math.round((amps / panel) * 100);
    const gpm42 = calcElecGpm(kw, 78);
    const gpm55 = calcElecGpm(kw, 65);
    const gpm68 = calcElecGpm(kw, 52);
    let passFail, verdict, altNote;
    if (panel === 100) {
      passFail = 'FAIL — Panel Overload';
      verdict = `FAILS NEC 220 on a 100A panel: ${amps}A draw is ${pct}% of your entire 100A service!`;
      altNote = 'Install a 50-gal or 65-gal 240V Hybrid Heat-Pump Water Heater (only 1× 30A breaker) or 120V plug-in HPWH instead of paying $3,500–$5,500 for a 200A heavy-up.';
    } else if (panel === 150) {
      if (kw <= 18) {
        passFail = 'CONDITIONAL PASS';
        verdict = `Conditional Pass on 150A panel (${pct}% of main): allowed ONLY if HVAC/range/heat are gas and NEC 220 calculation passes.`;
        altNote = 'If your home is all-electric (heat pump + electric oven + dryer), switch to a 65-gal Hybrid HPWH (30A) to avoid tripping the 150A main.';
      } else {
        passFail = 'FAIL — Exceeds Safe 150A Limit';
        verdict = `FAILS on a 150A panel: ${kw}kW pulls ${amps}A (${pct}% of main), leaving only ${panel - amps}A for HVAC, range, dryer & lights.`;
        altNote = 'Do NOT install without a 200A service upgrade ($3,000–$5,000). A 65-gal/80-gal 30A Hybrid HPWH or natural gas tankless saves thousands.';
      }
    } else {
      if (kw <= 27) {
        passFail = kw <= 24 ? 'PASS (Verify EV/Heat)' : 'PASS WITH NEC 220 LOAD CALC';
        verdict = `Passes most 200A panels (${pct}% of 200A main) if you have ${breakers.startsWith('2') ? '4' : '6'} open breaker spaces and no dual EV chargers + electric furnace.`;
        altNote = 'Confirm your HVAC heat strips and EV charger won’t stack above 200A under NEC 220.82 optional load calculation.';
      } else {
        passFail = 'HIGH RISK — 200A Panel Trap';
        verdict = `200A PANEL TRAP: ${kw}kW pulls ${amps}A (${pct}% of 200A main) on ${breakers}, leaving just ${panel - amps}A for AC, oven, dryer & EV charging.`;
        altNote = 'Most 200A all-electric homes fail inspection with 32kW–36kW tankless units. Step down to 27kW, install an 80-gal Hybrid HPWH (30A), or use gas.';
      }
    }

    const slug = `${kw}kw-tankless-on-${panel}a-service-panel`;
    electricPages.push({
      slug,
      category: 'Service Panel Trap Audit',
      kw,
      amps,
      breakers,
      wire,
      minPanel: `${panel}A Audit (${passFail})`,
      gpm42,
      gpm55,
      gpm68,
      verdict,
      useCase: altNote,
      shortLabel: `Can ${kw}kW Tankless Run on ${panel}A Panel? (${passFail})`,
      title: `Can a ${kw}kW Tankless Water Heater Run on a ${panel} Amp Panel? (${passFail})`,
      h1: `Can You Run a ${kw}kW Electric Tankless on a ${panel}A Electrical Panel?`,
      metaDescription: `${passFail}: A ${kw}kW tankless pulls ${amps}A (${pct}% of a ${panel}A main panel) across ${breakers}. See NEC 220 load limits and 30A hybrid alternatives.`,
      snippetQuestion: `Can I put a ${kw}kW electric tankless water heater on a ${panel} amp panel?`,
      snippetAnswer: `${passFail}. A ${kw}kW 240V electric tankless draws ${amps} amps (${breakers} with ${wire}), consuming ${pct}% of a ${panel}A service panel by itself. ${altNote}`,
      faqs: [
        {
          q: `How much of a ${panel}A panel does a ${kw}kW tankless water heater consume?`,
          a: `At full fire, a ${kw}kW unit draws ${amps}A at 240V—representing ${pct}% of a ${panel}A main breaker rating, leaving just ${Math.max(0, panel - amps)}A for every other appliance in the house.`
        },
        {
          q: `Will a ${kw}kW tankless trip my ${panel}A main breaker?`,
          a: panel < 200 || kw >= 32
            ? `Very likely whenever a shower runs at the same time as central AC, an electric dryer, oven, or EV charger. NEC Article 220 inspectors routinely reject ${kw}kW units on ${panel}A panels.`
            : `Normally no on a 200A service with gas heat/appliances, though simultaneous EV charging + electric range + central AC can push total demand near 200A.`
        },
        {
          q: `What is the cheapest code-compliant alternative to upgrading a ${panel}A panel?`,
          a: `A 240V 30A Hybrid Heat-Pump Water Heater (50, 65, or 80 gallon) with a thermostatic mixing valve delivers 65–110 gallons of first-hour hot water on a single 30A breaker—saving $3,500–$6,000 in electrical panel upgrades.`
        }
      ]
    });
  }
}

// 3C. 12 Popular OEM Electric Tankless Wire & Breaker Guides
const oemElectric = [
  ['ecosmart-eco-11', 'EcoSmart ECO 11', 13, 54, '1× 60A DP (60A)', '6 AWG Copper', '125A–150A', 'Self-modulating 13kW compact unit for 1-bath southern homes, ADUs & point-of-use.'],
  ['ecosmart-eco-18', 'EcoSmart ECO 18', 18, 75, '2× 40A DP (80A)', '2× 8 AWG Copper', '150A', 'Dual-element 18kW unit popular for 1–2 bath Sunbelt homes and condos.'],
  ['ecosmart-eco-24', 'EcoSmart ECO 24', 24, 100, '3× 40A DP (120A)', '3× 8 AWG Copper', '200A', 'Triple-element 24kW whole-house heater needing 6 panel slots and 200A main.'],
  ['ecosmart-eco-27', 'EcoSmart ECO 27', 27, 113, '3× 40A DP (120A)', '3× 8 AWG Copper', '200A', 'Best-selling 27kW whole-house electric unit; delivers 3.55 GPM at 68°F inlet water.'],
  ['ecosmart-eco-36', 'EcoSmart ECO 36', 36, 150, '4× 40A DP (160A)', '4× 8 AWG Copper', '200A–320A', 'Flagship 36kW 4-element powerhouse; check 200A panel load calc carefully.'],
  ['rheem-rtex-13', 'Rheem RTEX-13', 13, 54, '1× 60A DP (60A)', '6 AWG Copper', '125A–150A', 'Rheem Performance 13kW with digital thermostatic control for 1-shower applications.'],
  ['rheem-rtex-18', 'Rheem RTEX-18', 18, 75, '2× 40A DP (80A)', '2× 8 AWG Copper', '150A', 'Rheem 18kW twin-chamber electric tankless with copper immersion elements.'],
  ['rheem-rtex-24', 'Rheem RTEX-24', 24, 100, '3× 40A DP (120A)', '3× 8 AWG Copper', '200A', 'Rheem 24kW whole-house unit requiring three dedicated 40A double-pole breakers.'],
  ['rheem-rtex-27', 'Rheem RTEX-27', 27, 113, '3× 40A DP (120A)', '3× 8 AWG Copper', '200A', 'Rheem 27kW whole-house tankless with external digital display and 3× 8 AWG runs.'],
  ['rheem-rtex-36', 'Rheem RTEX-36', 36, 150, '4× 40A DP (160A)', '4× 8 AWG Copper', '200A–320A', 'Rheem 36kW 4-chamber electric requiring 4× 40A breakers and 4× 8 AWG copper runs.'],
  ['stiebel-eltron-tempra-24-plus', 'Stiebel Eltron Tempra 24 Plus', 24, 100, '2× 60A DP (120A)', '2× 6 AWG Copper', '200A', 'German-engineered 24kW unit featuring Advanced Flow Control (throttles flow instead of going cold) on 2× 60A circuits.'],
  ['stiebel-eltron-tempra-36-plus', 'Stiebel Eltron Tempra 36 Plus', 36, 150, '3× 60A DP (180A)', '3× 6 AWG Copper', '300A–320A', 'Top-tier 36kW Tempra Plus with 3× 60A breakers (6 AWG copper) and automatic flow throttling.']
];

for (const [slugBase, model, kw, amps, breakers, wire, minPanel, desc] of oemElectric) {
  const gpm42 = calcElecGpm(kw, 78);
  const gpm55 = calcElecGpm(kw, 65);
  const gpm68 = calcElecGpm(kw, 52);
  electricPages.push({
    slug: `${slugBase}-breaker-wire-gpm-specs`,
    category: 'OEM Model Specs',
    kw,
    amps,
    breakers,
    wire,
    minPanel,
    gpm42,
    gpm55,
    gpm68,
    verdict: `OEM Spec: ${breakers} with ${wire} copper; minimum ${minPanel} service panel.`,
    useCase: desc,
    shortLabel: `${model} (${kw}kW — ${breakers})`,
    title: `${model} Breaker Size, Wire Gauge & Winter GPM Specs (${kw}kW / ${breakers})`,
    h1: `${model} (${kw}kW) Electrical Requirements, Wire Size & GPM Output`,
    metaDescription: `Exact ${model} (${kw}kW) install specs: ${amps}A max draw, ${breakers} breakers, ${wire}, min ${minPanel} panel, and ${gpm42}–${gpm68} GPM output across climates.`,
    snippetQuestion: `What breaker and wire size does the ${model} require?`,
    snippetAnswer: `The ${model} (${kw}kW, ${amps}A max draw) requires ${breakers} double-pole breakers wired with ${wire} copper conductors and at least a ${minPanel} electrical service panel. Real output ranges from ${gpm42} GPM (42°F winter) to ${gpm68} GPM (68°F warm).`,
    faqs: [
      {
        q: `Can I wire the ${model} using a single large breaker instead of ${breakers}?`,
        a: `No. UL listing and NEC 110.3(B) strictly require installing the exact OEM-specified individual branch circuits (${breakers} with ${wire}) to separate internal terminal blocks.`
      },
      {
        q: `How many GPM does the ${model} actually deliver in winter vs summer?`,
        a: `At 120°F setpoint: ${gpm42} GPM at 42°F cold winter water, ${gpm55} GPM at 55°F moderate groundwater, and ${gpm68} GPM at 68°F warm groundwater.`
      },
      {
        q: `Do I need a local disconnect switch for the ${model}?`,
        a: `Per NEC 422.31, if the main breaker panel is out of sight of the ${model}, install either breaker lock-out clips at the panel or a local pullout/disconnect box rated for the circuit ampacity.`
      }
    ]
  });
}

// 3D. 12 Hybrid Heat-Pump Water Heater (HPWH) Panel-Saving Guides (50/65/80-gal × 4 configs)
const hpwhSizes = [
  { gal: 50, fhrBase: 67, fhrMix: 86, household: '2–3 People (1–2 Bathrooms)' },
  { gal: 65, fhrBase: 79, fhrMix: 102, household: '3–5 People (2–3 Bathrooms)' },
  { gal: 80, fhrBase: 92, fhrMix: 120, household: '5+ People (3–4 Bathrooms / Soaking Tub)' }
];
const hpwhConfigs = [
  { key: '120v-15a-plugin', label: '120V 15A Plug-In HPWH', kw: 0.9, amps: 12, breakers: '1× 15A 120V (Shared/Dedicated)', wire: '14 AWG / 12 AWG Copper', minPanel: '100A (Zero Panel Upgrade!)', note: 'Dedicated heat-pump-only compressor (no 4500W resistance backup). Ideal for gas-to-electric conversions on 100A panels with zero rewiring.' },
  { key: '240v-30a-standard', label: '240V 30A Standard Hybrid HPWH', kw: 4.5, amps: 24, breakers: '1× 30A DP (30A)', wire: '10 AWG Copper', minPanel: '100A (Uses Existing Tank Circuit!)', note: 'Drops directly onto an existing 30A 10 AWG tank water heater circuit. Achieves 3.5–4.0 UEF while avoiding the 120A–160A electric tankless panel trap.' },
  { key: '240v-30a-mixing-valve', label: '240V 30A HPWH + Mixing Valve (140°F Boost)', kw: 4.5, amps: 24, breakers: '1× 30A DP (30A)', wire: '10 AWG Copper', minPanel: '100A (Replaces 27kW–36kW Tankless!)', note: 'Storing water at 140°F and tempering down to 120°F with an ASSE 1017 thermostatic mixing valve boosts effective hot water capacity by ~28% with zero extra amps.' },
  { key: 'garage-basement-ducted', label: 'Garage / Cold-Basement Ducted HPWH', kw: 4.5, amps: 24, breakers: '1× 30A DP (30A)', wire: '10 AWG Copper', minPanel: '100A (Requires 700 cu ft Air Volume)', note: 'Requires 700+ cubic feet of ambient air (or 8" intake/exhaust ducting) and 40°F+ room temp; dehumidifies damp basements and cools hot garages for free.' }
];

for (const s of hpwhSizes) {
  for (const c of hpwhConfigs) {
    const fhr = c.key === '240v-30a-mixing-valve' ? s.fhrMix : (c.key === '120v-15a-plugin' ? Math.round(s.fhrBase * 0.85) : s.fhrBase);
    const slug = `${s.gal}-gallon-hybrid-heat-pump-${c.key}`;
    electricPages.push({
      slug,
      category: 'Hybrid Heat-Pump Alternative',
      kw: c.kw,
      amps: c.amps,
      breakers: c.breakers,
      wire: c.wire,
      minPanel: c.minPanel,
      gpm42: round2(fhr / 18),
      gpm55: round2(fhr / 16),
      gpm68: round2(fhr / 14),
      verdict: `Panel Saver: Uses ${c.breakers} instead of 120A–160A tankless arrays; ${fhr}-gal First-Hour Rating.`,
      useCase: `${s.household}. ${c.note}`,
      shortLabel: `${s.gal}-Gal ${c.label} (${fhr} FHR)`,
      title: `${s.gal}-Gallon ${c.label} Sizing, Breaker (${c.breakers}) & First-Hour Rating`,
      h1: `${s.gal}-Gallon ${c.label}: Electric Panel Saver vs Tankless`,
      metaDescription: `Avoid a 200A→400A panel upgrade: ${s.gal}-gal ${c.label} delivers ${fhr}-gal First-Hour Rating on ${c.breakers} (${c.wire}) at 3.5+ UEF efficiency.`,
      snippetQuestion: `Is a ${s.gal}-gallon ${c.label.toLowerCase()} better than a whole-house electric tankless?`,
      snippetAnswer: `For most 100A–200A homes, yes. A ${s.gal}-gallon ${c.label} delivers a ${fhr}-gallon First-Hour Rating (ideal for ${s.household}) using only ${c.breakers} and ${c.wire}—saving $3,500–$6,000 in panel upgrades while cutting hot-water electricity bills by 65%–70%.`,
      faqs: [
        {
          q: `How many simultaneous showers can a ${s.gal}-gallon ${c.label} handle?`,
          a: `Unlike a tankless unit constrained by winter ΔT flow rate, a stored ${s.gal}-gallon tank delivers full house pipe pressure (6–8+ GPM simultaneously!) until its ${fhr}-gallon First-Hour Rating is depleted.`
        },
        {
          q: `What breaker and wire size does this ${s.gal}-gallon HPWH use?`,
          a: `It requires ${c.breakers} with ${c.wire} (${c.amps}A max draw)—less than one-quarter the electrical capacity required by a 27kW or 36kW electric tankless.`
        },
        {
          q: `How much room air does a ${s.gal}-gallon heat-pump water heater need?`,
          a: `Manufacturers specify at least 700 cubic feet of unconditioned or semi-conditioned air space (roughly a 10'×10'×7' room), a louvered door, or 8-inch intake/exhaust ducting.`
        }
      ]
    });
  }
}

// 3E. 8 Point-of-Use & Specialty Electric Tankless Scenarios
const specialtyElec = [
  ['3-5kw-120v-under-sink-handwash', '3.5kW 120V Under-Sink Point-of-Use', 3.5, 29, '1× 30A 120V SP', '10 AWG Copper', '100A', 'Single commercial restroom or bathroom handwashing faucet (0.5 GPM aerator). Never use for showers.'],
  ['5-5kw-240v-half-bath-sink', '5.5kW 240V Half-Bath / Bar Sink', 5.5, 23, '1× 30A 240V DP', '10 AWG Copper', '100A', 'Eliminates long hot-water wait times in remote powder rooms or wet bars (0.7–1.0 GPM).'],
  ['6-5kw-240v-workshop-utility-sink', '6.5kW 240V Garage / Workshop Utility Sink', 6.5, 27, '1× 30A 240V DP', '10 AWG Copper', '100A', 'On-demand warm cleanup water for detached garages and woodworking shops without running plumbing from the main house.'],
  ['8kw-240v-tiny-house-adu-shower', '8kW 240V Tiny House / Warm ADU', 8, 33, '1× 40A 240V DP', '8 AWG Copper', '100A', 'Compact 40A electric tankless for warm-climate ADUs paired with a 1.25–1.5 GPM low-flow showerhead.'],
  ['11kw-240v-cabin-rv-1-shower', '11kW 240V Guest Cabin / Studio 1-Shower', 11, 46, '1× 60A 240V DP', '6 AWG Copper', '100A–125A', 'Single-circuit 60A heater capable of 1.44 GPM in warm climates and 1.15 GPM in moderate climates.'],
  ['13kw-240v-studio-apartment-sizing', '13kW 240V Studio Apartment Electric Tankless', 13, 54, '1× 60A 240V DP', '6 AWG Copper', '125A–150A', 'One-bedroom or studio condo retrofit where only a single 60A 6 AWG run is feasible.'],
  ['18kw-240v-detached-garage-in-law-suite', '18kW 240V Detached Garage In-Law Suite', 18, 75, '2× 40A 240V DP (80A)', '2× 8 AWG Copper', '100A Subpanel Min', 'Requires a 100A–125A feeder to the detached garage subpanel so the 75A water heater doesn’t trip the feeder breaker.'],
  ['subpanel-feeder-for-27kw-36kw-tankless', 'Dedicated Subpanel Feeder for 27kW–36kW Tankless', 36, 150, '4× 40A DP via 150A–200A Subpanel', '2/0 Cu or 4/0 Al Feeder', '200A–400A Main', 'When your main panel is full or >50 ft away, a 150A–200A subpanel fed by 4/0 SER aluminum cuts copper run costs dramatically—still counts against main service load!']
];

for (const [slug, label, kw, amps, breakers, wire, minPanel, desc] of specialtyElec) {
  const gpm42 = calcElecGpm(kw, 78);
  const gpm55 = calcElecGpm(kw, 65);
  const gpm68 = calcElecGpm(kw, 52);
  electricPages.push({
    slug,
    category: 'Point-of-Use & Specialty',
    kw,
    amps,
    breakers,
    wire,
    minPanel,
    gpm42,
    gpm55,
    gpm68,
    verdict: `${label}: ${amps}A draw on ${breakers} (${wire}).`,
    useCase: desc,
    shortLabel: `${label} (${breakers})`,
    title: `${label} — Breaker Size (${breakers}), Wire Gauge & Real GPM`,
    h1: `${label}: Electrical Sizing & GPM Performance`,
    metaDescription: `${label} draws ${amps}A on ${breakers} (${wire}), needing ${minPanel} service. Real flow: ${gpm42} GPM (42°F) to ${gpm68} GPM (68°F).`,
    snippetQuestion: `What electrical circuit does a ${label.toLowerCase()} require?`,
    snippetAnswer: `A ${label} draws ${amps} amps and requires ${breakers} with ${wire} conductors (${minPanel} minimum service). Expect ${gpm68} GPM at 68°F warm water and ${gpm42} GPM at 42°F winter water. ${desc}`,
    faqs: [
      {
        q: `Can a ${label} run a full-size shower in winter?`,
        a: gpm42 >= 1.5
          ? `Yes, at ${gpm42} GPM in 42°F water it can run one 1.5 GPM low-flow shower, though warm climates (${gpm68} GPM) give far better comfort.`
          : `No—at ${gpm42} GPM in 42°F winter water, it is strictly for handwashing sinks (0.5 GPM aerator) or warm-climate low-flow use (${gpm68} GPM at 68°F).`
      },
      {
        q: `Does wiring a ${kw}kW tankless on a subpanel reduce the load on my main panel?`,
        a: `No. Moving breakers to a subpanel solves physical breaker-slot space and saves copper wire length, but the full ${amps}A load still passes through your main service disconnect.`
      },
      {
        q: `What aerator GPM should I install on point-of-use sinks?`,
        a: `Install a 0.5 GPM laminar aerator on bathroom/workshop sinks fed by 3.5kW–6.5kW point-of-use units so the heater achieves a full 45–65°F temperature rise effortlessly.`
      }
    ]
  });
}

// =========================================================================
// 4. GAS.JSON — 60 Gas Tankless BTU, Pipe Sizing, Venting & Brand Guides
// =========================================================================
const gasPages = [];

// 4A. 12 BTU Class × Fuel Type Guides (6 BTU × NG/LP)
const btuClasses = [
  [120000, '1/2" (≤20 ft) or 3/4" Black Iron', '2" PVC Cat IV or 3" Cat III SS', '1–2 bath apartment, ADU, or warm-climate bungalow'],
  [140000, '3/4" Black Iron (≤60 ft)', '2" PVC Cat IV (up to 60 ft)', '2-bath home in moderate/warm climates'],
  [150000, '3/4" Black Iron (≤50 ft)', '2" PVC Cat IV (up to 60 ft)', '2-bath family home with 1.5–2.0 GPM showerheads'],
  [160000, '3/4" Black Iron (≤45 ft) or 1" Trunk', '2" PVC Cat IV (60 ft) / 3" (150 ft)', 'Sweet-spot 2–2.5 bath home (Navien 180A2 / Rinnai RU160iN class)'],
  [180000, '3/4" Black Iron (≤35 ft) or 1" Trunk', '2" PVC Cat IV (60 ft) / 3" (150 ft)', '2.5–3 bath northern home or 3-bath moderate-climate home'],
  [199000, '3/4" (≤25 ft) or 1" Black Iron Trunk', '2" PVC Cat IV (60 ft) / 3" (150 ft)', 'Flagship whole-house 3–4 bath capacity (max residential non-commercial BTU)']
];
const fuels = [
  { key: 'natural-gas', label: 'Natural Gas (NG)', btuPerCf: 1000, unit: 'CFH', pressure: '7" WC (min 3.5" WC dynamic)', lpNote: 'Verify utility gas meter capacity (standard 250 CFH meter may need upgrade to 425 CFH when paired with a 100k BTU furnace).' },
  { key: 'propane', label: 'Liquid Propane (LP)', btuPerCf: 2500, unit: 'CFH (~gal/hr)', pressure: '11" WC (min 8.0" WC dynamic)', lpNote: 'LP packs 2.5× higher energy density per cubic foot, allowing smaller pipe diameters—but verify 250–500 gal tank vaporization rate below 20°F!' }
];

for (const [btu, pipeSpec, ventSpec, useCase] of btuClasses) {
  for (const f of fuels) {
    const cfh = round1(btu / f.btuPerCf);
    const gph = f.key === 'propane' ? `${round2(btu / 91500)} gal/hr LP` : `${cfh} CFH NG`;
    const gpm42 = calcGasGpm(btu, 78, 0.96);
    const gpm55 = calcGasGpm(btu, 65, 0.96);
    const gpm68 = calcGasGpm(btu, 52, 0.96);
    const slug = `${btu / 1000}k-btu-${f.key}-tankless-sizing`;
    gasPages.push({
      slug,
      category: 'BTU Class & Fuel',
      btu,
      fuel: f.label,
      eff: '0.96 UEF Condensing (vs 0.82 Non-Condensing)',
      pipeSpec: f.key === 'propane' ? '1/2" Copper/CSST (≤40 ft) or 3/4" Trunk' : pipeSpec,
      ventSpec,
      cfhDisplay: gph,
      gpm42,
      gpm55,
      gpm68,
      notes: `${useCase}. ${f.lpNote}`,
      shortLabel: `${btu / 1000}k BTU ${f.label} Tankless (${gpm42}–${gpm68} GPM)`,
      title: `${btu.toLocaleString()} BTU ${f.label} Tankless Sizing — GPM, Gas Pipe (${gph}) & Venting`,
      h1: `${btu.toLocaleString()} BTU ${f.label} Tankless Water Heater Sizing Guide`,
      metaDescription: `${btu.toLocaleString()} BTU ${f.label} condensing tankless delivers ${gpm42} GPM (42°F) to ${gpm68} GPM (68°F), burns ${gph}, and requires ${f.key === 'propane' ? '1/2"–3/4" LP line' : pipeSpec}.`,
      snippetQuestion: `How many GPM and what gas line does a ${btu.toLocaleString()} BTU ${f.label.toLowerCase()} tankless need?`,
      snippetAnswer: `A ${btu.toLocaleString()} BTU ${f.label} condensing tankless (0.96 UEF) delivers ${gpm42} GPM in 42°F winters, ${gpm55} GPM at 55°F, and ${gpm68} GPM at 68°F. It consumes ${gph} at ${f.pressure} and requires ${f.key === 'propane' ? '1/2"–3/4" LP line' : pipeSpec} with ${ventSpec}.`,
      faqs: [
        {
          q: `How much fuel does a ${btu.toLocaleString()} BTU ${f.label.toLowerCase()} tankless burn at full fire?`,
          a: `At maximum modulation it consumes ${gph}. Under normal 1-shower flow (40% load), modulating burners throttle down to 15,000–65,000 BTU/hr.`
        },
        {
          q: `What happens if my ${f.label.toLowerCase()} pipe is undersized for ${btu.toLocaleString()} BTU?`,
          a: `Dynamic gas pressure drops below ${f.pressure.split('(')[1].replace(')', '')} when a second shower or furnace kicks on—triggering Ignition Failure error codes (Code 11/12 on Rinnai, E003 on Navien).`
        },
        {
          q: `Should I choose condensing (0.96 UEF) or non-condensing (0.82 UEF) at ${btu / 1000}k BTU?`,
          a: `Condensing units produce ${round2(gpm42 - calcGasGpm(btu, 78, 0.82))} MORE GPM in winter from the exact same ${btu / 1000}k BTU burner and use cheap 2" Schedule 40 PVC venting instead of expensive $400–$800 Category III stainless steel.`
        }
      ]
    });
  }
}

// 4B. 12 Gas Pipe Sizing & Equivalent Length Guides (6 pipe materials × 2 BTU tiers)
const pipeMaterials = [
  ['half-inch-black-iron', '1/2" Schedule 40 Black Iron', '172 CFH @ 10 ft | 118 CFH @ 20 ft | 95 CFH @ 30 ft', 'Under standard IFGC 0.5" WC drop tables, 1/2" black iron maxes out around 118k BTU at 20 ft—EXCEPT Navien NPE-A2 negative-pressure gas valves, which are UL-approved for 1/2" up to 24 ft (NG).'],
  ['three-quarter-inch-black-iron', '3/4" Schedule 40 Black Iron', '360 CFH @ 10 ft | 247 CFH @ 20 ft | 199 CFH @ 30 ft | 170 CFH @ 40 ft', 'Workhorse gas line for tankless retrofits: safely feeds a 199k BTU unit up to ~30 ft equivalent length (add 5 ft per 90° elbow) and 160k BTU up to ~45 ft.'],
  ['one-inch-black-iron', '1" Schedule 40 Black Iron', '678 CFH @ 10 ft | 466 CFH @ 20 ft | 374 CFH @ 30 ft | 260 CFH @ 60 ft | 195 CFH @ 100 ft', 'Gold-standard main trunk for 199k BTU tankless units on 40–90 ft runs or when sharing the trunk with a 100k BTU furnace.'],
  ['half-inch-csst', '1/2" Corrugated Stainless (CSST EHD 18/19)', '120 CFH @ 10 ft | 85 CFH @ 20 ft | 69 CFH @ 30 ft', 'Corrugated ridges create ~2× the friction loss of smooth black iron! Standard 1/2" CSST CANNOT feed a 150k–199k BTU natural gas tankless (only LP at 11" WC up to ~25 ft).'],
  ['three-quarter-inch-csst', '3/4" Corrugated Stainless (CSST EHD 23/25)', '255 CFH @ 10 ft | 180 CFH @ 20 ft | 145 CFH @ 30 ft | 125 CFH @ 40 ft', 'Handles 160k BTU up to ~25 ft, or 199k BTU only on very short ≤15 ft dedicated drops (or on 2 PSI hybrid systems with a regulator at the unit).'],
  ['one-inch-csst', '1" Corrugated Stainless (CSST EHD 30/31)', '550 CFH @ 10 ft | 390 CFH @ 20 ft | 315 CFH @ 30 ft | 215 CFH @ 60 ft', 'Proper CSST size for 199k BTU natural gas tankless runs between 20 ft and 65 ft at standard 7" WC residential pressure.']
];
const pipeTiers = [
  { key: '160k-btu', btu: 160000, label: '150k–160k BTU Tankless' },
  { key: '199k-btu', btu: 199000, label: '199,000 BTU Tankless' }
];

for (const [pKey, pName, tableNotes, engineeringVerdict] of pipeMaterials) {
  for (const tier of pipeTiers) {
    const slug = `${pKey}-pipe-for-${tier.key}-tankless`;
    const gpm42 = calcGasGpm(tier.btu, 78, 0.96);
    const gpm55 = calcGasGpm(tier.btu, 65, 0.96);
    const gpm68 = calcGasGpm(tier.btu, 52, 0.96);
    const isUndersized = pKey.includes('half-inch') || (pKey === 'three-quarter-inch-csst' && tier.btu === 199000);
    gasPages.push({
      slug,
      category: 'Gas Pipe Sizing (NFPA 54)',
      btu: tier.btu,
      fuel: 'Natural Gas (7" WC / 0.5" WC Drop)',
      eff: 'IFGC Table 402.4(2) Verified',
      pipeSpec: `${pName} (${tableNotes})`,
      ventSpec: 'Verify sediment trap (drip leg) + full-port 3/4" shutoff valve at unit',
      cfhDisplay: `${tier.btu / 1000} CFH NG`,
      gpm42,
      gpm55,
      gpm68,
      notes: engineeringVerdict,
      shortLabel: `${pName} for ${tier.label}`,
      title: `Can ${pName} Run a ${tier.label}? Max Length & NFPA 54 Chart`,
      h1: `${pName} Gas Pipe Sizing for a ${tier.label}`,
      metaDescription: `NFPA 54 / IFGC pipe sizing check for ${pName} feeding a ${tier.label}: capacity table (${tableNotes}), elbow penalties & pressure-drop rules.`,
      snippetQuestion: `Can a ${pName.toLowerCase()} gas line feed a ${tier.label.toLowerCase()}?`,
      snippetAnswer: `${isUndersized ? 'Usually NO on standard 7" WC Natural Gas (with narrow exceptions).' : 'YES within IFGC length limits.'} ${pName} carries ${tableNotes}. ${engineeringVerdict}`,
      faqs: [
        {
          q: `How do 90° elbows affect max gas pipe run length for a ${tier.label}?`,
          a: `Each 90° elbow adds roughly 2–5 feet of equivalent friction length (and a tee adds 4–6 feet). Always measure total developed length from the meter to the furthest appliance.`
        },
        {
          q: `Does switching from 7" WC Natural Gas to a 2 PSI system let ${pName} carry ${tier.btu.toLocaleString()} BTU?`,
          a: `Yes! A 2 PSI elevated-pressure gas system with a dedicated line-pressure regulator installed 6–10 ft upstream of the tankless multiplies pipe carrying capacity by 3× to 5×.`
        },
        {
          q: `What size flex connector should connect the shutoff valve to the tankless?`,
          a: `Always use a high-capacity 3/4" ID corrugated stainless appliance connector rated for ≥200,000 BTU (short ≤24" length). Never use a standard 1/2" stove or dryer flex hose.`
        }
      ]
    });
  }
}

// 4C. 12 Condensing vs Non-Condensing & Venting (Cat III vs Cat IV) Guides
const ventingTopics = [
  ['2-inch-pvc-cat-iv-venting-rules', '2" Schedule 40 PVC Category IV Venting', 199000, 'Category IV Condensing', '2" Schedule 40 Solid-Core PVC/CPVC (Max 60–65 ft)', 'Up to 60–65 ft max equivalent length (subtract 5–8 ft per 90° elbow). Never use cellular foam-core PVC; slope 1/4" per foot back toward the heater for condensate drainage.'],
  ['3-inch-pvc-cat-iv-long-run-venting', '3" Schedule 40 PVC Category IV Long-Run Venting', 199000, 'Category IV Condensing', '3" Schedule 40 Solid-Core PVC (Max 150 ft)', 'Upgrades maximum vent run from 60 ft to 150 ft on Navien, Rinnai & Rheem condensing models. Essential for basement center-core installs.'],
  ['2-inch-polypropylene-venting-tankless', '2" Polypropylene (PP) Flexible/Rigid Venting', 199000, 'Category IV Condensing', '2" UL-1738 Polypropylene (230°F rated)', 'Higher temperature rating than Schedule 40 PVC (230°F vs 149°F) with gasketed snap-lock joints and zero primer/cement VOCs—required in Massachusetts & some commercial codes.'],
  ['category-iii-stainless-steel-venting', 'Category III Stainless Steel (Non-Condensing Venting)', 199000, 'Category III Non-Condensing', '3" or 4" AL29-4C Stainless Steel', 'Required for 0.82 UEF non-condensing gas tankless heaters with 300°F+ flue gases. Costs $450–$900 in fittings alone—often erasing the upfront savings over a condensing PVC unit!'],
  ['direct-vent-vs-room-air-combustion', 'Direct-Vent (2-Pipe) vs Room-Air Combustion', 199000, 'Sealed Combustion Intake', 'Dual 2" PVC or Concentric Termination', 'Drawing outdoor air via a 2-pipe sealed intake prevents negative-pressure backdrafting in tight homes and protects the burner from laundry bleach/lint corrosion.'],
  ['condensate-neutralizer-drain-rules', 'Condensate Neutralizer & Acidic Drain Rules', 199000, 'Condensing Exhaust pH 3.2–4.0', 'Limestone / Calcite Neutralizer Tube + 1/2" Vinyl/PVC', 'Condensing tankless units produce 0.5–1.5 gallons/day of acidic condensate (pH ~3.5) that corrodes cast-iron and concrete sewer pipes. Always pass through a calcite neutralizer.'],
  ['indoor-vs-outdoor-tankless-freeze-zones', 'Indoor vs Outdoor Gas Tankless Installation', 199000, 'Outdoor Ventless vs Indoor Direct-Vent', 'No Vent Pipe Needed Outdoors (Warm Zones Only)', 'Outdoor units save $300–$600 in venting in FL/TX/CA, but lose freeze protection during power outages. Always mount indoors in IECC Climate Zones 4–8.'],
  ['sidewall-vent-termination-clearances', 'Sidewall Vent Termination Clearances (NFPA 54)', 199000, 'Direct-Vent Clearances', '12" Above Snow Line, 12" From Operable Windows (Direct-Vent)', 'Direct-vent condensing units require 12" clearance from windows/doors (4 ft for non-direct-vent), 3 ft above forced-air intakes, and 12" above maximum winter snowpack.'],
  ['converting-40-gal-tank-b-vent-to-tankless', 'Converting 40-Gal Tank B-Vent to Tankless', 180000, 'Retrofit Chimney Liner', 'NEVER Reuse Type-B Galvanized Vent for Tankless!', 'Tankless heaters operate under positive vent pressure—reusing a gravity Type-B galvanized tank flue causes lethal carbon monoxide leaks and rapid acid corrosion. Run 2" PVC or PP flex liner inside it instead.'],
  ['high-altitude-gas-tankless-derating', 'High-Altitude Gas Tankless Derating (2,000–8,000 ft)', 199000, 'Thin-Air Combustion', '2%–4% BTU Loss per 1,000 ft Above 2,000 ft', 'At 5,280 ft (Denver) or 7,000 ft (Flagstaff/Santa Fe), a 199k BTU unit drops to ~165k–175k effective BTU. Flip OEM high-altitude dip-switches or choose negative-pressure modulating valves.'],
  ['recirculation-pump-crossover-vs-dedicated-return', 'Built-In Recirculation Pump: Crossover Valve vs Dedicated Return', 199000, 'Instant Hot Water Loop', 'Dedicated 1/2" Return Line OR Under-Sink Crossover Tee', 'Navien A2 and Rinnai RXP include internal recirculation pumps. A dedicated return loop keeps cold pipes crisp; a thermal crossover valve retrofits existing homes in 15 minutes with slight cold-line warming.'],
  ['descaling-isolation-valve-flush-hard-water', 'Isolation Flush Valves & Annual Descaling Maintenance', 199000, 'Scale Prevention', '3/4" Brass Tankless Service Valves + Submersible Pump + 4 Gal Vinegar', 'Hard water (>7 GPG) builds insulating calcium inside high-intensity heat exchangers, slashing efficiency and voiding warranties. Always install 3/4" service isolation valves on day one.']
];

for (const [slug, label, btu, fuelTag, ventSpec, desc] of ventingTopics) {
  const gpm42 = calcGasGpm(btu, 78, 0.96);
  const gpm55 = calcGasGpm(btu, 65, 0.96);
  const gpm68 = calcGasGpm(btu, 52, 0.96);
  gasPages.push({
    slug,
    category: 'Venting & Installation Code',
    btu,
    fuel: fuelTag,
    eff: '0.96 UEF Condensing Standard',
    pipeSpec: '3/4" or 1" Black Iron / CSST (Sized to Developed Length)',
    ventSpec,
    cfhDisplay: `${btu / 1000} CFH NG`,
    gpm42,
    gpm55,
    gpm68,
    notes: desc,
    shortLabel: label,
    title: `${label} — Tankless Code Clearances & Engineering Specs`,
    h1: `${label}: Code Requirements & Best Practices`,
    metaDescription: `${label} engineering guide: ${ventSpec}. ${desc.slice(0, 115)}`,
    snippetQuestion: `What are the code rules for ${label.toLowerCase()}?`,
    snippetAnswer: `${ventSpec}. ${desc}`,
    faqs: [
      {
        q: `Does ${label.toLowerCase()} affect my tankless water heater warranty?`,
        a: `Yes. Major manufacturers (Navien, Rinnai, Rheem, Takagi) explicitly void heat-exchanger warranties if venting materials, condensate neutralization, or annual hard-water descaling rules are violated.`
      },
      {
        q: `Can I use standard white PVC drain pipe (DWV foam core) for condensing exhaust?`,
        a: `No—always verify pipe markings state ASTM D1785 Solid-Core Schedule 40 PVC (or CPVC/UL-1738 Polypropylene). Cellular foam-core DWV pipe is prohibited for exhaust flue gases.`
      },
      {
        q: `How does proper venting impact real-world GPM output?`,
        a: `Exceeding equivalent vent length triggers high-exhaust pressure fault shutoffs or forces burner derating, robbing 10%–25% of your winter ${gpm42} GPM peak flow.`
      }
    ]
  });
}

// 4D. 16 Flagship Brand Model Engineering Specs & Comparisons
const brandSpecs = [
  ['navien-npe-240a2-gpm-pipe-specs', 'Navien NPE-240A2', 199900, '0.96 UEF Condensing (Dual Stainless HX)', '1/2" NG up to 24 ft (Negative Pressure Valve) or 3/4" up to 100+ ft', '2" PVC up to 75 ft / 3" PVC up to 150 ft', 'Industry benchmark 199.9k BTU unit with built-in ComfortFlow buffer tank + recirculation pump and 15:1 turndown ratio (eliminates cold-water sandwich).'],
  ['navien-npe-210a2-gpm-pipe-specs', 'Navien NPE-210A2', 180000, '0.96 UEF Condensing (Dual Stainless HX)', '1/2" NG up to 24 ft or 3/4" Black Iron', '2" PVC up to 75 ft / 3" PVC up to 150 ft', '180k BTU mid-tier condensing unit with built-in buffer tank and recirc pump—ideal for 2–3 bath homes wanting zero cold-water sandwich.'],
  ['navien-npe-180a2-gpm-pipe-specs', 'Navien NPE-180A2', 150000, '0.96 UEF Condensing (Dual Stainless HX)', '1/2" NG up to 24 ft or 3/4" Black Iron', '2" PVC up to 75 ft / 3" PVC up to 150 ft', '150k BTU condensing tankless ideal for 2-bath moderate/warm homes with existing 1/2" gas lines under 24 ft.'],
  ['rinnai-ru199in-gpm-pipe-specs', 'Rinnai SENSEI RU199iN', 199000, '0.95 UEF Condensing', '3/4" Black Iron (≤30 ft) or 1" Trunk', '2" PVC (65 ft) / 3" PVC (150 ft) / Concentric', 'Flagship Rinnai 199k BTU condensing unit with commercial-grade copper/stainless heat exchangers, 13:1 turndown, and Circ-Logic ready controls.'],
  ['rinnai-ru160in-gpm-pipe-specs', 'Rinnai SENSEI RU160iN', 160000, '0.95 UEF Condensing', '3/4" Black Iron (≤45 ft)', '2" PVC (65 ft) / 3" PVC (150 ft)', '160k BTU Rinnai SENSEI model delivering 8.0–9.0 GPM in warm zones and 3.9 GPM in frigid 42°F winters.'],
  ['rinnai-rxp199in-smart-sense-specs', 'Rinnai SENSEI RXP199iN', 199000, '0.98 UEF Ultra-Condensing + Smart-Circ', '3/4" or 1" Gas Trunk (Auto NG/LP Conversion)', '2" PVC (75 ft) / 3" PVC (150 ft)', 'Next-gen Rinnai RXP with built-in Smart-Circ intelligent recirculation pump, 0.98 UEF, and seamless field NG/LP fuel conversion.'],
  ['rinnai-rl75in-non-condensing-specs', 'Rinnai RL75iN (Non-Condensing)', 180000, '0.82 UEF Non-Condensing Copper HX', '3/4" Black Iron (≤35 ft)', '3"/5" Concentric Category III Stainless ONLY', 'Proven 180k BTU non-condensing indoor unit—lower sticker price, but expensive Category III stainless venting and 15% lower winter GPM than condensing models.'],
  ['rheem-rtgh-95dvln-gpm-specs', 'Rheem Performance Platinum RTGH-95DVLN', 199900, '0.96 UEF Condensing', '3/4" Black Iron (≤30 ft) or 1" Trunk', '2" PVC (60 ft) / 3" PVC (150 ft)', 'Retail-accessible 199.9k BTU condensing workhorse with stainless steel heat exchanger, EcoNet Wi-Fi leak detection, and 15-year HX warranty.'],
  ['rheem-rtgh-84dvln-gpm-specs', 'Rheem RTGH-84DVLN', 157000, '0.96 UEF Condensing', '3/4" Black Iron (≤45 ft)', '2" PVC (60 ft) / 3" PVC (150 ft)', '157k BTU Rheem condensing mid-size heater ideal for 2-bath homes in moderate and southern states.'],
  ['takagi-t-h3-dv-n-gpm-specs', 'Takagi T-H3-DV-N', 199000, '0.95 UEF Condensing (Commercial-Grade HRS35 Copper + SS)', '3/4" or 1" Black Iron', '3" PVC (70 ft) / 4" PVC (100 ft)', 'Plumber-favorite heavy-duty 199k BTU condensing unit rated for residential & light commercial cascades up to 4 units.'],
  ['takagi-t-kjr2-in-non-condensing-specs', 'Takagi T-KJr2-IN', 140000, '0.82 UEF Non-Condensing', '3/4" Black Iron (≤60 ft)', '4" Category III Stainless Steel', 'Compact 140k BTU non-condensing unit built for 1–2 bath homes, cabins, and hydronic radiant loops.'],
  ['noritz-ez111dv-top-mount-retrofit', 'Noritz EZ111DV (Top-Mount Retrofit)', 199900, '0.96 UEF Condensing', '1/2" NG (≤24 ft) or 3/4" Top-Connected', '2" Flexible Polypropylene Chimney Liner Included', 'Engineered specifically to replace tank water heaters fast—top-mounted water/gas connections and flex PP vent drop right down old B-vent shafts.'],
  ['navien-npe-240a2-vs-rinnai-ru199in', 'Navien NPE-240A2 vs Rinnai RU199iN', 199900, '0.96 UEF vs 0.95 UEF Head-to-Head', 'Navien wins 1/2" retrofit (24 ft); Rinnai needs 3/4"', 'Both use 2"/3" Schedule 40 PVC', 'Navien NPE-240A2 includes a built-in buffer tank + recirc pump + 1/2" gas valve; Rinnai RU199iN offers legendary valve reliability (upgrade to RXP199iN for built-in recirc).'],
  ['rinnai-ru199in-vs-rheem-rtgh-95dvln', 'Rinnai RU199iN vs Rheem RTGH-95DVLN', 199000, '0.95 UEF vs 0.96 UEF Comparison', 'Both require 3/4" (≤30 ft) or 1" Black Iron', 'Both use 2" (60–65 ft) / 3" (150 ft) PVC', 'Both output identical winter GPM (4.85–4.92 GPM @ 42°F). Rheem wins on big-box availability & lower cost; Rinnai wins on supply-house parts longevity and commercial pedigree.'],
  ['navien-npe-240a2-vs-takagi-t-h3-dv-n', 'Navien NPE-240A2 vs Takagi T-H3-DV-N', 199900, '0.96 UEF vs 0.95 UEF Comparison', 'Navien allows 1/2" up to 24 ft; Takagi requires 3/4"–1"', 'Navien uses 2" PVC; Takagi requires 3" PVC min', 'Choose Navien NPE-240A2 for easy 2" PVC & 1/2" gas retrofits plus built-in recirc; choose Takagi T-H3-DV-N for rugged commercial-grade HRS35 copper primary HX durability.'],
  ['condensing-096-vs-non-condensing-082-roi', 'Condensing (0.96 UEF) vs Non-Condensing (0.82 UEF) ROI', 199000, '0.96 UEF vs 0.82 UEF Thermal Comparison', 'Same 199k BTU gas pipe requirement', '2" PVC ($60) vs Cat III Stainless ($550+)', 'Condensing units deliver +17% more winter GPM from the same burner, cost LESS total installed once Cat III stainless venting is priced in, and save $85–$140/yr in gas.']
];

for (const [slug, label, btu, effStr, pipeSpec, ventSpec, desc] of brandSpecs) {
  const effNum = effStr.includes('0.82') && !effStr.includes('0.96') ? 0.82 : 0.96;
  const gpm42 = calcGasGpm(btu, 78, effNum);
  const gpm55 = calcGasGpm(btu, 65, effNum);
  const gpm68 = calcGasGpm(btu, 52, effNum);
  gasPages.push({
    slug,
    category: 'Brand Models & Comparisons',
    btu,
    fuel: 'Natural Gas / Propane Convertible',
    eff: effStr,
    pipeSpec,
    ventSpec,
    cfhDisplay: `${round1(btu / 1000)} CFH NG`,
    gpm42,
    gpm55,
    gpm68,
    notes: desc,
    shortLabel: `${label} (${btu >= 199000 ? '199k' : (btu / 1000) + 'k'} BTU)`,
    title: `${label} — Real Winter GPM, Gas Line & Venting Specs`,
    h1: `${label}: Real-World GPM, Pipe Sizing & Engineering Review`,
    metaDescription: `${label} engineering specs (${btu.toLocaleString()} BTU, ${effStr}): ${gpm42} GPM in 42°F winters, ${gpm68} GPM in 68°F warm zones, ${pipeSpec}, ${ventSpec}.`,
    snippetQuestion: `How many GPM does the ${label} deliver and what gas line does it require?`,
    snippetAnswer: `Rated at ${btu.toLocaleString()} BTU (${effStr}), ${label} delivers ${gpm42} GPM in cold 42°F winters, ${gpm55} GPM at 55°F, and ${gpm68} GPM at 68°F. Gas sizing: ${pipeSpec}. Venting: ${ventSpec}.`,
    faqs: [
      {
        q: `How many simultaneous showers can ${label} support in winter?`,
        a: `In 42°F northern winter water (ΔT 78°F), it outputs ${gpm42} GPM (${round1(gpm42 / 2)} standard 2.0 GPM showers). In 68°F warm southern water, output jumps to ${gpm68} GPM (${round1(gpm68 / 2)} showers).`
      },
      {
        q: `What vent pipe material is required for ${label}?`,
        a: `${ventSpec}. Always slope horizontal condensing runs 1/4" per foot back toward the heater and include a condensate neutralizer.`
      },
      {
        q: `Can ${label} run on an existing 1/2" gas line?`,
        a: pipeSpec.includes('1/2"')
          ? `Yes, on dedicated short runs up to 24 feet (Natural Gas) thanks to its negative-pressure gas valve—verify dynamic pressure stays ≥3.5" WC under full furnace + tankless load.`
          : `No for Natural Gas—upgrade to ${pipeSpec} to prevent starvation faults when firing at full ${btu.toLocaleString()} BTU.`
      }
    ]
  });
}

// 4E. 8 Whole-House Gas Tankless Replacement & Cascade Guides
const gasScenarios = [
  ['replacing-40-gal-tank-with-160k-tankless', 'Replacing a 40-Gal Gas Tank with 160k BTU Tankless', 160000, 'Natural Gas / LP', 'Upgrade 40k BTU 1/2" line to 3/4" Black Iron', 'Replace Type-B flue with 2" PVC Cat IV', 'A 40-gal tank only burns 40,000 BTU/hr on a 1/2" gas line—stepping up to a 160k BTU tankless quadruples instantaneous gas demand (160 CFH), requiring a 3/4" line check and PVC direct venting.'],
  ['replacing-50-gal-tank-with-199k-tankless', 'Replacing a 50-Gal Gas Tank with 199k BTU Tankless', 199000, 'Natural Gas / LP', 'Upgrade to 3/4" (≤30 ft) or 1" Gas Trunk', 'Replace Type-B flue with 2"/3" PVC Cat IV', 'Standard 50-gal replacement for 2.5–3.5 bath homes. Gives endless back-to-back showers and reclaims 6 sq ft of floor space—just verify your gas meter is ≥250–425 CFH.'],
  ['replacing-75-gal-tank-with-tankless-or-cascade', 'Replacing a 75-Gal High-Output Tank (199k vs Dual Cascade)', 199000, 'Natural Gas / LP', '1" or 1-1/4" Gas Trunk Required', 'Dual 2" PVC or Common-Vent 3"–4" PVC', 'A 75-gal tank can dump 8+ GPM instantly into a soaking tub + 2 showers. In cold northern climates (<48°F), a single 199k BTU tankless (4.9 GPM) will feel slower—cascade two 199k units or keep a mixing-valved tank.'],
  ['dual-199k-cascaded-398k-btu-luxury-home', 'Dual 199k BTU Cascaded Tankless (398k BTU Total)', 398000, 'Natural Gas / LP Commercial-Grade', '1-1/4" Black Iron Main Trunk (400 CFH)', 'Common-Vent 3"–4" PVC/PP (Check OEM Cascade Kit)', 'Cascading two 199k BTU Navien or Rinnai units delivers 9.8+ GPM even in 42°F winter water (5 simultaneous showers!) with built-in redundancy and automatic lead-lag wear balancing.'],
  ['199k-btu-propane-tank-minimum-size-winter', '199k BTU Propane Tank Minimum Size (250-Gal vs 500-Gal)', 199000, 'Liquid Propane (LP)', '2-Stage Regulator + 1/2"–3/4" LP Line', 'Verify Tank Vaporization Rate at 0°F–20°F', 'A 100-lb cylinder or nearly empty 250-gal tank cannot vaporize 2.17 gal/hr (199k BTU) in freezing weather—causing tank freeze-up and flameout. Specify a 500-gal LP tank in cold states.'],
  ['gas-meter-upgrade-250-cfh-vs-425-cfh-check', 'Gas Meter Capacity Check: 250 CFH vs 425 CFH for 199k BTU', 199000, 'Utility Natural Gas Service', 'Total Connected Load = Tankless + Furnace + Range + Dryer', 'Contact Gas Utility for Free/Low-Cost Meter Swap', 'A 199k BTU tankless + 100k BTU furnace + 65k BTU range totals 364 CFH—overwhelming a legacy 250 CFH residential gas meter! Call your gas utility for a 425 CFH meter upgrade before install.'],
  ['2-bathroom-home-gas-tankless-btu-sizing', '2-Bathroom Home Gas Tankless BTU Sizing', 160000, 'Natural Gas / LP', '3/4" Black Iron (≤45 ft)', '2" PVC Schedule 40 Cat IV', 'Most 2-bath homes peak at 4.0–5.5 GPM (2 showers + sink). Specify 160k BTU in warm/moderate zones (55–68°F) or 199k BTU in cold northern winters (42°F).'],
  ['4-bathroom-home-gas-tankless-btu-sizing', '4-Bathroom Home Gas Tankless BTU Sizing', 199000, 'Natural Gas / LP', '1" Black Iron Main Trunk', '2"/3" PVC Cat IV (Consider Dual Cascade in Cold Zones)', '4-bath homes peak at 6.0–8.0 GPM. A single 199k BTU condensing unit handles 7.35 GPM in warm 68°F states, while cold 42°F northern 4-bath homes need either 1.5 GPM showerheads or dual-cascaded 199k units.']
];

for (const [slug, label, btu, fuel, pipeSpec, ventSpec, desc] of gasScenarios) {
  const gpm42 = calcGasGpm(btu, 78, 0.96);
  const gpm55 = calcGasGpm(btu, 65, 0.96);
  const gpm68 = calcGasGpm(btu, 52, 0.96);
  gasPages.push({
    slug,
    category: 'Whole-House Retrofits & Cascades',
    btu,
    fuel,
    eff: '0.96 UEF Condensing',
    pipeSpec,
    ventSpec,
    cfhDisplay: `${btu / 1000} CFH NG`,
    gpm42,
    gpm55,
    gpm68,
    notes: desc,
    shortLabel: label,
    title: `${label} — BTU, GPM & Gas Infrastructure Checklist`,
    h1: `${label}: Complete Engineering & Upgrade Guide`,
    metaDescription: `${label}: exact winter GPM (${gpm42}–${gpm68} GPM), gas line sizing (${pipeSpec}), venting (${ventSpec}), and utility meter checks.`,
    snippetQuestion: `What upgrades are needed for ${label.toLowerCase()}?`,
    snippetAnswer: `Plan for ${btu.toLocaleString()} BTU capacity (${gpm42} GPM at 42°F winter water to ${gpm68} GPM at 68°F). Gas supply: ${pipeSpec}. Venting: ${ventSpec}. ${desc.split('.')[0]}.`,
    faqs: [
      {
        q: `Do I always need a larger gas pipe when upgrading from a tank water heater?`,
        a: `In 70%+ of homes, yes—a 40k BTU tank runs on 1/2" iron, whereas a 199k BTU tankless demands 5× the instantaneous gas volume. Always verify total connected BTU load and equivalent length.`
      },
      {
        q: `How long does a gas utility meter upgrade from 250 CFH to 425 CFH take?`,
        a: `Most gas utilities swap a 250 CFH meter to a 425 CFH meter for $0–$250 within 1–3 weeks once your plumber submits a load-addition request.`
      },
      {
        q: `When is cascading two 199k BTU units better than one?`,
        a: `Whenever peak simultaneous demand exceeds 5.0 GPM in cold northern winters (e.g., 3+ simultaneous showers or a large soaking tub + shower in <48°F groundwater).`
      }
    ]
  });
}

// Sanity-check exact counts & uniqueness
function assertCount(name, arr, expected) {
  if (arr.length !== expected) {
    throw new Error(`Expected ${expected} items in ${name}, got ${arr.length}`);
  }
  const slugs = new Set(arr.map(x => x.slug));
  if (slugs.size !== expected) {
    throw new Error(`Duplicate slugs detected in ${name}`);
  }
}

assertCount('gpm.json', gpmPages, 60);
assertCount('states.json', statesPages, 50);
assertCount('electric.json', electricPages, 66);
assertCount('gas.json', gasPages, 60);

fs.writeFileSync(path.join(DATA_DIR, 'gpm.json'), JSON.stringify(gpmPages, null, 2));
fs.writeFileSync(path.join(DATA_DIR, 'states.json'), JSON.stringify(statesPages, null, 2));
fs.writeFileSync(path.join(DATA_DIR, 'electric.json'), JSON.stringify(electricPages, null, 2));
fs.writeFileSync(path.join(DATA_DIR, 'gas.json'), JSON.stringify(gasPages, null, 2));

console.log(`[TanklessGPMMatrix] Generated datasets: gpm=${gpmPages.length}, states=${statesPages.length}, electric=${electricPages.length}, gas=${gasPages.length} (total data pages=${gpmPages.length + statesPages.length + electricPages.length + gasPages.length})`);
