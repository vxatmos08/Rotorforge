# Rotorforge sources

## Build 1 parts

Published values use SI in the catalog. KV stays in rpm/V. The project has no user-provided measurements for this build.

| Part | Published evidence |
| --- | --- |
| TBS Source One V5.1 | TBS's V5 reference geometry and V5.1 specification table reproduced by its distributor. The table lists a 226 mm wheelbase, 123.5 g frame, 6 mm arms and both 30.5 and 20 mm square stack patterns. [TBS V5 drawings](https://github.com/tbs-trappy/source_one/tree/v5) · [V5.1 specification table](https://newbeedrone.com/collections/tbs/products/tbs-source-one-v5-1-5-inch) |
| T-Motor Velox V2207 V3 | The 1950 KV row gives a 37.1 g mass including the leads, 1.32 A idle draw at 10 V and the bench results used below. The drawing gives the motor diameter. [T-Motor table](https://www.ligpower.com/product/v2207-v3-kv1950-fpv-motor.html) · [Motor drawing](https://www.ligpower.com/images/202408/121723456442868934.jpg) |
| GEPRC TAKER F405 BLS 65A V2 | The stack lists the 7.3 g GEP-F405-HD V3 and 14.9 g TAKER H65_8S_BLS, their board footprints and the 65 A continuous channel limit. The FC manual identifies camera, VTX, CRSF, buzzer and harness pads. [Stack specifications](https://geprc.com/product/geprc-taker-f405-bls-65a-v2-stack/) · [FC wiring diagram](https://geprc.com/wp-content/uploads/2025/04/GEP-F405-HD-V3%E8%AF%B4%E6%98%8E%E4%B9%A6.pdf) |
| HQProp 5×4.3×3 | The V1S polycarbonate variant supplies two propellers per direction at 3.81 g each, with a 5 in swept diameter, 4.3 in pitch, three blades and a 7 mm hub. [HQProp V1S](https://www.hqprop.com/hq-durable-prop-5x43x3v1s-light-purple-2cw2ccw-poly-carbonate-p0048.html) |
| Caddx Ratel 2 | Caddx lists 5.9 g and a 19 mm camera size. The wired build supplies regulated 5 V. [Ratel 2 wiki](https://wiki.caddxfpv.com/en/Analog-Series/Single/Ratel2) · [Caddx size guide](https://www.caddxfpv.com/blogs/news/how-to-buy-caddxfpv-products) |
| SpeedyBee TX800 | The manufacturer's manual and specification sheet identify a 28 mm square footprint, 20 mm mount pattern, 5.6 g without the antenna, IRC Tramp, analog input and MMCX. The FC's regulated 5 V pad at R3 supplies the modeled TX800. [SpeedyBee manual mirror](https://fpvguru.in/wp-content/uploads/2024/11/TX800-manual_EN.pdf) · [TX800 specification sheet mirror](https://www.rcscomponents.kiev.ua/datasheets/SpeedyBeeTX800.pdf) |
| RadioMaster RP1 V2 | RadioMaster lists a 2.2 g mass with the supplied T-antenna, 13 × 11 × 3 mm board, 5 V and CRSF. TX and RX cross at the FC's UART2. [RP1 V2 specifications](https://radiomasterrc.com/products/rp1-expresslrs-2-4ghz-nano-receiver) |
| CNHL Black Series V2.0 | Each XT60 pack is approximately 209 g, 82 × 39 × 35.5 mm, 6S and 1300 mAh (4680 C), with a JST-XH balance plug. [CNHL two-pack specifications](https://chinahobbyline.com/collections/airplane-heli-batteries/products/2-packs-cnhl-black-series-v2-0-1300mah-22-2v-6s-130c-lipo-battery-with-xt60-plug) |
| Bench equipment | RadioMaster lists the Pocket's folded envelope and 288 g mass. Eachine lists the EV800D envelope, 362 g without antennas and shared RaceBand frequencies. SkyRC lists the B6neo envelope, 82 g and support for six-cell LiPo balance charging. [RadioMaster Pocket](https://radiomasterrc.com/products/pocket-radio-controller-m2) · [Eachine EV800D](https://www.eachine.com/Eachine-EV800D-5_8G-40CH-Diversity-FPV-Goggles-5-Inch-800%20480-Video-Headset-HD-DVR-Build-in-Battery-p-859.html) · [SkyRC B6neo](https://www.skyrc.com/b6neo-series) · [B6neo manual](https://www.skyrc.com/download/100198%20B6neo%20Instruction%20Manual%20V1.1_240318.pdf) |

**ESTIMATED geometry and accessories** — The catalog uses approximate frame envelopes and FRD mount positions. Motor centers form a wide X with 144 mm fore-aft separation and a calculated lateral separation of about 174 mm to match the published 226 mm diagonal. The stack uses the standard standoff setup. Vertical centers, electronics depth and accessory dimensions are approximate. Use 3 g for the generic buzzer, 1.3 g for the supplied MMCX whip and 13.5 g for the installed wiring, capacitor, stack hardware and strap. The RP1's T-antenna is included in its published mass. [Independent TX800 antenna weighing](https://oscarliang.com/speedybee-tx800/)

## Build 1 propulsion and fixed reference bands

The T-Motor static T5143S-3 run uses the same 1950 KV motor and a similar 5.1 × 4.3 × 3 propeller. Its full-command row records 23.4 V under load, 39.9 A, 33,632.9 rpm and 1,572.5 g-force per rotor. These are proxy measurements for the specified HQProp V1S combination. [T-Motor published bench run](https://www.ligpower.com/product/v2207-v3-kv1950-fpv-motor.html)

- **ESTIMATED motor and propeller model.** The five proxy thrust and RPM points give mean `CT = 0.141` under `T = CT × ρ × n² × D⁴` with `ρ = 1.225 kg/m³`, `n` in rev/s and proxy diameter `D`. At full command, converting the reported motor KV to torque per ampere and subtracting 1.32 A idle current gives `CP = 0.0845` under `Pshaft = CP × ρ × n³ × D⁵`. The model applies both coefficients to the 0.127 m HQProp. The 0.154 Ω effective resistance comes from `(23.4 V − 33632.9 rpm / 1950 KV) / 39.9 A` and includes electrical losses beyond the winding resistance. Bell and prop inertia, spool lag and inverted-prop efficiency are unmeasured estimates.
- **ESTIMATED pack and load.** Model accessory consumption as 0.35 A equivalent at the pack, and use 16 mΩ pack resistance. The room-temperature open-circuit curve interpolates representative LiPo points. Hold static test charge fixed during the short full-throttle measurement. Use a 3.4 V/cell sustained loaded cutoff for the endurance condition. The simulator mission selects a 1.3 A balance charge.
- **ESTIMATED hover and endurance.** At 75% charge and nominal mass, each prop supports one quarter of the aircraft weight at about 10,400 rpm. Motor command is the required motor voltage divided by loaded pack voltage, and battery consumption uses motor phase current multiplied by duty plus avionics draw. Endurance uses 95% of nominal charge divided by reference hover current. This represents sustained still-air hover out of ground effect with no pilot maneuvers.

| Metric | ESTIMATED nominal | Allowed deviation |
| --- | --- | --- |
| All-up mass, one flight pack | 0.54984 kg | ±5% |
| Static full-command thrust with freshly charged pack | 56.5 N | ±10% |
| Total full-command pack current | 146 A | ±15% |
| Hover motor command at 75% charge | 0.255 | ±20% |
| Total hover pack current at 75% charge | 5.1 A | ±15% |
| Hover endurance from full charge to loaded cutoff | 870 s | ±20% |

`src/data/build1/reference.ts` defines the exact conditions and limits frozen before physics implementation. The direct power and signal connections represent harness endpoints. The simulator reads current from the pack model and uses bench actions for pairing, analog tuning, motor verification and balance charging. The FC's analog current-sense pin and the bench power supplies sit outside the flight wiring graph.

## Build 2 parts

Published values use SI in the catalog, with KV recorded in rpm/V. The references below use manufacturer specifications and an archived EMAX bench sheet. No user measurements were supplied.

| Part | Published evidence |
| --- | --- |
| GEPRC Mark4-7 | The 7-inch H frame has a 295 mm motor diagonal, a 193 × 223 mm footprint, a 121 g mass and 5 mm arms. The 5-inch propeller fit is specific to this exercise. [GEPRC frame specifications](https://geprc.com/product/gep-mark4-frame/) |
| EMAX ECO II 2207 1700KV | The 1700 KV motor has a 27.5 × 33.2 mm envelope, a 33.4 g mass before adding leads, 1.2 A idle draw at 10 V and 72 mΩ winding resistance. The wiring allowance includes the trimmed motor leads. [EMAX electrical and mechanical specifications](https://shop.emax-usa.com/collections/top-selling/products/eco-ii-2207-brushless-motor-1700kv-1900kv-2400kv) |
| GEPRC TAKER F405 BLS 60A V2 | The stack includes a 7.3 g GEP-F405-HD V3 FC with a 5 V, 3 A BEC and a 14.9 g TAKER H60_BLS ESC with DShot and a 60 A continuous rating per output. The ESC is 42 × 45.7 mm. An XT60 lead, capacitor and harness come with the stack. [GEPRC stack specifications](https://geprc.com/product/geprc-taker-f405-bls-60a-v2-stack/) · [FC ports and stack wiring](https://geprc.com/wp-content/uploads/2025/04/GEP-F405-HD-V3%E8%AF%B4%E6%98%8E%E4%B9%A6.pdf) |
| HQProp DP 5×4.3×3 V2S | Each polycarbonate propeller has a 5-inch swept diameter, 4.3-inch pitch, three blades, a 6.5 mm hub and a 3.8 g mass. The set includes both directions. [HQProp V2S specifications](https://www.hqprop.com/hq-freestyle-prop-5x43x3v2s-2cw2ccw-poly-carbonate-p0233.html) |
| RadioMaster RP1 V2 and ER4 | The RP1 V2 with TCXO uses 5 V and CRSF, measures 13 × 11 × 3 mm and weighs 2.2 g with antenna. The ER4 supports 4.5–8.4 V and four PWM channels, measures 30 × 15 × 5 mm and weighs 3 g. [RP1 V2 data](https://radiomasterrc.com/products/rp1-expresslrs-2-4ghz-nano-receiver) · [ER4 data](https://radiomasterrc.com/collections/er-series-receivers/products/er4-2-4ghz-elrs-pwm-receiver) |
| EMAX ES9052MD | The non-HV digital PWM servo uses a JR plug. The manufacturer drawing and data sheets show a 19.9 × 8.8 × 23.1 mm envelope and 5.5 g mass. The modeled rail is 5 V. [EMAX servo sheets](https://shop.emaxmodel.com/products/es9052-coreless-motor-all-purpose-use-digital-servo) |
| CNHL MiniStar | The 6S 120C variant is approximately 232 g and 81 × 40 × 39 mm with 1500 mAh capacity (5400 C), a 22.2 V nominal rating, 12 AWG wiring, XT60 and JST-XH. One pack flies. [CNHL model 1501206 specifications](https://chinahobbyline.com/collections/all/products/cnhl-ministar-series-1500mah-22-2v-6s-120c-lipo-battery-with-xt60-plug?variant=42646796239062) |
| Bench equipment | Build 2 shares the radio and six-cell balance charger with Build 1. [RadioMaster Pocket](https://radiomasterrc.com/products/pocket-radio-controller-m2) · [SkyRC B6neo](https://www.skyrc.com/b6neo-series) |

**ESTIMATED geometry and accessories** — Motor centers use 192 mm fore-aft spacing and a calculated lateral spacing of about 224 mm to match the published diagonal. The layout approximates the vertical stack, component envelopes and body-frame mount positions. Each simulated guard is 9 g, the cradle with latch and feet is 24 g, the inert package is 100 g, wiring and installation hardware total 17 g and the capacitor contributes 4.5 g. The guards contribute mass and inertia. Aerodynamic estimates use bare-propeller bench data.

**Simulator receiver and release choices** — The RP1 carries CRSF control and telemetry. The ER4 shares the pilot link, sends no telemetry and routes transmitter CH7 (AUX3) to PWM 1. CH5 and CH6 are reserved for arming and flight mode. The PWM rail, servo and cradle are checked with the propellers removed before loading the package. The simulated practice marker is 1.5 m forward of spawn with a 0.75 m radius. [ExpressLRS PWM mapping](https://www.expresslrs.org/hardware/pwm-receivers/) · [ExpressLRS receiver configuration source](https://github.com/ExpressLRS/ExpressLRS/blob/master/src/lib/CONFIG/config.cpp)

## Build 2 propulsion and fixed reference bands

The EMAX sheet gives 300, 500 and 700 g-force at 13,900, 18,300 and 21,800 rpm with the same motor and a 5 × 4.3 × 3 HQ propeller. Full command at 25.2 V is 1,780 g-force and 28.8 A per rotor. The sheet omits the propeller revision, so these are proxy measurements for the V2S. [Archived EMAX test sheet](https://manuals.plus/m/212d47d035da5be3fc52bd741622f9eacfa519ad759126907c50be36ebc777a5.pdf)

- **ESTIMATED motor and propeller coefficients.** At 1.225 kg/m³ and 0.127 m diameter, the mean `CT` from the three thrust and speed points is 0.1669. Extending the static thrust curve to maximum thrust gives about 34,377 rpm. At that speed, 1700 rpm/V and 28.8 A imply 0.1729 Ω effective model resistance through the back-EMF relation. The fit incorporates commutation losses in addition to winding resistance. Motor torque after subtracting 1.2 A idle draw gives `CP = 0.07332`. Inertia, spool lag and inverted-propeller efficiency use estimates.
- **ESTIMATED pack conditions.** Use 14 mΩ pack resistance and 0.35 A equivalent avionics draw. The 25.2 V open-circuit static condition represents a fresh pack with state of charge held fixed while the motors settle. The 6S pack uses a generic resting-voltage curve and a sustained loaded cutoff of 3.4 V/cell. The simulated balance charge uses 1.5 A.
- **ESTIMATED hover and endurance.** The loaded aircraft needs about 10,900 rpm per rotor in level hover at nominal mass. The hover reference uses 75% charge and includes duty-weighted motor current plus avionics draw. Endurance uses 95% of 5400 C divided by reference hover current and assumes still air, no maneuvers and no release.

| Metric | ESTIMATED nominal | Allowed deviation |
| --- | --- | --- |
| All-up mass with flight pack and package | 0.7162 kg | ±5% |
| Static full-command thrust from four propellers | 63.1 N | ±10% |
| Total full-command pack current | 104.8 A | ±15% |
| Hover motor command at 75% charge | 0.299 | ±20% |
| Total hover pack current at 75% charge | 5.11 A | ±15% |
| Loaded hover endurance from full charge to cutoff | 1005 s | ±20% |

`src/data/build2/reference.ts` holds the conditions and limits frozen before the Build 2 plant work.
