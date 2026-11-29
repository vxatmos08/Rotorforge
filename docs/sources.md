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
