// Generic (brandless) parts catalogue. Numbers are plausible estimates, not manufacturer data.
// Per-unit convention: motor, prop and wheel massG/price are PER UNIT (calc multiplies by motor/wheel count).
const CAT = { d: 'drone', a: 'atv', u: 'utv' };

export const SLOTS = {
  drone: [
    { key: 'frame', label: 'Frame', required: true, help: 'The skeleton. It sets arm count, maximum prop size and the stack (electronics mounting) size.' },
    { key: 'motor', label: 'Motors', required: true, help: 'One motor per arm. Bigger stators and lower KV suit larger props and more cells.' },
    { key: 'prop', label: 'Propellers', required: true, help: 'Converts motor spin into thrust. Must fit the frame and suit the motor.' },
    { key: 'esc', label: 'ESC', required: true, help: 'Electronic speed controller: feeds each motor the right current. Must handle the motor current and battery cells.' },
    { key: 'fc', label: 'Flight controller', required: true, help: 'The brain that reads sensors and keeps the craft stable.' },
    { key: 'battery', label: 'Battery', required: true, help: 'Energy store. Cell count sets voltage; capacity sets flight time; C-rating sets how hard it can be pulled.' },
    { key: 'camera', label: 'Camera', required: false, help: 'Optional. FPV for flying, HD for recording, thermal or gimbal for work.' },
    { key: 'sensors', label: 'Sensors', required: false, multi: true, help: 'Optional extras such as GPS, compass, barometer, lidar or obstacle sensing.' },
  ],
  atv: [
    { key: 'chassis', label: 'Chassis', required: true, help: 'The frame. It decides wheel size limits, seats and wheel count.' },
    { key: 'drive', label: 'Drive motor', required: true, help: 'Electric motor providing power and torque. Voltage must match the battery.' },
    { key: 'wheel', label: 'Wheels', required: true, help: 'Wheel and tyre set. Larger wheels give clearance but need more torque.' },
    { key: 'battery', label: 'Battery', required: true, help: 'Traction pack. Capacity sets range; voltage must match the drive motor.' },
    { key: 'controller', label: 'Motor controller', required: true, help: 'Power electronics between battery and motor. Must support the voltage and current.' },
    { key: 'suspension', label: 'Suspension', required: false, help: 'Absorbs bumps and keeps the tyres on the ground.' },
    { key: 'sensors', label: 'Sensors', required: false, multi: true, help: 'Optional GPS, compass, lidar or obstacle sensing.' },
  ],
};
SLOTS.utv = SLOTS.atv;

const PURPOSE = {
  frame: 'Holds every other part in place and sets the limits for prop size, number of motors and electronics stack size.',
  motor: 'Turns electrical power into the spinning force that makes thrust. Its size, KV and cell range decide how much it can lift.',
  prop: 'Pushes air downward to create thrust. Diameter, pitch and blade count trade efficiency against punch and noise.',
  esc: 'Switches battery power to the motors thousands of times a second, following commands from the flight controller.',
  fc: 'Reads the gyro and other sensors and tells the ESC how fast each motor should spin so the craft stays level and obeys the pilot.',
  battery: 'Stores the energy for flight. Voltage (cells), capacity (mAh) and discharge rating (C) all affect performance.',
  camera: 'Provides the pilot view (FPV) or records video; heavier payload cameras reduce flight time.',
  sensors: 'Gives the craft extra awareness of position, height, heading or obstacles so it can hold position or avoid hazards.',
  chassis: 'The structural frame that carries the motor, battery, suspension and driver or cargo.',
  drive: 'Delivers power and torque to the wheels. Higher voltage allows the same power at lower current.',
  wheel: 'Contact patch with the ground. Diameter, width and tread control grip, clearance and top speed.',
  controller: 'Regulates current from the battery to the drive motor and provides throttle control and protection.',
  suspension: 'Springs and dampers that soak up bumps for comfort, traction and control.',
};

export const PARTS = [];
function A(id, slot, name, cats, price, massG, color, specs, summary, learn, tags = []) {
  PARTS.push({ id, slot, name, brandless: true, categories: [...cats].map(c => CAT[c]), price, massG, summary, purpose: PURPOSE[slot], learn, tags: [slot, ...tags], color, specs });
}

// ---------- DRONE: frames ----------
A('frame-whoop65', 'frame', 'Micro Whoop 65 mm Frame', 'd', 9, 6, '#7a8aa6', { armCount: 4, wheelbaseMm: 65, maxPropIn: 1.2, stackMm: 20, armThickMm: 1.5 },
  'Ducted 65 mm indoor frame for 31 mm props.', 'Tiny ducted frames protect the props so you can crash into furniture safely. They suit 1S batteries and make an ideal first trainer. Because they are so light, even a small motor gives plenty of thrust.', ['micro', 'indoor', 'ducted', 'beginner']);
A('frame-cine3', 'frame', 'Cinewhoop 3-inch Ducted Frame', 'd', 34, 62, '#5b6b8c', { armCount: 4, wheelbaseMm: 142, maxPropIn: 3, stackMm: 20, armThickMm: 3 },
  'Duct-guarded 3 inch frame for smooth, safe video near people and objects.', 'Ducts surround the props, making the craft safer around people and quieter. They also reduce top speed but give smooth footage. Pair with a light HD camera and a 4S battery.', ['cinewhoop', 'ducted', 'video']);
A('frame-fs5', 'frame', 'Stretch-X 5-inch Freestyle Frame', 'd', 38, 115, '#2f3a52', { armCount: 4, wheelbaseMm: 220, maxPropIn: 5, stackMm: 30.5, armThickMm: 5 },
  'The classic 5 inch carbon frame with thick 5 mm arms.', 'Freestyle frames use thick carbon arms to survive crashes. A 30.5 mm stack pattern is the common mounting size for the ESC and flight controller. This size balances agility, power and flight time.', ['5inch', 'freestyle', 'carbon']);
A('frame-lr7', 'frame', 'Long-Range 7-inch Frame', 'd', 52, 150, '#3b4a63', { armCount: 4, wheelbaseMm: 315, maxPropIn: 7, stackMm: 30.5, armThickMm: 5 },
  'Light 7 inch frame with room for a big battery and GPS.', 'Bigger props are more efficient, so a 7 inch frame can fly much longer on the same energy. There is space on top for GPS and a large battery. It is gentler to fly than a 5 inch, but less nimble.', ['7inch', 'long-range', 'gps']);
A('frame-hex15', 'frame', 'Hex 15-inch Heavy-lift Frame', 'd', 310, 1250, '#44556f', { armCount: 6, wheelbaseMm: 800, maxPropIn: 15, stackMm: 30.5, armThickMm: 10 },
  'Folding six-arm tube frame for mapping and payloads.', 'Six motors add redundancy: a hexacopter can often still land safely if one motor fails. Large slow props are efficient for carrying cameras and survey gear. Tube arms keep weight low while staying stiff.', ['hexacopter', 'heavy-lift', 'mapping', 'payload']);

// ---------- DRONE: motors ----------
A('motor-0802', 'motor', 'Micro 0802 19000KV Motor', 'd', 7, 1.9, '#9aa3b2', { stator: '0802', kv: 19000, maxThrustG: 35, maxCurrentA: 5, cellsMin: 1, cellsMax: 1, propMinIn: 1, propMaxIn: 1.3 },
  '1S whoop motor, ~35 g thrust each.', 'KV is how many RPM the motor tries to spin per volt. Tiny props need very high KV to make any thrust. These motors are made for single-cell batteries only.', ['micro', '1s', 'high-kv']);
A('motor-1404', 'motor', 'Mini 1404 4500KV Motor', 'd', 14, 11, '#8892a6', { stator: '1404', kv: 4500, maxThrustG: 260, maxCurrentA: 16, cellsMin: 3, cellsMax: 4, propMinIn: 2.5, propMaxIn: 3.5 },
  '3 inch motor for cinewhoops, ~260 g thrust on 4S.', 'The four-digit number is the stator size in millimetres (14 mm wide, 4 mm tall). A taller stator makes more torque. This motor gives a cinewhoop plenty of margin to carry a camera.', ['3inch', '4s']);
A('motor-2207', 'motor', 'Freestyle 2207 1950KV Motor', 'd', 24, 32, '#c0392b', { stator: '2207', kv: 1950, maxThrustG: 1300, maxCurrentA: 42, cellsMin: 4, cellsMax: 6, propMinIn: 5, propMaxIn: 6 },
  'Popular 5 inch motor: ~1300 g thrust on 6S.', 'On 6S, 1950KV with a 5 inch prop gives lots of power without overheating. On 4S the same motor makes much less thrust, because thrust rises quickly with voltage. Always check the cell range before choosing a battery.', ['5inch', '6s', 'freestyle']);
A('motor-2806', 'motor', 'Long-Range 2806 1300KV Motor', 'd', 32, 47, '#d35400', { stator: '2806', kv: 1300, maxThrustG: 1500, maxCurrentA: 35, cellsMin: 4, cellsMax: 6, propMinIn: 6, propMaxIn: 7.5 },
  'Efficient 7 inch motor, ~1500 g thrust.', 'Lower KV motors turn bigger props more efficiently. At hover they draw very little current, which is the secret to long flights. They respond slower than high KV motors, which is fine for cruising.', ['7inch', 'efficient', 'long-range']);
A('motor-3510', 'motor', 'Hauler 3510 360KV Motor', 'd', 78, 105, '#8e44ad', { stator: '3510', kv: 360, maxThrustG: 3200, maxCurrentA: 32, cellsMin: 4, cellsMax: 6, propMinIn: 13, propMaxIn: 16 },
  'Big slow motor for 15 inch props, ~3.2 kg thrust.', 'Large, slow props move a lot of air efficiently, which is ideal for lifting payloads. Low KV means high torque to spin the big prop. Use a matching ESC and keep to the rated cell count.', ['heavy-lift', '15inch', 'low-kv']);

// ---------- DRONE: props ----------
A('prop-1p2x4', 'prop', '31 mm 4-blade Micro Prop', 'd', 3, 0.3, '#e67e22', { diameterIn: 1.2, pitchIn: 0.8, blades: 4 },
  'Tiny 31 mm prop for whoops, sold in sets of four.', 'More blades grip the air better when the prop is very small. These are very light so they barely stress the motors. Treat them as consumables.', ['micro', 'whoop']);
A('prop-3x3', 'prop', '3 x 2.5 Tri-blade Prop', 'd', 3, 2.5, '#f39c12', { diameterIn: 3, pitchIn: 2.5, blades: 3 },
  'Tri-blade 3 inch prop, quiet and smooth.', 'Pitch is how far the prop would move forward in one turn. A modest pitch is smooth and gentle on the motor. Three blades are a good all-round choice.', ['3inch', 'quiet']);
A('prop-5x3', 'prop', '5 x 4.3 Tri-blade Prop', 'd', 2, 4.5, '#27ae60', { diameterIn: 5, pitchIn: 4.3, blades: 3 },
  'The standard freestyle 5 inch prop.', 'The tri-blade is the default for good grip and strength. Higher pitch gives more top speed but pulls more current. This is what most 2207 motors are tuned for.', ['5inch', 'freestyle']);
A('prop-5x2', 'prop', '5 x 4.5 Efficient 2-blade Prop', 'd', 3, 3.8, '#2ecc71', { diameterIn: 5, pitchIn: 4.5, blades: 2 },
  'Two-blade 5 inch prop for efficiency and speed.', 'Fewer blades mean less drag and longer flights, but less grip in sharp turns. Choose it for cruising and racing, not tricks.', ['5inch', 'efficient']);
A('prop-7x2', 'prop', '7 x 3.5 2-blade Prop', 'd', 6, 8.5, '#16a085', { diameterIn: 7, pitchIn: 3.5, blades: 2 },
  'Efficient 7 inch long-range prop.', 'Low pitch and large diameter move lots of air slowly, which is the most efficient way to hover and cruise. Pair it with a low KV motor.', ['7inch', 'long-range']);
A('prop-15x2', 'prop', '15 x 5.5 Folding Carbon Prop', 'd', 42, 22, '#1abc9c', { diameterIn: 15, pitchIn: 5.5, blades: 2 },
  'Folding 15 inch carbon prop for heavy-lift craft.', 'Carbon props are stiff, so they do not flex and waste power. Folding blades make the craft easier to transport. Always balance big props before flying.', ['heavy-lift', 'carbon', 'folding']);

// ---------- DRONE: ESCs ----------
A('esc-5a', 'esc', 'Micro 5A 4-in-1 ESC (1-2S)', 'd', 12, 3, '#34495e', { maxCurrentA: 5, cellsMin: 1, cellsMax: 2, stackMm: 20 },
  'Featherweight 4-in-1 ESC for whoops.', 'A 4-in-1 ESC puts all four motor drivers on one small board. Its current rating must be at least what each motor can draw. This one is built for tiny motors on 1S.', ['micro', '4in1']);
A('esc-20a', 'esc', 'Mini 20A 4-in-1 ESC (2-4S)', 'd', 22, 7, '#2c3e50', { maxCurrentA: 20, cellsMin: 2, cellsMax: 4, stackMm: 20 },
  '20 mm stack ESC for 3 inch builds.', 'ESC stack size is the bolt-hole spacing. A 20 mm board fits compact frames only. Choose 20A or more per motor for a 1404 motor.', ['3inch', '4in1', '20mm']);
A('esc-45a', 'esc', 'Stack 45A 4-in-1 ESC (3-6S)', 'd', 58, 16, '#1f2d3d', { maxCurrentA: 45, cellsMin: 3, cellsMax: 6, stackMm: 30.5 },
  'Burly 4-in-1 for 5 inch freestyle on 6S.', 'The ESC must handle the biggest current the motor can ever draw, with some headroom. Undersized ESCs overheat and can fail in flight. 45A suits 2207 motors well.', ['5inch', '4in1', '6s']);
A('esc-55a', 'esc', 'Stack 55A 4-in-1 ESC (3-6S)', 'd', 72, 22, '#17202c', { maxCurrentA: 55, cellsMin: 3, cellsMax: 6, stackMm: 30.5 },
  'Higher-margin 55A ESC for big props.', 'Extra current headroom keeps the ESC cool when the motors work hard, such as long-range builds with larger props. It weighs a little more than 45A boards.', ['7inch', '4in1']);
A('esc-60a', 'esc', 'Hauler 60A 6-channel ESC (4-8S)', 'd', 190, 150, '#0e1621', { maxCurrentA: 60, cellsMin: 4, cellsMax: 8, stackMm: 30.5 },
  'Six-output ESC set for hex heavy-lift.', 'Heavy-lift craft use separate ESCs per motor to spread heat. Make sure the ESC handles the highest cell count you plan to fly.', ['heavy-lift', 'hex']);

// ---------- DRONE: flight controllers ----------
A('fc-micro', 'fc', 'Micro Whoop Flight Controller (20 mm)', 'd', 28, 3, '#16a34a', { stackMm: 20, gyro: '6-axis low-noise', firmware: 'Betaflight', hasBaro: false },
  'Tiny acro-mode flight controller for whoops.', 'The flight controller reads the gyro hundreds or thousands of times per second. Betaflight is a popular open-source firmware tuned for agile flying.', ['micro', 'betaflight']);
A('fc-mini-f4', 'fc', 'Mini F4 Flight Controller (20 mm)', 'd', 34, 5, '#15803d', { stackMm: 20, gyro: '6-axis low-noise', firmware: 'Betaflight', hasBaro: false },
  '20 mm FC for compact freestyle and cinewhoops.', 'F4 processors are more than enough for small builds. Match the stack size to the ESC and frame so everything bolts together.', ['3inch', 'betaflight']);
A('fc-f7', 'fc', 'F7 Flight Controller (30.5 mm)', 'd', 55, 8, '#0f766e', { stackMm: 30.5, gyro: 'Dual 6-axis', firmware: 'Betaflight', hasBaro: true },
  'Fast F7 controller with barometer.', 'A barometer measures air pressure to estimate height. F7 gives plenty of speed for high loop rates and filters that remove vibration noise.', ['5inch', 'betaflight', 'baro']);
A('fc-inav-f7', 'fc', 'Long-Range INAV F7 Controller (30.5 mm)', 'd', 68, 10, '#0369a1', { stackMm: 30.5, gyro: 'Dual 6-axis', firmware: 'INAV', hasBaro: true },
  'F7 controller running INAV, ready for GPS return-to-home.', 'INAV adds navigation modes like return-to-home and waypoint flight. It needs a GPS module and ideally a compass. Test failsafes before flying far.', ['long-range', 'inav', 'gps', 'baro']);
A('fc-h7-nav', 'fc', 'Mission H7 Autopilot (30.5 mm)', 'd', 220, 28, '#1d4ed8', { stackMm: 30.5, gyro: 'Triple redundant 6-axis', firmware: 'ArduPilot', hasBaro: true },
  'H7 autopilot with redundant IMUs for mapping.', 'Multiple IMUs let the autopilot vote out a faulty sensor. ArduPilot supports waypoint missions, geofences and many failsafes, but needs careful setup.', ['mapping', 'ardupilot', 'redundant', 'baro']);

// ---------- DRONE: batteries ----------
A('bat-1s-300', 'battery', '1S 300mAh 50C LiHV Pack', 'd', 6, 8.5, '#f1c40f', { cells: 1, capacityMah: 300, cRating: 50, chemistry: 'LiHV' },
  'Single-cell whoop battery, 3.8 V nominal.', 'A 1S pack is a single 3.7 V cell. LiHV cells charge to a slightly higher 4.35 V for a little more punch. Always use a charger set to the right chemistry.', ['1s', 'micro']);
A('bat-4s-850', 'battery', '4S 850mAh 95C LiPo', 'd', 18, 95, '#e1b12c', { cells: 4, capacityMah: 850, cRating: 95, chemistry: 'LiPo' },
  'Compact 4S pack for cinewhoops.', 'Four cells give 14.8 V. Capacity times C-rating tells you the maximum safe current: 0.85 Ah x 95C = about 80 A.', ['4s', 'cinewhoop']);
A('bat-4s-1500', 'battery', '4S 1500mAh 100C LiPo', 'd', 26, 170, '#fbc531', { cells: 4, capacityMah: 1500, cRating: 100, chemistry: 'LiPo' },
  'All-round 4S pack for light 5 inch builds.', 'A larger capacity flies longer but weighs more. Balance charging is important for a long battery life: use a balance charger every time.', ['4s', '5inch']);
A('bat-6s-1500', 'battery', '6S 1500mAh 120C LiPo', 'd', 38, 245, '#e84118', { cells: 6, capacityMah: 1500, cRating: 120, chemistry: 'LiPo' },
  'High-discharge 6S pack for 5 inch freestyle.', 'High C-rating means the pack can deliver large bursts without sagging. Voltage sag is the drop you see when you punch the throttle. Never run a LiPo below about 3.5 V per cell.', ['6s', '5inch', 'high-c']);
A('bat-6s-liion', 'battery', '6S 4200mAh Li-ion Long-Range Pack', 'd', 85, 440, '#9c88ff', { cells: 6, capacityMah: 4200, cRating: 12, chemistry: 'Li-ion' },
  'Energy-dense pack for long-range cruising.', 'Li-ion cells store more energy per gram than LiPo but cannot deliver big current bursts. That is fine for gentle cruising, but they struggle with aggressive flying.', ['6s', 'li-ion', 'long-range']);
A('bat-6s-16000', 'battery', '6S 16000mAh 25C LiPo Pack', 'd', 245, 2150, '#c23616', { cells: 6, capacityMah: 16000, cRating: 25, chemistry: 'LiPo' },
  'Large 355 Wh pack for heavy-lift hex.', 'Large packs store lots of energy but are heavy, so flight time grows slower than the capacity. Handle big LiPos with extra care and store them in a fireproof bag.', ['6s', 'heavy-lift']);

// ---------- DRONE: cameras ----------
A('cam-nano-analog', 'camera', 'Nano Analog FPV Camera', 'd', 9, 2, '#6c5ce7', { type: 'FPV', resolution: '800 TVL' },
  'Tiny analog camera for whoops.', 'Analog video has almost no delay, which feels responsive. The picture is lower quality than digital. Good for learning.', ['micro', 'analog']);
A('cam-digital-fpv', 'camera', 'Digital HD FPV Camera', 'd', 75, 12, '#a29bfe', { type: 'FPV', resolution: '1080p' },
  'Sharp digital FPV with low latency.', 'Digital systems send HD video to your goggles and often record onboard. They add a few grams but give a much clearer picture.', ['fpv', 'digital']);
A('cam-hd-action', 'camera', 'Naked HD Action Camera', 'd', 140, 55, '#fd79a8', { type: 'HD', resolution: '4K 30fps' },
  'Lightweight 4K action camera for cinematic video.', 'Naked cameras strip the case to save weight. They record the high quality footage while you fly with a separate FPV camera.', ['video', '4k']);
A('cam-thermal', 'camera', 'Thermal Imaging Camera', 'd', 650, 120, '#e17055', { type: 'Thermal', resolution: '640x512' },
  'Radiometric thermal camera for inspection.', 'Thermal cameras show heat rather than light. They help find hot spots in buildings, solar panels or search-and-rescue work.', ['thermal', 'inspection']);
A('cam-gimbal', 'camera', '3-axis Gimbal Camera', 'd', 520, 480, '#d63031', { type: 'Gimbal', resolution: '4K stabilized' },
  'Stabilised camera for mapping and aerial film.', 'A gimbal uses motors to keep the camera steady while the craft tilts and vibrates. It is heavy, so you need a craft with plenty of spare thrust.', ['gimbal', 'mapping', 'payload']);

// ---------- Sensors (shared where sensible) ----------
A('sen-gps', 'sensors', 'GNSS Module', 'dau', 18, 10, '#00b894', { provides: 'gps', ranges: '2.0 m typical accuracy' },
  'Satellite positioning for position hold and return-to-home.', 'GPS lets the craft know where it is outdoors. It will not work indoors. Wait for a good satellite lock before takeoff.', ['gps', 'navigation']);
A('sen-gps-rtk', 'sensors', 'RTK-capable GNSS Module', 'dau', 220, 28, '#00a383', { provides: 'gps', ranges: '2 cm with RTK correction' },
  'Centimetre-level positioning when used with a base station.', 'RTK uses a nearby base station to correct satellite errors. It is valuable for mapping, where position accuracy matters.', ['gps', 'rtk', 'mapping']);
A('sen-compass', 'sensors', 'Magnetometer (Compass)', 'dau', 9, 5, '#0984e3', { provides: 'compass', ranges: 'Heading 0-360 deg' },
  'Tells the craft which way it points.', 'A compass finds magnetic north. Keep it away from power wires and motors, which create magnetic fields that confuse it.', ['compass', 'heading']);
A('sen-baro', 'sensors', 'Barometer Module', 'd', 6, 2, '#74b9ff', { provides: 'baro', ranges: '300-1100 hPa' },
  'Measures air pressure to estimate altitude.', 'Air pressure falls as you climb, so the pressure gives a height estimate. Shield it from propwash and sunlight for steadier readings.', ['baro', 'altitude']);
A('sen-lidar', 'sensors', 'Mini Lidar Rangefinder', 'dau', 55, 12, '#6ab04c', { provides: 'lidar', ranges: '0.1-12 m' },
  'Laser distance sensor for terrain and obstacles.', 'Lidar measures distance by timing a laser pulse. It works well for precise height above ground near the surface. Bright sun can reduce its range.', ['lidar', 'distance']);
A('sen-optflow', 'sensors', 'Optical Flow Sensor', 'd', 32, 3, '#badc58', { provides: 'optflow', ranges: '0.1-5 m height' },
  'Downward camera that tracks ground movement.', 'Optical flow follows patterns on the ground to hold position indoors without GPS. It needs good lighting and a textured surface.', ['optflow', 'indoor']);
A('sen-range', 'sensors', 'Downward Rangefinder', 'd', 38, 6, '#22a6b3', { provides: 'rangefinder', ranges: '0.2-40 m' },
  'Long-range height sensor for terrain following.', 'A rangefinder measures height above ground rather than above sea level. It helps with smooth landings and keeping a steady height over hills.', ['rangefinder', 'terrain']);
A('sen-obstacle', 'sensors', 'Stereo Obstacle Sensor', 'dau', 160, 35, '#eb4d4b', { provides: 'obstacle', ranges: '0.5-10 m forward' },
  'Forward vision sensor that detects objects ahead.', 'Two cameras estimate depth like human eyes. Obstacle sensing is an aid, not a guarantee: thin wires and glass can still be missed.', ['obstacle', 'safety']);

// ---------- ATV / UTV: chassis ----------
A('chs-youth', 'chassis', 'Youth ATV Frame', 'a', 650, 16000, '#7f8c8d', { wheelbaseMm: 950, wheelCount: 4, maxWheelIn: 18, seats: 1 },
  'Compact single-seat frame for light quads.', 'A shorter wheelbase turns tighter but is less stable at speed. Small frames limit wheel size and battery space.', ['compact', 'trail']);
A('chs-trail', 'chassis', 'Trail ATV Frame', 'a', 1400, 34000, '#6c7a89', { wheelbaseMm: 1250, wheelCount: 4, maxWheelIn: 26, seats: 1 },
  'Single-seat 4x4 trail frame.', 'A steel tube frame is strong and easy to repair. This size fits mid-size wheels and a 48 V battery pack.', ['trail', '4x4']);
A('chs-utility', 'chassis', 'Utility 4x4 Frame', 'au', 2100, 52000, '#58666e', { wheelbaseMm: 1550, wheelCount: 4, maxWheelIn: 28, seats: 2 },
  'Two-seat utility frame with a cargo bed.', 'A longer wheelbase gives better stability and room for cargo. Heavier loads need more power and a stronger suspension.', ['utility', 'cargo']);
A('chs-sbs', 'chassis', 'Side-by-side 2-seat UTV Frame', 'u', 3800, 95000, '#4b5a63', { wheelbaseMm: 1900, wheelCount: 4, maxWheelIn: 30, seats: 2 },
  'Roll-cage frame for a two-person side-by-side.', 'A roll cage protects the occupants if the vehicle tips. It adds weight but is essential for safety on rough terrain.', ['utv', 'roll-cage']);
A('chs-6x6', 'chassis', '6x6 Hauler UTV Frame', 'u', 5200, 140000, '#3d4a52', { wheelbaseMm: 2500, wheelCount: 6, maxWheelIn: 30, seats: 2 },
  'Six-wheel frame for heavy payloads.', 'More wheels spread the load and improve traction on soft ground. They also add weight and drivetrain complexity.', ['utv', '6x6', 'hauler']);

// ---------- drive motors ----------
A('drv-3k48', 'drive', 'Hub-style 3 kW 48 V Motor', 'a', 420, 8000, '#e67e22', { powerW: 3000, torqueNm: 70, voltage: 48 },
  'Efficient 3 kW motor for light quads.', 'Power (watts) is voltage times current. Torque is the twisting force that gets you up hills. Gearing multiplies motor torque at the wheel.', ['3kw', '48v']);
A('drv-5k48', 'drive', 'Mid-drive 5 kW 48 V Motor', 'a', 650, 12500, '#d35400', { powerW: 5000, torqueNm: 110, voltage: 48 },
  'Strong 5 kW motor for trail quads.', 'This motor draws about 100 A at full power, so it needs a controller and battery that can supply that. Heat builds up on long climbs.', ['5kw', '48v']);
A('drv-8k72', 'drive', 'Utility 8 kW 72 V Motor', 'au', 980, 21000, '#c0392b', { powerW: 8000, torqueNm: 180, voltage: 72 },
  'Versatile 8 kW motor for utility vehicles.', 'Higher voltage reduces the current for the same power, so wires and controllers can be smaller. A good balance for loaded vehicles.', ['8kw', '72v']);
A('drv-12k72', 'drive', 'Crew 12 kW 72 V Motor', 'u', 1450, 32000, '#a93226', { powerW: 12000, torqueNm: 260, voltage: 72 },
  'Powerful 12 kW motor for two-seat UTVs.', 'More power lets the vehicle climb steeper slopes with passengers and cargo. Check the controller and battery can supply the current.', ['12kw', '72v']);
A('drv-20k96', 'drive', 'Heavy Dual 20 kW 96 V Motor', 'u', 2600, 52000, '#922b21', { powerW: 20000, torqueNm: 480, voltage: 96 },
  'Dual-motor 20 kW drive for heavy haulers.', 'Two motors share the load and give better traction. At 96 V, 20 kW needs about 210 A, so the supporting electrics must be heavy-duty.', ['20kw', '96v', 'dual']);

// ---------- wheels (per wheel) ----------
A('whl-18', 'wheel', '18 x 8 Street-trail Wheel', 'a', 55, 3800, '#2d3436', { diameterIn: 18, widthIn: 8, tread: 'Street-trail' },
  'Small wheel for compact quads.', 'Smaller wheels accelerate faster but give less ground clearance. Mixed tread works on hard-packed trails and pavement.', ['small', 'street']);
A('whl-22', 'wheel', '22 x 9 All-terrain Wheel', 'a', 80, 6500, '#353b48', { diameterIn: 22, widthIn: 9, tread: 'All-terrain' },
  'Balanced wheel for trails.', 'Tread depth gives grip in dirt and gravel. Wider tyres float on soft ground but add rolling resistance.', ['all-terrain']);
A('whl-26', 'wheel', '26 x 10 Mud Wheel', 'au', 120, 10500, '#2f3640', { diameterIn: 26, widthIn: 10, tread: 'Mud' },
  'Deep-lug tyre for soft ground.', 'Large lugs bite into mud but are noisy and slow on pavement. Bigger wheels raise the effective gearing, so they need more torque.', ['mud', 'big']);
A('whl-28', 'wheel', '28 x 10 All-terrain Wheel', 'u', 150, 13000, '#262c33', { diameterIn: 28, widthIn: 10, tread: 'All-terrain' },
  'Large wheel for utility vehicles.', 'Taller wheels clear obstacles easily and roll over bumps smoothly. They require a strong drive and suspension.', ['utility']);
A('whl-30', 'wheel', '30 x 10 Rock Wheel', 'u', 190, 16000, '#1e272e', { diameterIn: 30, widthIn: 10, tread: 'Rock crawl' },
  'Huge crawler tyre for extreme terrain.', 'Soft, grippy rubber moulds around rocks. Heavy wheels increase the unsprung mass, so a good suspension helps.', ['rock', 'crawler']);

// ---------- ATV/UTV batteries ----------
A('bat-48-20', 'battery', '13S 48 V 20 Ah Li-ion Pack', 'a', 520, 7200, '#f9ca24', { cells: 13, capacityMah: 20000, cRating: 4, chemistry: 'Li-ion' },
  '0.96 kWh pack for light quads.', 'Energy in watt-hours is voltage times amp-hours: here about 960 Wh. That is enough for roughly 30 km on easy terrain.', ['48v', 'light']);
A('bat-48-35', 'battery', '13S 48 V 35 Ah Li-ion Pack', 'a', 860, 12000, '#f0932b', { cells: 13, capacityMah: 35000, cRating: 3, chemistry: 'Li-ion' },
  '1.7 kWh pack for trail quads.', 'More capacity increases range but also weight. Keep the pack low and central for good handling.', ['48v', 'trail']);
A('bat-72-30', 'battery', '20S 72 V 30 Ah Li-ion Pack', 'au', 1800, 14500, '#ffbe76', { cells: 20, capacityMah: 30000, cRating: 4, chemistry: 'Li-ion' },
  '2.2 kWh pack for utility use.', 'Higher voltage means lower current for the same power, so cables stay cooler. Needs a battery management system for safety.', ['72v', 'utility']);
A('bat-72-50', 'battery', '20S 72 V 50 Ah Li-ion Pack', 'u', 2700, 24000, '#ff9f43', { cells: 20, capacityMah: 50000, cRating: 4, chemistry: 'Li-ion' },
  '3.7 kWh long-range pack.', 'This pack can supply high current for strong hill climbing and gives a long range. It is heavy, so it lowers payload capacity.', ['72v', 'long-range']);
A('bat-96-40', 'battery', '26S 96 V 40 Ah Li-ion Pack', 'u', 3600, 26000, '#feca57', { cells: 26, capacityMah: 40000, cRating: 6, chemistry: 'Li-ion' },
  '3.8 kWh high-power pack for heavy haulers.', 'High voltage and C-rating let it feed a 20 kW drive. Every high-voltage system needs proper fusing and insulated connectors.', ['96v', 'heavy']);

// ---------- controllers ----------
A('ctl-48-80', 'controller', 'Controller 80 A / 48 V', 'a', 160, 1800, '#00cec9', { maxCurrentA: 80, voltage: 48 },
  'Compact controller for 3 kW motors.', 'The controller limits how much current flows to the motor. If it is too small, it overheats or trips protection under load.', ['48v']);
A('ctl-48-150', 'controller', 'Controller 150 A / 48 V', 'a', 260, 2800, '#00b5ad', { maxCurrentA: 150, voltage: 48 },
  'Controller for 5 kW motors.', 'A bigger controller can carry higher peak current for hill climbs. Make sure its voltage rating is at least that of the battery.', ['48v']);
A('ctl-72-200', 'controller', 'Controller 200 A / 72 V', 'au', 380, 3800, '#0abde3', { maxCurrentA: 200, voltage: 72 },
  'Controller for 8 kW utility drives.', 'It handles the peak current of 8 kW at 72 V with a comfortable margin. Mount it where air can cool it.', ['72v']);
A('ctl-72-300', 'controller', 'Controller 300 A / 72 V', 'u', 520, 5200, '#48dbfb', { maxCurrentA: 300, voltage: 72 },
  'Controller for 12 kW drives.', 'Supports high power with margin to stay cool. Thicker cables are needed to handle the current.', ['72v']);
A('ctl-96-300', 'controller', 'Controller 300 A / 96 V', 'u', 640, 5400, '#54a0ff', { maxCurrentA: 300, voltage: 96 },
  'Controller for 20 kW dual drives.', 'High-voltage controllers must be installed with fuses and a main contactor. They are suitable for heavy-duty motors.', ['96v']);

// ---------- suspension ----------
A('sus-swing', 'suspension', 'Swingarm Mono-shock', 'a', 180, 5000, '#95a5a6', { travelMm: 110, type: 'Swingarm' },
  'Simple, light rear swingarm.', 'Travel is how far the wheel can move up and down. Short travel is light and simple but harsh on big bumps.', ['light']);
A('sus-coil', 'suspension', 'Dual Coilover A-arm', 'au', 520, 14000, '#7f8fa6', { travelMm: 160, type: 'Double wishbone' },
  'Independent coilover suspension.', 'Independent suspension lets each wheel move on its own, improving grip. Springs set ride height and dampers control bouncing.', ['coilover']);
A('sus-long', 'suspension', 'Long-travel A-arm', 'au', 980, 22000, '#718093', { travelMm: 250, type: 'Long-travel wishbone' },
  'Long travel for rough terrain.', 'Long travel keeps tyres on the ground over big bumps. It raises the vehicle, so centre of gravity gets higher.', ['rough']);
A('sus-air', 'suspension', 'Air-assisted Heavy-duty Suspension', 'u', 1700, 30000, '#576574', { travelMm: 300, type: 'Air-assisted long travel' },
  'Adjustable air springs for heavy loads.', 'Air springs can be adjusted for load, so the vehicle rides well empty or fully loaded. Check pressures before each trip.', ['air', 'heavy']);

export const getPart = id => PARTS.find(p => p.id === id) || null;
export const partsFor = (slot, category) => PARTS.filter(p => p.slot === slot && (!category || p.categories.includes(category)));

export const TEMPLATES = [
  { id: 'tpl-fpv5', name: '5" Freestyle FPV', category: 'drone', level: 'beginner', blurb: 'A fast, tough all-rounder for flying outdoors. Its six-cell (6S) battery gives plenty of power.', recommended: true,
    parts: { frame: 'frame-fs5', motor: 'motor-2207', prop: 'prop-5x3', esc: 'esc-45a', fc: 'fc-f7', battery: 'bat-6s-1500', camera: 'cam-digital-fpv', sensors: [] }, payloadG: 0 },
  { id: 'tpl-cine3', name: '3" Cinewhoop', category: 'drone', level: 'maker', blurb: 'Its props sit inside protective rings (ducts), so it is gentler near people and films smooth video.',
    parts: { frame: 'frame-cine3', motor: 'motor-1404', prop: 'prop-3x3', esc: 'esc-20a', fc: 'fc-mini-f4', battery: 'bat-4s-850', camera: 'cam-hd-action', sensors: [] }, payloadG: 0 },
  { id: 'tpl-lr7', name: '7" Long-Range', category: 'drone', level: 'maker', blurb: 'Built for long, efficient flights. A Li-ion pack stretches flight time, and GPS can fly it home if the signal drops.',
    parts: { frame: 'frame-lr7', motor: 'motor-2806', prop: 'prop-7x2', esc: 'esc-55a', fc: 'fc-inav-f7', battery: 'bat-6s-liion', camera: 'cam-digital-fpv', sensors: ['sen-gps', 'sen-compass'] }, payloadG: 0 },
  { id: 'tpl-hex', name: 'Hex Heavy-lift Mapping', category: 'drone', level: 'maker', blurb: 'Six motors carry a stabilised camera for mapping. RTK GPS fixes its position to within a few centimetres.',
    parts: { frame: 'frame-hex15', motor: 'motor-3510', prop: 'prop-15x2', esc: 'esc-60a', fc: 'fc-h7-nav', battery: 'bat-6s-16000', camera: 'cam-gimbal', sensors: ['sen-gps-rtk', 'sen-compass', 'sen-baro', 'sen-obstacle'] }, payloadG: 800 },
  { id: 'tpl-whoop', name: 'Tiny Whoop Trainer', category: 'drone', level: 'beginner', blurb: 'A tiny ducted quad on a single-cell (1S) battery. The safest way to learn to fly, indoors.', recommended: true,
    parts: { frame: 'frame-whoop65', motor: 'motor-0802', prop: 'prop-1p2x4', esc: 'esc-5a', fc: 'fc-micro', battery: 'bat-1s-300', camera: 'cam-nano-analog', sensors: [] }, payloadG: 0 },
  { id: 'tpl-atv', name: 'Electric Trail ATV', category: 'atv', level: 'beginner', blurb: 'A 48-volt electric four-wheeler for trails and farm tracks.',
    parts: { chassis: 'chs-trail', drive: 'drv-5k48', wheel: 'whl-22', battery: 'bat-48-35', controller: 'ctl-48-150', suspension: 'sus-coil', sensors: ['sen-gps'] }, payloadG: 90000 },
  { id: 'tpl-utv', name: 'Utility UTV', category: 'utv', level: 'maker', blurb: 'A 72-volt two-seat side-by-side for work and carrying cargo.',
    parts: { chassis: 'chs-sbs', drive: 'drv-12k72', wheel: 'whl-28', battery: 'bat-72-50', controller: 'ctl-72-300', suspension: 'sus-coil', sensors: ['sen-gps'] }, payloadG: 200000 },
];
