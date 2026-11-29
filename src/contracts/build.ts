export type BuildId = 'build1' | 'build2' | 'build3';
export type PartId = string;
export type PortId = string;
export type MountId = string;
export type MotorPosition = 'FR' | 'FL' | 'RR' | 'RL';
export type MotorOutput = 1 | 2 | 3 | 4;
export type Spin = 'cw' | 'ccw';
export type Quad<T> = Readonly<Record<MotorPosition, T>>;
export type MotorOutputs<T> = Readonly<Record<MotorOutput, T>>;

/** Body and part local axes are forward, right, down. World axes are north, east, down. */
export type Vec3 = readonly [x: number, y: number, z: number];
export type Quaternion = readonly [x: number, y: number, z: number, w: number];
export type Mat3 = readonly [Vec3, Vec3, Vec3];

export interface Pose {
  readonly positionM: Vec3;
  /** Unit quaternion rotating local axes into the parent frame. */
  readonly orientation: Quaternion;
}

export type Evidence =
  | { readonly kind: 'published' | 'measured'; readonly source: string }
  | { readonly kind: 'estimated'; readonly rationale: string };

export interface Datum {
  readonly value: number;
  readonly evidence: Evidence;
}

export type Signal = 'dc' | 'ground' | 'phase' | 'uart' | 'dshot' | 'pwm' | 'ppm' | 'i2c' | 'video' | 'rf' | 'usb';

export interface Port {
  readonly id: PortId;
  readonly label: string;
  readonly signal: Signal;
  readonly direction: 'input' | 'output' | 'bidirectional' | 'passive';
  readonly polarity?: 'positive' | 'negative';
  readonly nominalVoltageV?: Datum;
}

export interface PortRef {
  readonly partId: PartId;
  readonly portId: PortId;
}

export interface Connection {
  readonly from: PortRef;
  readonly to: PortRef;
}

export interface MotorSpec {
  readonly kvRpmPerV: Datum;
  readonly resistanceOhm: Datum;
  readonly noLoadCurrentA: Datum;
  readonly rotorInertiaKgM2: Datum;
  readonly spoolTimeS: Datum;
}

export interface PropSpec {
  readonly diameterM: Datum;
  readonly pitchM: Datum;
  readonly blades: Datum;
  readonly handedness: Spin;
  readonly thrustCoefficient: Datum;
  readonly powerCoefficient: Datum;
  readonly invertedEfficiency: Datum;
}

export interface BatterySpec {
  readonly cells: Datum;
  readonly capacityC: Datum;
  readonly resistanceOhm: Datum;
  readonly cutoffPerCellV: Datum;
  readonly openCircuitCurve: readonly { readonly chargeFraction: Datum; readonly perCellV: Datum }[];
}

export type PartDetails =
  | { readonly kind: 'motor'; readonly spec: MotorSpec }
  | { readonly kind: 'prop'; readonly spec: PropSpec }
  | { readonly kind: 'esc'; readonly currentLimitA: Datum }
  | { readonly kind: 'battery'; readonly spec: BatterySpec }
  | { readonly kind: 'device'; readonly role: 'fc' | 'receiver' | 'gps' | 'vtx' | 'camera' | 'servo' | 'regulator' | 'power-module' | 'telemetry' | 'computer' | 'other' }
  | { readonly kind: 'structural' | 'payload' | 'bench' };

export interface PartDef {
  readonly id: PartId;
  readonly name: string;
  readonly function: string;
  readonly connections: string;
  readonly details: PartDetails;
  readonly massKg: Datum;
  readonly dimensionsM: readonly [length: Datum, width: Datum, height: Datum];
  readonly ports: readonly Port[];
}

export interface MountDef {
  readonly id: MountId;
  readonly identifiedMotorPosition?: MotorPosition;
  readonly poseBody: Pose;
}

export interface Placement {
  readonly partId: PartId;
  readonly mountId: MountId;
  readonly poseBody: Pose;
  readonly attachment: 'normal' | 'hard' | 'loose';
}

export interface AssemblyState {
  readonly buildId: BuildId;
  readonly mode: 'guided' | 'free';
  readonly placements: readonly Placement[];
  readonly connections: readonly Connection[];
  readonly motorDirections: Readonly<Partial<Quad<Spin>>>;
  readonly benchChecks: readonly string[];
  readonly batteryChargeFraction: number;
  readonly powered: boolean;
}

export type AssemblyAction =
  | { readonly type: 'place'; readonly placement: Placement }
  | { readonly type: 'remove'; readonly partId: PartId }
  | { readonly type: 'connect' | 'disconnect'; readonly connection: Connection }
  | { readonly type: 'set-motor-direction'; readonly position: MotorPosition; readonly spin: Spin }
  | { readonly type: 'motor-test'; readonly output: MotorOutput }
  | { readonly type: 'bind-receiver' }
  | { readonly type: 'set-video-channel'; readonly vtxChannel: string; readonly goggleChannel: string }
  | { readonly type: 'test-release'; readonly channel: number }
  | { readonly type: 'charge'; readonly cells: number; readonly currentA: number }
  | { readonly type: 'power'; readonly enabled: boolean };

export type AssemblyIssueCode = 'wrong-order' | 'wrong-orientation' | 'missing-part' | 'wrong-wire' | 'wrong-polarity'
  | 'incompatible-mount' | 'occupied-mount' | 'props-installed' | 'invalid-bench-setting' | 'incomplete-check'
  | 'short-circuit' | 'unpowered-device' | 'no-antenna' | 'powered-workbench';

export interface AssemblyIssue {
  readonly code: AssemblyIssueCode;
  readonly message: string;
  readonly partIds: readonly PartId[];
  readonly severity: 'warning' | 'error';
}

export interface AssemblyStep {
  readonly id: string;
  readonly title: string;
  readonly instructions: string;
  readonly prerequisites: readonly string[];
  readonly action: AssemblyAction;
}

export interface Mission {
  readonly id: string;
  readonly title: string;
  readonly steps: readonly string[];
}

export type PerformanceMetric = 'weight' | 'thrust' | 'fullThrottleCurrent' | 'hoverThrottle' | 'hoverCurrent' | 'flightTime';

export interface ReferenceBand {
  readonly nominal: Datum;
  readonly min: number;
  readonly max: number;
  readonly condition: string;
}

export interface BuildDefinition {
  readonly id: BuildId;
  readonly title: string;
  readonly sizeClass: string;
  readonly wheelbaseM: Datum;
  readonly parts: readonly PartDef[];
  readonly mounts: readonly MountDef[];
  readonly motorOrder: MotorOutputs<MotorPosition>;
  readonly motorDirections: Quad<Spin>;
  readonly expectedConnections: readonly Connection[];
  readonly assemblySteps: readonly AssemblyStep[];
  readonly missions: readonly Mission[];
  readonly reference: Readonly<Record<PerformanceMetric, ReferenceBand>>;
  readonly comparison: {
    readonly prop: string;
    readonly battery: string;
    readonly flightController: string;
    readonly autonomy: string;
  };
}
