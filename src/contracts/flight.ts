import type { BatterySpec, BuildId, Mat3, MotorOutput, MotorOutputs, MotorSpec, PartId, Pose, PropSpec, Quad, Quaternion, Spin, Vec3 } from './build';

export interface MassProperties {
  readonly massKg: number;
  readonly centerOfMassBodyM: Vec3;
  readonly inertiaAboutCenterKgM2: Mat3;
}

export interface RotorConfig {
  readonly poseBody: Pose;
  readonly motor: MotorSpec | null;
  readonly prop: PropSpec | null;
  readonly spin: Spin;
  readonly propInverted: boolean;
  readonly propLoose: boolean;
  readonly escCurrentLimitA: number;
  readonly wiredOutput: MotorOutput | null;
  readonly powered: boolean;
}

export interface DeviceMount {
  readonly poseBody: Pose;
  readonly attachment: 'normal' | 'hard' | 'loose';
  readonly powered: boolean;
  readonly signalConnected: boolean;
}

export interface PhysicalConfig {
  readonly buildId: BuildId;
  readonly mass: { readonly attached: MassProperties; readonly released: MassProperties };
  readonly rotors: Quad<RotorConfig>;
  readonly battery: { readonly spec: BatterySpec; readonly initialChargeFraction: number; readonly polarity: 'normal' | 'reversed' } | null;
  readonly flightController: DeviceMount | null;
  readonly receiver: DeviceMount | null;
  readonly gpsCompass: DeviceMount | null;
  readonly downwardCamera: DeviceMount | null;
  readonly vtx: { readonly mount: DeviceMount; readonly antennaConnected: boolean } | null;
  /** Optional gear contact points in body coordinates for airframes with raised landing feet. */
  readonly landingFeetBodyM?: readonly Vec3[];
  readonly release: {
    /** Power and signal reflect the complete receiver-to-servo path. */
    readonly mount: DeviceMount;
    /** Transmitter channel number, starting at 1. */
    readonly channel: number;
    readonly payloadPartId: PartId;
    readonly payloadPoseBody: Pose;
  } | null;
}

export type FlightMode = 'acro' | 'angle' | 'stabilize' | 'altitude-hold' | 'gps-hold' | 'waypoints' | 'land' | 'return';

export interface Waypoint {
  readonly positionWorldM: Vec3;
  readonly arrivalRadiusM: number;
}

export type AxisGains = readonly [p: number, i: number, d: number];

export interface FcSettings {
  readonly mode: FlightMode;
  readonly ratesRadPerS: Vec3;
  readonly pid: { readonly roll: AxisGains; readonly pitch: AxisGains; readonly yaw: AxisGains };
  readonly gyroFilterHz: number;
  readonly alignment: Quaternion;
  readonly propsOut: boolean;
  readonly failsafe: 'disarm' | 'land' | 'return';
  readonly waypoints: readonly Waypoint[];
  readonly releaseChannel: number | null;
}

export interface RcFrame {
  readonly roll: number;
  readonly pitch: number;
  readonly yaw: number;
  readonly throttle: number;
  /** Auxiliary values in [-1, 1], indexed by transmitter channel number minus one. */
  readonly channels: readonly number[];
  readonly signalPresent: boolean;
  readonly arm: boolean;
  readonly safetyOff: boolean;
}

export interface CameraFrame {
  readonly capturedTimeS: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly grayscale: Uint8Array;
}

export interface SensorFrame {
  readonly timeS: number;
  readonly gyroRadPerS: Vec3 | null;
  readonly accelMPerS2: Vec3 | null;
  readonly baroAltitudeM: number | null;
  readonly magnetometerT: Vec3 | null;
  readonly gps: { readonly positionWorldM: Vec3; readonly velocityWorldMPerS: Vec3 } | null;
  readonly receiver: RcFrame | null;
  readonly batteryVoltageV: number;
  readonly camera: CameraFrame | null;
}

export interface ActuatorFrame {
  readonly motors: MotorOutputs<number>;
  readonly servoChannels: Readonly<Partial<Record<number, number>>>;
}

export type ArmingIssue = 'no-receiver' | 'throttle-high' | 'not-level' | 'safety-on' | 'sensor-unavailable' | 'gps-unavailable' | 'low-battery' | 'failsafe';

export interface FcOutput {
  readonly actuators: ActuatorFrame;
  readonly armed: boolean;
  readonly mode: FlightMode;
  readonly armingIssues: readonly ArmingIssue[];
  readonly failsafeActive: boolean;
  readonly waypointIndex: number | null;
  readonly marker: { readonly centroidPx: readonly [number, number]; readonly capturedTimeS: number } | null;
}

export interface SimState {
  readonly timeS: number;
  readonly poseWorld: Pose;
  readonly velocityWorldMPerS: Vec3;
  readonly angularVelocityBodyRadPerS: Vec3;
  readonly mass: MassProperties;
  readonly motorRpm: Quad<number>;
  readonly motorThrustN: Quad<number>;
  readonly battery: { readonly voltageV: number; readonly currentA: number; readonly chargeFraction: number; readonly chargeUsedC: number; readonly energyUsedJ: number };
  readonly payload: {
    readonly released: boolean;
    readonly groundPositionWorldM: Vec3 | null;
    readonly poseWorld?: Pose;
    /** Latch servo travel, from 0 (closed) to 1 (open). */
    readonly servoTravel?: number;
  };
  readonly damage: readonly ('power-system' | 'vtx')[];
  readonly videoAvailable: boolean;
  readonly grounded: boolean;
  readonly crashed: boolean;
}

export interface SimOptions {
  readonly seed: number;
  readonly fixedStepS: number;
  readonly windWorldMPerS: Vec3;
}

export interface PlantInput {
  readonly actuators: ActuatorFrame;
  readonly rc: RcFrame;
  readonly externalForceWorldN?: Vec3;
  readonly externalTorqueBodyNm?: Vec3;
}

export interface SimSnapshot {
  readonly state: SimState;
  readonly sensors: SensorFrame;
  readonly controller: FcOutput;
}

export type SimWorkerRequest =
  | { readonly type: 'init'; readonly config: PhysicalConfig; readonly options: SimOptions; readonly settings: FcSettings }
  | { readonly type: 'input'; readonly rc: RcFrame }
  | { readonly type: 'settings'; readonly settings: FcSettings }
  | { readonly type: 'advance'; readonly steps: number }
  | { readonly type: 'dispose' };

export type SimWorkerResponse =
  | { readonly type: 'ready' }
  | { readonly type: 'snapshot'; readonly snapshot: SimSnapshot }
  | { readonly type: 'error'; readonly message: string };
