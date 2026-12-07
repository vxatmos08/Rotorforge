import type { ReactElement } from 'react';
import type { Object3D } from 'three';
import type { AssemblyAction, AssemblyIssue, AssemblyState, BuildDefinition, BuildId, MountId, PartDef, PartId, PortId, Pose } from './build';
import type { CameraFrame, FcOutput, FcSettings, PhysicalConfig, PlantInput, RcFrame, SensorFrame, SimOptions, SimState, SimWorkerRequest, SimWorkerResponse } from './flight';

/** src/data/<build>/index.ts exports `build`. */
export type BuildData = BuildDefinition;

/** src/data/<build>/reference.ts exports `reference`. */
export type BuildReference = BuildDefinition['reference'];

export interface PartModel {
  readonly root: Object3D;
  /** Anchor coordinates are part-local FRD. The Three.js root uses toThreePose. */
  readonly ports: Readonly<Record<PortId, Pose>>;
  readonly mounts: Readonly<Record<MountId, Pose>>;
  readonly explodedPoseBody: Pose;
}

/** src/models/<build>/index.ts exports `createPartModel`. Each call returns a fresh root. */
export type CreatePartModel = (part: PartDef) => PartModel;

export type AssemblyResult =
  | { readonly ok: true; readonly state: AssemblyState; readonly warnings: readonly AssemblyIssue[] }
  | { readonly ok: false; readonly issues: readonly AssemblyIssue[] };

/** src/rules/<build>/index.ts exports `rules`. Operations are pure. */
export interface AssemblyRules {
  createAssembly(mode: AssemblyState['mode']): AssemblyState;
  applyAction(state: AssemblyState, action: AssemblyAction): AssemblyResult;
  prePowerChecks(state: AssemblyState): readonly AssemblyIssue[];
  toPhysicalConfig(state: AssemblyState): PhysicalConfig;
}

export interface Plant {
  readState(): SimState;
  readSensors(): SensorFrame;
  step(input: PlantInput): void;
}

/** src/physics/index.ts exports `createPlant`. One step advances exactly options.fixedStepS. */
export type CreatePlant = (config: PhysicalConfig, options: SimOptions) => Plant;

export interface FlightController {
  step(sensors: SensorFrame, settings: FcSettings): FcOutput;
}

/** src/fc/index.ts exports `createFlightController`. Receiver input arrives via SensorFrame. */
export type CreateFlightController = (buildId: BuildId, fixedStepS: number) => FlightController;

/** src/fc/<build>/index.ts exports `defaultFcSettings`. */
export type DefaultFcSettings = FcSettings;

/** src/autonomy/index.ts exports `detectMarker`. Coordinates use a top-left image origin. */
export type DetectMarker = (image: CameraFrame) => FcOutput['marker'];

export interface BuildRuntime {
  readonly definition: BuildDefinition;
  readonly createPartModel: CreatePartModel;
  readonly rules: AssemblyRules;
  readonly defaultFcSettings: FcSettings;
}

export interface WorkshopProps {
  readonly build: BuildRuntime;
  readonly availableBuilds: readonly BuildDefinition[];
  readonly onBuildSelect: (build: BuildId) => void;
  readonly onFly: (assembly: AssemblyState) => void;
  /** Optional: replays the opening screen. The workshop keeps its state while it plays. */
  readonly onReplayIntro?: () => void;
  /** Optional: the dashboard project this bench stands in for, with the user's own part names per slot. */
  readonly linked?: LabLink;
  /** Optional: where to go once the build is finished and flown (for example Simulate and Export). */
  readonly nextSteps?: readonly { readonly label: string; readonly href: string }[];
  /** Optional: clears the bench so another project can be brought in. */
  readonly onChangeBuild?: () => void;
}

export interface LabLink {
  readonly projectName: string;
  readonly parts: readonly { readonly slot: string; readonly label: string; readonly yours: string }[];
}

/** src/workshop/index.ts exports `Workshop`. */
export type WorkshopComponent = (props: WorkshopProps) => ReactElement;

export interface SimClient {
  send(request: SimWorkerRequest): void;
  subscribe(listener: (response: SimWorkerResponse) => void): () => void;
}

export interface CockpitProps {
  readonly build: BuildRuntime;
  readonly assembly: AssemblyState;
  readonly sim: SimClient;
  readonly onExit: () => void;
}

/** src/cockpit/index.ts exports `Cockpit`. */
export type CockpitComponent = (props: CockpitProps) => ReactElement;

/** src/cockpit/input.ts exports `createRcInput`; callers dispose listeners when unmounting. */
export type CreateRcInput = (onFrame: (frame: RcFrame) => void) => { readonly dispose: () => void };

export const testIds = {
  buildSelect: 'build-select',
  comparison: 'comparison',
  comparisonRow: (id: BuildId) => `comparison-row-${id}`,
  workbench: 'workbench',
  viewer: 'viewer',
  partsTray: 'parts-tray',
  part: (id: PartId) => `part-${id}`,
  partDetails: 'part-details',
  mount: (id: MountId) => `mount-${id}`,
  port: (part: PartId, port: PortId) => `port-${part.length}-${part}-${port}`,
  wire: 'wire',
  assemblyMode: 'assembly-mode',
  assemblyIssue: 'assembly-issue',
  prePowerCheck: 'pre-power-check',
  power: 'power',
  mission: 'mission',
  quizPrompt: 'quiz-prompt',
  quizHint: 'quiz-hint',
  quizSkip: 'quiz-skip',
  quizScore: 'quiz-score',
  fly: 'fly',
  cockpit: 'cockpit',
  arm: 'arm',
  armingStatus: 'arming-status',
  flightMode: 'flight-mode',
  telemetry: 'telemetry',
  fpv: 'fpv',
  fps: 'fps',
  waypointMap: 'waypoint-map',
  markerPreview: 'marker-preview',
  exitFlight: 'exit-flight',
} as const;
